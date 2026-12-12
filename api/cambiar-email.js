// ============================================================
// Función de Vercel: cambiar el MAIL DE ACCESO de una cuenta (el que se usa para entrar).
// Vive en el servidor porque cambia dos lugares a la vez: el sistema de acceso
// (Firebase Auth) y el documento de la persona en "usuarios".
//
// Tres acciones (campo "accion"):
//  - pedir: la persona (con sesión recién confirmada con su contraseña) pide cambiar su mail.
//    Le mandamos un mail con un link al mail NUEVO; el cambio no se hace hasta abrir ese link.
//    Así nadie puede poner un mail que no es suyo.
//  - confirmar: se abre desde el link del mail. Si el link es válido, se hace el cambio.
//  - admin: solo la admin. Cambia el mail directo, sin mandar nada (para cuando la persona
//    no puede entrar o se equivocó al registrarse).
// ============================================================
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { armarMail, escaparHtml } from './_mailHtml.js';

// UID de la admin (el mismo que usan las reglas de Firestore)
const ADMIN_UID = 'JDiu4lkVyJXeoyZ3eAxuBfvc5bZ2';

// Cuánto dura el link del mail antes de vencer
const HORAS_VALIDEZ_LINK = 24;
// La contraseña tiene que haberse confirmado hace menos de esto para poder pedir el cambio
const MINUTOS_SESION_RECIENTE = 5;
// Tiempo mínimo entre dos pedidos de la misma cuenta (evita llenar de mails a otra persona)
const SEGUNDOS_ENTRE_PEDIDOS = 60;
const ultimosPedidos = new Map();

// Dominio del sitio publicado (el que se usa si el pedido viene de un lugar no permitido)
const DOMINIO_PRINCIPAL = 'https://www.portalveterinario.ar';
// Dominios desde los que se puede pedir el cambio: el sitio y las vistas previas de este proyecto en Vercel
const DOMINIO_PERMITIDO = /^(www\.)?portalveterinario\.ar$|^[a-z0-9-]+-belenmicheli02-3808s-projects\.vercel\.app$/;

// Arma el link base con el dominio desde donde se pidió el cambio (se lee del encabezado, nunca del cuerpo del pedido)
function dominioDelPedido(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  return DOMINIO_PERMITIDO.test(host) ? `https://${host}` : DOMINIO_PRINCIPAL;
}

const esMail = (texto) => /^\S+@\S+\.\S+$/.test(texto);

function iniciarFirebaseAdmin() {
  if (getApps().length === 0) {
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  }
}

// ── Link firmado ──
// El link lleva: quién es (uid), su mail de antes, el mail nuevo y cuándo vence.
// La firma impide que alguien lo modifique. Usa el mismo secreto (CRON_SECRET) que los links de baja de avisos.
const firmar = (datosEnBase64) =>
  createHmac('sha256', `cambiar-email:${process.env.CRON_SECRET || ''}`).update(datosEnBase64).digest('base64url');

function crearToken(datos) {
  const cuerpo = Buffer.from(JSON.stringify(datos)).toString('base64url');
  return `${cuerpo}.${firmar(cuerpo)}`;
}

function leerToken(token) {
  const [cuerpo, firma] = String(token || '').split('.');
  if (!cuerpo || !firma || !process.env.CRON_SECRET) return null;
  const esperada = Buffer.from(firmar(cuerpo));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;
  try {
    const datos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8'));
    if (!datos.uid || !datos.actual || !datos.nuevo || !datos.vence || Date.now() > datos.vence) return null;
    return datos;
  } catch {
    return null;
  }
}

// Revisa que el mail nuevo no lo tenga otra cuenta. Devuelve true si está libre.
async function mailLibre(nuevo, uidPropio) {
  try {
    const existente = await getAuth().getUserByEmail(nuevo);
    return existente.uid === uidPropio;
  } catch (error) {
    if (error?.code === 'auth/user-not-found') return true;
    throw error;
  }
}

// Hace el cambio de verdad: sistema de acceso + documento en "usuarios"
async function aplicarCambio(uid, nuevo) {
  await getAuth().updateUser(uid, { email: nuevo, emailVerified: true });
  await getFirestore().collection('usuarios').doc(uid).set({ email: nuevo }, { merge: true });
  // Cierra las sesiones abiertas: tiene que volver a entrar con el mail nuevo
  await getAuth().revokeRefreshTokens(uid);
}

async function mandarMailConfirmacion(nuevo, nombre, link) {
  const primerNombre = String(nombre || '').trim().split(/\s+/)[0];
  const { html, texto } = armarMail({
    icono: '✉️',
    titulo: 'Confirmá tu nuevo mail',
    parrafos: [
      `Hola${primerNombre ? ' ' + escaparHtml(primerNombre) : ''}! Pediste usar este mail para entrar a Portal Veterinario.`,
      'Para confirmarlo, tocá el botón. Hasta que lo hagas, seguís entrando con tu mail de siempre.'
    ],
    boton: 'Confirmar mi nuevo mail',
    enlace: link,
    posdata: `El link sirve por ${HORAS_VALIDEZ_LINK} horas. Si no pediste este cambio, ignorá este mail: no pasa nada.`
  });
  const respuesta = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json', 'api-key': process.env.BREVO_API_KEY },
    body: JSON.stringify({
      sender: { name: 'Portal Veterinario', email: 'hola@portalveterinario.ar' },
      to: [{ email: nuevo }],
      subject: 'Confirmá tu nuevo mail de acceso',
      htmlContent: html,
      textContent: texto
    })
  });
  if (!respuesta.ok) throw new Error(`Brevo respondió ${respuesta.status}: ${await respuesta.text()}`);
}

// Lee la sesión del encabezado "Authorization: Bearer ..." y comprueba que sea real
async function leerSesion(req) {
  const encabezado = String(req.headers.authorization || '');
  if (!encabezado.startsWith('Bearer ')) return null;
  try {
    return await getAuth().verifyIdToken(encabezado.slice(7));
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });

  const { accion } = req.body || {};

  try {
    iniciarFirebaseAdmin();

    // ── CONFIRMAR: se abre desde el link del mail (no necesita sesión) ──
    if (accion === 'confirmar') {
      const datos = leerToken(req.body?.token);
      if (!datos) return res.status(400).json({ error: 'link_invalido' });

      const cuenta = await getAuth().getUser(datos.uid);
      // Ya se hizo antes (por ejemplo, tocó el link dos veces): lo damos por bueno
      if ((cuenta.email || '').toLowerCase() === datos.nuevo) return res.status(200).json({ ok: true, email: datos.nuevo });
      // Si su mail cambió por otro lado desde que pidió esto, el link ya no vale
      if ((cuenta.email || '').toLowerCase() !== datos.actual) return res.status(400).json({ error: 'link_invalido' });
      if (!(await mailLibre(datos.nuevo, datos.uid))) return res.status(409).json({ error: 'mail_en_uso' });

      await aplicarCambio(datos.uid, datos.nuevo);
      return res.status(200).json({ ok: true, email: datos.nuevo });
    }

    // Las otras dos acciones necesitan una sesión real
    const sesion = await leerSesion(req);
    if (!sesion) return res.status(401).json({ error: 'sin_sesion' });

    const nuevo = String(req.body?.nuevoEmail || '').trim().toLowerCase();
    if (!esMail(nuevo)) return res.status(400).json({ error: 'mail_invalido' });

    // ── ADMIN: cambio directo ──
    if (accion === 'admin') {
      if (sesion.uid !== ADMIN_UID) return res.status(403).json({ error: 'no_autorizada' });
      const uid = String(req.body?.uid || '');
      if (!uid) return res.status(400).json({ error: 'falta_uid' });
      if (!(await mailLibre(nuevo, uid))) return res.status(409).json({ error: 'mail_en_uso' });
      await aplicarCambio(uid, nuevo);
      return res.status(200).json({ ok: true, email: nuevo });
    }

    // ── PEDIR: la persona pide cambiar su propio mail ──
    if (accion === 'pedir') {
      // La contraseña tiene que haberse confirmado hace un momento
      const segundosDesdeClave = Math.floor(Date.now() / 1000) - Number(sesion.auth_time || 0);
      if (segundosDesdeClave > MINUTOS_SESION_RECIENTE * 60) return res.status(401).json({ error: 'sesion_vieja' });

      const cuenta = await getAuth().getUser(sesion.uid);
      const actual = (cuenta.email || '').toLowerCase();
      if (nuevo === actual) return res.status(400).json({ error: 'mismo_mail' });
      if (!(await mailLibre(nuevo, sesion.uid))) return res.status(409).json({ error: 'mail_en_uso' });

      const ahora = Date.now();
      if (ahora - (ultimosPedidos.get(sesion.uid) || 0) < SEGUNDOS_ENTRE_PEDIDOS * 1000) {
        return res.status(429).json({ error: 'muy_seguido' });
      }
      ultimosPedidos.set(sesion.uid, ahora);

      const token = crearToken({
        uid: sesion.uid,
        actual,
        nuevo,
        vence: ahora + HORAS_VALIDEZ_LINK * 60 * 60 * 1000
      });
      const link = `${dominioDelPedido(req)}/confirmar-email?token=${encodeURIComponent(token)}`;
      const usuario = await getFirestore().collection('usuarios').doc(sesion.uid).get();

      try {
        await mandarMailConfirmacion(nuevo, usuario.data()?.nombre, link);
      } catch (error) {
        ultimosPedidos.delete(sesion.uid); // que pueda reintentar enseguida
        throw error;
      }
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'accion_invalida' });
  } catch (error) {
    console.error('Error en cambiar-email:', error);
    return res.status(500).json({ error: 'error_del_servidor' });
  }
}
