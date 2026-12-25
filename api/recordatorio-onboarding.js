// ============================================================
// Función de Vercel (alarma diaria): manda UN mail de recordatorio
// a las cuentas que se registraron hace 5 días o más y dejaron
// el cuestionario de alta a la mitad (onboardingCompleto en false).
//
// Cómo funciona:
//  1) Vercel la despierta una vez por día (se programa en vercel.json).
//  2) Busca en Firestore las cuentas con el cuestionario sin terminar.
//  3) A las que cumplen las condiciones les manda el mail «Te falta poco» (por Brevo).
//  4) Les marca recordatorioEnviado: true para que el mail salga una sola vez.
//  Además (aparte del mail): a los 4 días manda UN aviso push «Te falta poco»
//  a quien activó los avisos (ver api/_avisoOnboarding.js).
//
// Seguridad: la alarma solo responde si viene con la clave CRON_SECRET
// (Vercel la manda sola cuando suena la alarma).
// Además, la admin puede reenviar el mail a una sola cuenta desde el panel (pedido POST con su sesión).
// ============================================================
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { getAuth } from 'firebase-admin/auth';
import { correspondeAviso, mandarAvisoOnboarding } from './_avisoOnboarding.js';
// Diseño único de los mails y texto del «Te falta poco» (antes era la plantilla #6 de Brevo)
import { REMITENTE } from './_mailHtml.js';
import { mailTeFaltaPoco, mailTeFaltaPocoEstudiante } from './_mailsPortal.js';

// A partir de cuántos días sin terminar se manda el recordatorio
const DIAS_PARA_RECORDAR = 5;

// Estudiantes: el recordatorio les llega a la semana (el mail está escrito acá abajo, no en Brevo)
const DIAS_PARA_RECORDAR_ESTUDIANTES = 7;

// Cuentas más viejas que esto no reciben nada (evita mandarle mails
// a cuentas de prueba o abandonadas hace mucho tiempo)
const DIAS_MAXIMOS = 30;

const UN_DIA = 24 * 60 * 60 * 1000;

// UID de la admin (el mismo que usan las reglas de Firestore)
const ADMIN_UID = 'JDiu4lkVyJXeoyZ3eAxuBfvc5bZ2';

// Conecta con Firestore con permisos de administrador (credencial guardada en Vercel)
function obtenerFirestore() {
  if (!getApps().length) {
    initializeApp({
      credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))
    });
  }
  return getFirestore();
}

// Mail "terminá tu perfil" para estudiantes (texto en _mailsPortal.js; Brevo lo manda)
async function enviarRecordatorioEstudiante(email, nombre) {
  const { html, texto } = mailTeFaltaPocoEstudiante(nombre);
  const respuesta = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json', 'api-key': process.env.BREVO_API_KEY },
    body: JSON.stringify({
      sender: REMITENTE,
      to: [{ email }],
      subject: 'Te falta poco para terminar tu perfil de estudiante',
      htmlContent: html,
      textContent: texto
    })
  });
  if (!respuesta.ok) {
    const detalle = await respuesta.text();
    throw new Error(`Brevo respondió ${respuesta.status}: ${detalle}`);
  }
  // Brevo devuelve un número de mensaje: queda guardado en la cuenta como comprobante
  const datos = await respuesta.json().catch(() => ({}));
  return datos.messageId || '';
}

// Manda el mail por Brevo. Si Brevo responde con error, lanza una excepción.
// Link del botón con la marca de «cómo volvió» (así el panel sabe que volvió por este mail)
const linkRecordatorio = (rol) =>
  `https://www.portalveterinario.ar/${rol === 'clinica' ? 'onboarding-clinica' : 'onboarding'}?volvio=mail-te-falta-poco`;

async function enviarRecordatorio(email, rol) {
  const respuesta = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': process.env.BREVO_API_KEY
    },
    body: JSON.stringify((() => {
      const mail = mailTeFaltaPoco({ rol, link: linkRecordatorio(rol) });
      return { sender: REMITENTE, to: [{ email }], subject: mail.asunto, htmlContent: mail.html, textContent: mail.texto };
    })())
  });
  if (!respuesta.ok) {
    const detalle = await respuesta.text();
    throw new Error(`Brevo respondió ${respuesta.status}: ${detalle}`);
  }
  const datos = await respuesta.json().catch(() => ({}));
  return datos.messageId || '';
}

// Botón «Reenviar mail» del panel: manda el recordatorio a UNA cuenta, sin importar cuánto pasó
async function reenviarAUna(req, res) {
  try {
    const db = obtenerFirestore();
    const idToken = String(req.headers.authorization || '').replace(/^Bearer /, '');
    let quien = null;
    try { quien = (await getAuth().verifyIdToken(idToken)).uid; } catch { quien = null; }
    if (quien !== ADMIN_UID) return res.status(401).json({ error: 'No autorizado' });

    const uid = String(req.body?.uid || '');
    if (!uid) return res.status(400).json({ error: 'Falta indicar la cuenta' });
    const documento = await db.collection('usuarios').doc(uid).get();
    const usuario = documento.exists ? documento.data() : null;
    if (!usuario || usuario.onboardingCompleto !== false || usuario.esPrueba === true || !usuario.email
      || !['profesional', 'clinica', 'alumnx'].includes(usuario.rol)) {
      return res.status(400).json({ error: 'A esta cuenta no le corresponde el recordatorio' });
    }

    const messageId = usuario.rol === 'alumnx'
      ? await enviarRecordatorioEstudiante(usuario.email, usuario.nombre)
      : await enviarRecordatorio(usuario.email, usuario.rol);
    const fecha = new Date().toISOString();
    await documento.ref.update({
      recordatorioEnviado: true,
      recordatorioFecha: fecha,
      recordatorioMessageId: messageId,
      recordatorioError: FieldValue.delete(),
      recordatorioErrorFecha: FieldValue.delete()
    });
    return res.status(200).json({ ok: true, fecha });
  } catch (error) {
    console.error('No se pudo reenviar el recordatorio:', error);
    return res.status(500).json({ error: 'No se pudo mandar el mail' });
  }
}

export default async function handler(req, res) {
  if (req.method === 'POST') return reenviarAUna(req, res);

  // 1) Solo Vercel (con la clave secreta) puede despertar esta función
  const encabezado = req.headers.authorization || '';
  if (!process.env.CRON_SECRET || encabezado !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  try {
    const db = obtenerFirestore();
    const ahora = Date.now();
    // fechaRegistro se guarda como texto ISO, que se puede comparar como texto
    const limiteReciente = new Date(ahora - DIAS_PARA_RECORDAR * UN_DIA).toISOString();
    const limiteRecienteEstudiantes = new Date(ahora - DIAS_PARA_RECORDAR_ESTUDIANTES * UN_DIA).toISOString();
    const limiteAntiguo = new Date(ahora - DIAS_MAXIMOS * UN_DIA).toISOString();

    // 2) Traemos las cuentas con el cuestionario sin terminar y filtramos el resto acá
    const snap = await db.collection('usuarios').where('onboardingCompleto', '==', false).get();

    let enviados = 0;
    let errores = 0;
    let avisosPush = 0;
    // Si la mensajería no arranca, seguimos igual con los mails
    let mensajeria = null;
    try {
      mensajeria = getMessaging();
    } catch (error) {
      console.error('No se pudo iniciar la mensajería para los avisos de 4 días:', error);
    }

    for (const documento of snap.docs) {
      const usuario = documento.data();

      // Aviso push de los 4 días (va aparte del mail: si falla, el mail sigue igual)
      if (mensajeria && correspondeAviso(usuario, ahora)) {
        try {
          if ((await mandarAvisoOnboarding(db, mensajeria, documento)) === 'enviado') avisosPush++;
        } catch (error) {
          console.error('No se pudo mandar el aviso de 4 días a', documento.id, error);
        }
      }

      if (usuario.recordatorioEnviado === true) continue; // ya se le mandó
      if (!usuario.email || !usuario.fechaRegistro) continue;
      const esEstudiante = usuario.rol === 'alumnx';
      if (usuario.rol !== 'profesional' && usuario.rol !== 'clinica' && !esEstudiante) continue;
      if (usuario.esPrueba === true) continue; // cuentas de prueba de la admin
      // todavía no pasaron los días (5 para profesionales y clínicas, 7 para estudiantes)
      if (usuario.fechaRegistro > (esEstudiante ? limiteRecienteEstudiantes : limiteReciente)) continue;
      if (usuario.fechaRegistro < limiteAntiguo) continue; // demasiado vieja

      try {
        const messageId = esEstudiante
          ? await enviarRecordatorioEstudiante(usuario.email, usuario.nombre)
          : await enviarRecordatorio(usuario.email, usuario.rol);
        // 3) Marcamos la cuenta para no volver a mandarle el mail (y guardamos el comprobante de Brevo)
        await documento.ref.update({
          recordatorioEnviado: true,
          recordatorioFecha: new Date().toISOString(),
          recordatorioMessageId: messageId,
          recordatorioError: FieldValue.delete(),
          recordatorioErrorFecha: FieldValue.delete()
        });
        enviados++;
      } catch (error) {
        console.error('No se pudo mandar el recordatorio a', documento.id, error);
        errores++;
        // Dejamos el motivo en la cuenta para que se vea en el panel; mañana se vuelve a intentar solo
        try {
          await documento.ref.update({
            recordatorioError: String(error?.message || error).slice(0, 200),
            recordatorioErrorFecha: new Date().toISOString()
          });
        } catch (e) {
          console.error('No se pudo guardar el error del recordatorio de', documento.id, e);
        }
      }
    }

    return res.status(200).json({ ok: true, revisadas: snap.size, enviados, errores, avisosPush });
  } catch (error) {
    console.error('Error en el recordatorio de onboarding:', error);
    return res.status(500).json({ error: 'Error inesperado' });
  }
}