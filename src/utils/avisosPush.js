// ============================================================
// AVISOS PUSH (la admin y cada persona que espera su verificación)
// Pide permiso para mostrar notificaciones, obtiene el "token" de este
// dispositivo y lo guarda en Firestore para que la función en la nube
// sepa a dónde mandar los avisos.
// Va en: src/utils/avisosPush.js
// ============================================================
import { getApp } from 'firebase/app';
import { getMessaging, getToken, deleteToken, isSupported, onMessage } from 'firebase/messaging';
import { doc, setDoc, getDoc, getDocs, deleteDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';

// Uid de la admin (el mismo de las reglas de Firestore)
export const ADMIN_UID = 'JDiu4lkVyJXeoyZ3eAxuBfvc5bZ2';

// Clave pública de Firebase Cloud Messaging (Certificados push web)
const CLAVE_VAPID = 'BLw09fSrxz3fUMtc21Hx9kINSEvmDcy_rljcJE63d0ZdJPWeHS8OIbLNd59ZxUFsBdp9_4L7KZ-y6Tg0E_wjrD0';

// ¿Este navegador sabe mostrar notificaciones push?
export const avisosSoportados = async () => {
  try {
    return 'Notification' in window && 'serviceWorker' in navigator && (await isSupported());
  } catch {
    return false;
  }
};
// Muestra el aviso cuando el Portal está abierto y a la vista
// (en ese caso Firebase no lo muestra solo, hay que hacerlo a mano)
export const escucharAvisosEnPrimerPlano = () => {
  try {
    const messaging = getMessaging(getApp());
    return onMessage(messaging, async (mensaje) => {
      const titulo = mensaje.notification?.title || 'Portal Veterinario';
      const cuerpo = mensaje.notification?.body || '';
      const link = mensaje.fcmOptions?.link || mensaje.data?.link || '/admin/validaciones';
      const registro = await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js');
      if (registro) {
        registro.showNotification(titulo, { body: cuerpo, icon: '/favicon.ico', data: { link } });
      }
    });
  } catch {
    return () => {};
  }
};

// Marca en este navegador de «no quiero más avisos» (sirve aunque se haya desactivado sin sesión)
const CLAVE_DESACTIVADOS = 'pv-avisos-desactivados';
const leerMarcaLocal = () => {
  try { return localStorage.getItem(CLAVE_DESACTIVADOS) === '1'; } catch { return false; }
};
const guardarMarcaLocal = (desactivados) => {
  try {
    if (desactivados) localStorage.setItem(CLAVE_DESACTIVADOS, '1');
    else localStorage.removeItem(CLAVE_DESACTIVADOS);
  } catch { /* sin localStorage: no pasa nada */ }
};

// Registra este dispositivo para la persona con sesión (pide permiso si hace falta)
// Con { silencioso: true } es la renovación automática (sin que la persona toque nada):
// si la persona apagó los avisos con «Desactivar», NO se vuelve a registrar sola.
// Devuelve { ok: true } o { ok: false, motivo: 'no-soportado' | 'denegado' | 'sin-sesion' | 'sin-token' | 'desactivados' | 'error' }
const registrarDispositivo = async ({ silencioso = false } = {}) => {
  try {
    const uid = auth.currentUser?.uid;
    if (!uid) return { ok: false, motivo: 'sin-sesion' };
    if (!(await avisosSoportados())) return { ok: false, motivo: 'no-soportado' };

    if (silencioso) {
      if (leerMarcaLocal()) return { ok: false, motivo: 'desactivados' };
      const usuario = (await getDoc(doc(db, 'usuarios', uid))).data() || {};
      if (usuario.avisosDesactivados === true) return { ok: false, motivo: 'desactivados' };
    }

    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') return { ok: false, motivo: 'denegado' };

    // Registramos el ayudante y esperamos a que esté realmente activo antes de pedir el token
    await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const registro = await navigator.serviceWorker.ready;
    const messaging = getMessaging(getApp());
    const token = await getToken(messaging, { vapidKey: CLAVE_VAPID, serviceWorkerRegistration: registro });
    if (!token) return { ok: false, motivo: 'sin-token' };

    // Un documento por dispositivo (el token es el nombre, así no se repite)
    await setDoc(doc(db, 'usuarios', uid, 'dispositivosPush', token), {
      token,
      dispositivo: String(navigator.userAgent || '').slice(0, 160),
      actualizadoEn: serverTimestamp()
    });
    // Marca en la cuenta (la ve la admin en «Registros a medias»). Si la persona tocó «Activar avisos»,
    // vuelve a recibirlos aunque antes los haya desactivado.
    if (!silencioso) guardarMarcaLocal(false);
    // Si esta marca falla, igual cuenta como activado (el dispositivo ya quedó guardado)
    if (uid !== ADMIN_UID) {
      try {
        await setDoc(doc(db, 'usuarios', uid), {
          avisosPush: true,
          ...(silencioso ? {} : { avisosDesactivados: false })
        }, { merge: true });
      } catch (error) {
        console.error('No se pudo guardar la marca de avisos en la cuenta:', error);
      }
    }
    return { ok: true };
  } catch (error) {
    console.error('No se pudieron activar los avisos:', error);
    return { ok: false, motivo: 'error', detalle: String(error?.code || error?.message || error).slice(0, 90) };
  }
};

// Visitantes sin cuenta (franja del inicio con el Portal ya agregado al celu):
// pide permiso y guarda SOLO el token del dispositivo en avisosVisitantes/{token}, sin datos personales.
// Si las reglas de Firestore todavía no permiten guardarlo, falla en silencio (el permiso igual quedó dado).
// Devuelve { ok: true } solo si el token quedó guardado; si no { ok: false, motivo: 'no-soportado' | 'denegado' | 'sin-token' | 'sin-guardar' | 'error' }
export const activarAvisosVisitante = async () => {
  try {
    if (!(await avisosSoportados())) return { ok: false, motivo: 'no-soportado' };
    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') return { ok: false, motivo: 'denegado' };
    await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const registro = await navigator.serviceWorker.ready;
    const token = await getToken(getMessaging(getApp()), { vapidKey: CLAVE_VAPID, serviceWorkerRegistration: registro });
    if (!token) return { ok: false, motivo: 'sin-token' };
    const ua = String(navigator.userAgent || '');
    const plataforma = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
      ? 'ios'
      : /Android/i.test(ua) ? 'android' : 'otro';
    try {
      await setDoc(doc(db, 'avisosVisitantes', token), { token, plataforma, actualizadoEn: serverTimestamp() });
    } catch (error) {
      // Sin las reglas nuevas puestas, Firestore no deja guardar: no rompemos nada, pero no es un "listo"
      console.warn('No se pudo guardar el aviso del visitante (¿faltan las reglas?):', error?.code || error);
      return { ok: false, motivo: 'sin-guardar' };
    }
    guardarMarcaLocal(false);
    return { ok: true };
  } catch (error) {
    console.error('No se pudieron activar los avisos del visitante:', error);
    return { ok: false, motivo: 'error' };
  }
};

// Panel admin: solo la admin
export const activarAvisos = async () => {
  if (auth.currentUser?.uid !== ADMIN_UID) return { ok: false, motivo: 'no-admin' };
  return registrarDispositivo();
};

// Quien envía su perfil a verificación: para avisarle cuando quede verificado
// ({ silencioso: true } cuando el permiso ya estaba dado y se renueva solo)
export const activarAvisosDeVerificacion = (opciones) => registrarDispositivo(opciones);

// Quien arranca el alta: para avisarle si le falta algo para terminar y novedades importantes
export const activarAvisosDelAlta = (opciones) => registrarDispositivo(opciones);

// Banner «¿No querés recibir más avisos? Desactivar» (aparece al abrir un aviso).
// Apaga los avisos de esta persona: borra este dispositivo de Google (sirve aunque no haya sesión)
// y, si hay sesión, borra todos sus dispositivos guardados y marca avisosDesactivados.
// Las funciones que mandan avisos miran esa marca y no le mandan nada más.
export const desactivarAvisos = async () => {
  // 0) Marca en este navegador: la renovación automática no lo vuelve a registrar
  guardarMarcaLocal(true);
  let algoSalio = leerMarcaLocal();
  // 1) Este dispositivo deja de existir para Google (aunque no haya sesión iniciada).
  //    Usamos el ayudante (service worker) que ya está registrado, para no crear otro.
  try {
    const registro = (await avisosSoportados()) && Notification.permission === 'granted'
      ? await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js')
      : null;
    if (registro) {
      const messaging = getMessaging(getApp());
      // getToken con el registro existente le dice a Firebase cuál usar (devuelve el token que ya había)
      await getToken(messaging, { vapidKey: CLAVE_VAPID, serviceWorkerRegistration: registro });
      await deleteToken(messaging);
      algoSalio = true;
    }
  } catch (error) {
    console.error('No se pudo borrar el aviso de este dispositivo:', error);
  }
  // 2) Con sesión: borramos todos sus dispositivos y dejamos la marca en la cuenta
  const uid = auth.currentUser?.uid;
  if (uid && uid !== ADMIN_UID) {
    try {
      const dispositivos = await getDocs(collection(db, 'usuarios', uid, 'dispositivosPush'));
      await Promise.all(dispositivos.docs.map((d) => deleteDoc(d.ref)));
      await setDoc(doc(db, 'usuarios', uid), {
        avisosDesactivados: true,
        avisosDesactivadosFecha: new Date().toISOString(),
        avisosPush: false
      }, { merge: true });
      algoSalio = true;
    } catch (error) {
      console.error('No se pudieron desactivar los avisos de la cuenta:', error);
    }
  }
  return { ok: algoSalio };
};

// ¿El navegador va a mostrar su cartelito de permiso? (solo si todavía no se respondió)
// Lo usan las tarjetas de avisos para mostrar «Ahora tocá Permitir» mientras está abierto.
export const vaAPreguntarElNavegador = () => {
  try { return typeof Notification !== 'undefined' && Notification.permission === 'default'; } catch { return false; }
};
