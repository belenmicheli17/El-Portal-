// ============================================================
// Función de Vercel: envía los mails del Portal por Brevo.
// Vive en el servidor, así la clave de Brevo nunca se ve en el navegador.
// Todos los mails están escritos en el código, con el diseño único de _mailHtml.js
// (los textos de bienvenida, aprobación y rechazo están en _mailsPortal.js). Brevo solo los manda.
//
// Tipos de mail:
//  - rechazo / aprobacion: solo los puede pedir la admin.
//  - bienvenida: la pide cada persona al registrarse, pero solo se manda
//    a SU PROPIO mail y solo si la cuenta se creó hace pocos minutos.
//  - curso_inscripcion: la pide quien se inscribe a una capacitación (con sesión).
//    La confirmación va solo al mail de la sesión, si el curso está aprobado, si la inscripción
//    existe en la base y una sola vez. Los datos del curso se leen de la base, no del navegador.
//  - curso_aprobado / curso_rechazado: solo los puede pedir la admin.
// ============================================================

import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

// UID de la admin (el mismo que usan las reglas de Firestore)
const ADMIN_UID = 'JDiu4lkVyJXeoyZ3eAxuBfvc5bZ2';

// Estudiantes: solo reciben el mail de aprobación (texto en _mailsPortal.js).
// La bienvenida y el rechazo de estudiantes no se mandan.
import { REMITENTE } from './_mailHtml.js';
import { mailBienvenida, mailAprobacion, mailRechazo, mailAprobacionEstudiante } from './_mailsPortal.js';

// Tiempo máximo (en minutos) desde que se creó la cuenta para poder pedir la bienvenida
const MINUTOS_PARA_BIENVENIDA = 15;

// Le pregunta a Firebase de quién es la sesión (uid, mail y cuándo se creó la cuenta)
async function obtenerSesion(idToken) {
  const respuesta = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${process.env.FIREBASE_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken })
    }
  );
  if (!respuesta.ok) return null;
  const datos = await respuesta.json();
  const usuario = datos.users?.[0];
  if (!usuario) return null;
  return {
    uid: usuario.localId,
    // Con Google el mail a veces viene solo en los datos del proveedor
    email: usuario.email || usuario.providerUserInfo?.find((p) => p.email)?.email || '',
    creadaEn: Number(usuario.createdAt) || 0
  };
}

// Manda el pedido a Brevo y devuelve la respuesta de la función
async function enviarPorBrevo(res, cuerpo) {
  try {
    const respuesta = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': process.env.BREVO_API_KEY
      },
      body: JSON.stringify(cuerpo)
    });

    if (!respuesta.ok) {
      const texto = await respuesta.text();
      console.error('Brevo respondió con error:', respuesta.status, texto);
      // Resumimos lo que dijo Brevo (ej. «invalid_parameter: sender is not valid») para verlo en el panel
      let detalle = texto;
      try {
        const json = JSON.parse(texto);
        detalle = [json.code, json.message].filter(Boolean).join(': ') || texto;
      } catch { /* no era JSON: queda el texto */ }
      return res.status(502).json({
        error: 'Brevo no aceptó el mail',
        codigo: `brevo_${respuesta.status}`,
        detalle: String(detalle || '').slice(0, 200)
      });
    }
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Error llamando a Brevo:', error);
    return res.status(500).json({ error: 'Error inesperado al enviar', codigo: 'sin_conexion_brevo', detalle: String(error?.message || error).slice(0, 200) });
  }
}

// Acceso a la base con permisos de servidor (para comprobar la inscripción y el curso)
function baseDeDatos() {
  if (!getApps().length) {
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  }
  return getFirestore();
}

const recortar = (t, max = 120) => String(t || '').trim().slice(0, max);
const esMail = (t) => /^\S+@\S+\.\S+$/.test(String(t || ''));

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  // 1) Quién pide el mail: el navegador manda su sesión en el encabezado Authorization
  const encabezado = req.headers.authorization || '';
  const idToken = encabezado.startsWith('Bearer ') ? encabezado.slice(7) : '';
  let sesion = null;
  try {
    sesion = idToken ? await obtenerSesion(idToken) : null;
  } catch (error) {
    console.error('Error comprobando la sesión:', error);
  }
  if (!sesion) {
    return res.status(401).json({ error: 'Sesión inválida', codigo: 'sesion_invalida' });
  }

  const { tipo, nombre, motivo, rol } = req.body || {};
  // Sin espacios de más ni mayúsculas (un espacio al final hacía fallar la revisión del mail)
  const email = String(req.body?.email || '').trim().toLowerCase();
  const esAlumnx = rol === 'alumnx';
  // Si es de un alumno/a y todavía no hay plantilla para ese mail, no se manda (sin error)
  // Estudiantes: la bienvenida y el rechazo no se mandan (el de aprobación sí, más abajo)
  if (esAlumnx && (tipo === 'bienvenida' || tipo === 'rechazo')) {
    return res.status(200).json({ omitido: true });
  }

  // 2a) Bienvenida: cada persona, solo para su propio mail y recién registrada
  if (tipo === 'bienvenida') {
    const esReciente = Date.now() - sesion.creadaEn < MINUTOS_PARA_BIENVENIDA * 60 * 1000;
    if (!sesion.email || !esReciente) {
      return res.status(403).json({ error: 'No autorizado', codigo: 'no_autorizado' });
    }
    // Usamos el nombre que mandó la persona (recortado por seguridad); si no vino, saluda sin nombre
    const mail = mailBienvenida({ nombre: String(nombre || '').trim().slice(0, 60), rol });
    return enviarPorBrevo(res, {
      sender: REMITENTE,
      to: [{ email: sesion.email }],
      subject: mail.asunto,
      htmlContent: mail.html,
      textContent: mail.texto
    });
  }

  // 2b) Inscripción a una capacitación: mail al docente y confirmación a quien se inscribió.
  // La confirmación va SOLO al mail de la sesión, solo si el curso está aprobado,
  // solo si la inscripción existe en la base y una sola vez por inscripción.
  if (tipo === 'curso_inscripcion') {
    const { cursoId, inscripto = {} } = req.body || {};
    if (!cursoId || !esMail(sesion.email)) return res.status(400).json({ error: 'Datos incompletos' });
    let curso;
    let refInscripcion;
    try {
      const db = baseDeDatos();
      const snapCurso = await db.collection('capacitaciones').doc(String(cursoId)).get();
      curso = snapCurso.exists ? snapCurso.data() : null;
      if (!curso || curso.estado !== 'aprobado') return res.status(404).json({ error: 'Curso no disponible' });

      const inscripciones = await db.collection('inscripciones')
        .where('cursoId', '==', String(cursoId))
        .where('usuarioId', '==', sesion.uid)
        .limit(1)
        .get();
      if (inscripciones.empty) return res.status(403).json({ error: 'No hay inscripción' });
      refInscripcion = inscripciones.docs[0].ref;

      // Marcamos la inscripción como avisada; si ya lo estaba, no se manda de nuevo
      const yaAvisada = await db.runTransaction(async (t) => {
        const snap = await t.get(refInscripcion);
        if (snap.data()?.mailEnviado === true) return true;
        t.update(refInscripcion, { mailEnviado: true });
        return false;
      });
      if (yaAvisada) return res.status(200).json({ omitido: true });
    } catch (error) {
      console.error('Error comprobando la inscripción:', error);
      return res.status(500).json({ error: 'No se pudo comprobar la inscripción' });
    }

    const nombreInscripto = recortar(inscripto.nombre, 80) || 'colega';
    const titulo = recortar(curso.titulo);

    if (esMail(curso.email)) {
      const respuestaDocente = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json', 'api-key': process.env.BREVO_API_KEY },
        body: JSON.stringify({
          sender: REMITENTE,
          to: [{ email: curso.email }],
          subject: `Nueva inscripción — ${titulo}`,
          textContent: `Hola, ${recortar(curso.instructor, 80) || 'equipo docente'}.\n\n¡Tenés una nueva inscripción en tu curso "${titulo}"!\n\nDatos del inscripto:\nNombre: ${nombreInscripto}\nEmail: ${sesion.email}\nMatrícula: ${recortar(inscripto.matricula, 40) || 'No aplica'}\nCelular: ${recortar(inscripto.celular, 40) || 'No informado'}\n\nYa podés agregarlo a tu plataforma de dictado.\n\nEl equipo de Portal Veterinario`
        })
      }).catch(() => null);
      if (!respuestaDocente?.ok) console.error('No se pudo mandar el mail al docente');
    }

    return enviarPorBrevo(res, {
      sender: REMITENTE,
      to: [{ email: sesion.email }],
      subject: `Confirmación de inscripción — ${titulo}`,
      textContent: `Hola, ${nombreInscripto}.\n\nConfirmamos tu inscripción al curso "${titulo}".\n\nDatos del curso:\nModalidad: ${recortar(curso.modalidad, 40)}\nDuración: ${recortar(curso.duracion, 40)}\n${curso.linkExterno ? `Link de acceso: ${recortar(curso.linkExterno, 300)}\n` : ''}\nSi tenés consultas sobre el curso, podés escribirle directamente al docente a: ${esMail(curso.email) ? curso.email : 'el contacto que figura en la plataforma'}.\n\n¡Gracias por confiar en Portal Veterinario!\nEl equipo de Portal Veterinario`
    });
  }

  // 2c) Aprobación y rechazo (de cuentas y de cursos): solo la admin
  if (sesion.uid !== ADMIN_UID) {
    return res.status(403).json({ error: 'No autorizado', codigo: 'no_autorizado' });
  }
  // Completa el mail de las cuentas que quedaron guardadas sin él (entraron con Google)
  if (tipo === 'completar_mails') {
    try {
      const db = baseDeDatos();
      const sinMail = await db.collection('usuarios').where('email', '==', '').get();
      const completadas = [];
      for (const documento of sinMail.docs) {
        const cuenta = await getAuth().getUser(documento.id).catch(() => null);
        const mail = cuenta?.email || cuenta?.providerData.find((p) => p.email)?.email;
        if (!mail) continue;
        await documento.ref.update({ email: mail });
        const { estado, rol: rolCuenta, nombre: nombreCuenta, nombreCompleto } = documento.data();
        completadas.push({ uid: documento.id, email: mail, estado, rol: rolCuenta, nombre: nombreCuenta || '', nombreCompleto: nombreCompleto || nombreCuenta || '' });
      }
      return res.status(200).json({ completadas });
    } catch (error) {
      console.error('Error completando mails:', error);
      return res.status(500).json({ error: 'No se pudieron completar los mails' });
    }
  }

  // Cursos aprobados o rechazados (mail de texto simple a la institución)
  if (tipo === 'curso_aprobado' || tipo === 'curso_rechazado') {
    const { titulo, instructor } = req.body || {};
    if (!esMail(email)) return res.status(400).json({ error: 'Email inválido' });
    const saludo = `Hola, ${recortar(instructor, 80) || 'equipo docente'}.`;
    const textoMail = tipo === 'curso_aprobado'
      ? `${saludo}\n\nQueríamos contarte que tu curso "${recortar(titulo)}" fue revisado y aprobado por nuestro equipo.\n\nA partir de ahora está visible en el repertorio de capacitaciones de Portal Veterinario y los profesionales ya pueden inscribirse.\n\nSi tenés alguna consulta, respondé este mail y te ayudamos.\n\n¡Muchas gracias por ser parte de Portal Veterinario!\nEl equipo de Portal Veterinario`
      : `${saludo}\n\nRevisamos tu propuesta "${recortar(titulo)}" y por el momento no podemos publicarla porque encontramos lo siguiente:\n\n${recortar(motivo, 1500)}\n\nPodés corregirlo y volver a enviarlo cuando esté listo. Si tenés dudas sobre los cambios necesarios, respondé este mail y te orientamos.\n\nEl equipo de Portal Veterinario`;
    return enviarPorBrevo(res, {
      sender: REMITENTE,
      to: [{ email }],
      subject: tipo === 'curso_aprobado' ? 'Tu curso fue aprobado — Portal Veterinario' : 'Tu curso necesita ajustes — Portal Veterinario',
      textContent: textoMail
    });
  }

  if (tipo !== 'aprobacion' && tipo !== 'rechazo') {
    return res.status(400).json({ error: 'Tipo de mail desconocido' });
  }
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    return res.status(400).json({ error: email ? 'Email inválido' : 'La cuenta no tiene mail guardado', codigo: email ? 'email_invalido' : 'sin_email' });
  }

  if (esAlumnx && tipo === 'aprobacion') {
    const mailEstudiante = mailAprobacionEstudiante(nombre);
    return enviarPorBrevo(res, {
      sender: REMITENTE,
      to: [{ email, name: recortar(nombre, 70) || undefined }],
      subject: '¡Tu cuenta de estudiante está verificada!',
      htmlContent: mailEstudiante.html,
      textContent: mailEstudiante.texto
    });
  }

  const mail = tipo === 'aprobacion'
    ? mailAprobacion({ nombre: recortar(nombre, 70), rol })
    : mailRechazo({ nombre: recortar(nombre, 70), motivo: recortar(motivo, 1500) });
  return enviarPorBrevo(res, {
    sender: REMITENTE,
    to: [{ email, name: recortar(nombre, 70) || undefined }],
    subject: mail.asunto,
    htmlContent: mail.html,
    textContent: mail.texto
  });
}