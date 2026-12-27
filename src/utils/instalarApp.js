// ============================================================
// INSTALAR EL PORTAL COMO ACCESO DIRECTO (web instalable)
// - En Android (Chrome) el navegador avisa con "beforeinstallprompt" que se puede instalar:
//   guardamos ese aviso para mostrar el cartel de instalación cuando la persona toque el botón.
// - En iPhone/iPad no existe ese aviso: hay que hacerlo a mano (Compartir → Agregar a inicio).
// Este archivo se carga al abrir el sitio (desde App.jsx) para no perderse el aviso del navegador.
// Va en: src/utils/instalarApp.js
// ============================================================

let avisoGuardado = null; // el "permiso para instalar" que da Chrome
let seInstaloRecien = false; // true si se agregó el ícono en esta visita (Android avisa con "appinstalled")
const interesados = new Set(); // componentes que quieren enterarse cuando cambia

const contarCambio = () => interesados.forEach((fn) => fn());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (evento) => {
    // Evitamos el cartelito automático de Chrome: lo mostramos nosotros cuando la persona quiera
    evento.preventDefault();
    avisoGuardado = evento;
    contarCambio();
  });
  // Numerito de avisos sobre el ícono (iPhone): se borra al abrir o volver al Portal
  const borrarNumerito = () => { if (document.visibilityState === 'visible') navigator.clearAppBadge?.().catch(() => {}); };
  borrarNumerito();
  document.addEventListener('visibilitychange', borrarNumerito);
  window.addEventListener('appinstalled', () => {
    avisoGuardado = null;
    seInstaloRecien = true;
    contarCambio();
  });
}

// ¿Es un iPhone o iPad? (los iPad nuevos dicen ser una Mac, pero tienen pantalla táctil)
export const esIOS = () => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
};

// ¿Es un celular o tablet? (para mostrar el botón de instalar solo ahí)
export const esCelular = () => {
  if (typeof navigator === 'undefined') return false;
  return esIOS() || /Android|Mobile/i.test(navigator.userAgent || '');
};

// ¿El Portal está abierto desde el ícono instalado (y no desde el navegador)?
export const estaInstalada = () => {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
};

// ¿Chrome nos dejó un aviso para instalar? (Android)
export const sePuedeInstalarDirecto = () => !!avisoGuardado;

// Muestra el cartel de instalación de Chrome. Devuelve true si la persona aceptó.
export const instalarDirecto = async () => {
  if (!avisoGuardado) return false;
  const aviso = avisoGuardado;
  aviso.prompt();
  const { outcome } = await aviso.userChoice;
  // El aviso sirve una sola vez
  avisoGuardado = null;
  if (outcome === 'accepted') seInstaloRecien = true;
  contarCambio();
  return outcome === 'accepted';
};

// Para que un componente se entere cuando Chrome da (o quita) el permiso de instalar
export const escucharInstalacion = (fn) => {
  interesados.add(fn);
  return () => interesados.delete(fn);
};

// ¿Se agregó el ícono del Portal en esta visita? (Android; en iPhone no hay aviso)
export const seAgregoRecien = () => seInstaloRecien;

// Visitante sin cuenta que abre el ícono: se lo lleva a la Cartilla UNA sola vez por visita
// (lo usan AbrirApp.jsx e inicio.jsx). Si el navegador no deja guardar, se recuerda en memoria
// mientras la pestaña esté abierta, así tocar el logo siempre deja ver el inicio.
const CLAVE_IDA_CARTILLA = 'pv-icono-a-cartilla';
let yaFueACartilla = false;
export const yaSeLlevoACartilla = () => {
  if (yaFueACartilla) return true;
  try { return !!sessionStorage.getItem(CLAVE_IDA_CARTILLA); } catch { return false; }
};
export const marcarIdaACartilla = () => {
  yaFueACartilla = true;
  try { sessionStorage.setItem(CLAVE_IDA_CARTILLA, '1'); } catch { /* sin almacenamiento: queda en memoria */ }
};
