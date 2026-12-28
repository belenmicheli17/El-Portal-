// Importamos las herramientas principales de Firebase
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import { getStorage } from "firebase/storage";
import { getFunctions } from "firebase/functions";

const firebaseConfig = {
  apiKey: "AIzaSyA9DsYU4-LEelrXFIiPpk9_nYErpZSqYTM",
  authDomain: "el-portal-veterinario-3ab72.firebaseapp.com",
  projectId: "el-portal-veterinario-3ab72",
  storageBucket: "el-portal-veterinario-3ab72.firebasestorage.app",
  messagingSenderId: "939343810474",
  appId: "1:939343810474:web:8e31c0f498330e85cfe5d3",
  measurementId: "G-6VQ6GT3ZQ9"
};

// Inicializamos la aplicación
const app = initializeApp(firebaseConfig);

// Exportamos "db" (Base de datos) y "auth" (Autenticación) para usarlos en el resto de tu web
export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
// Conexión con las funciones en la nube (el "mini servidor" de Google)
export const functions = getFunctions(app, 'us-central1');

// Pide un mail a la función del servidor (/api/enviar-mail), que es la única que tiene la clave de Brevo.
// Devuelve true si salió bien y false si falló, para poder avisarle a la persona.
export const pedirMail = async (datos) => {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return false;
    const respuesta = await fetch('/api/enviar-mail', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(datos)
    });
    return respuesta.ok;
  } catch (e) {
    console.error('No se pudo pedir el mail:', e);
    return false;
  }
};

// ----- Medición (Google Analytics + Microsoft Clarity) -----
// Se prende solo si la persona aceptó las cookies, y solo en el sitio real (no en localhost ni en vistas previas)
const CLARITY_ID = 'zjvepe7ksl'; // Project ID de Microsoft Clarity
let analytics = null;
let prendida = false;

// La admin no cuenta en las métricas. Cuando inicia sesión, ese navegador queda marcado para siempre:
// así tampoco cuenta sin sesión ni con las cuentas de prueba (se entra a ellas desde la admin).
export const UID_ADMIN = 'JDiu4lkVyJXeoyZ3eAxuBfvc5bZ2';
const CLAVE_PROPIO = 'pv-equipo-propio';
export const esDispositivoPropio = () => {
  if (auth.currentUser?.uid === UID_ADMIN) return true;
  try { return localStorage.getItem(CLAVE_PROPIO) === 'si'; } catch { return false; }
};
onAuthStateChanged(auth, async (usuario) => {
  if (usuario?.uid !== UID_ADMIN) return;
  try { localStorage.setItem(CLAVE_PROPIO, 'si'); } catch { /* sin almacenamiento: se reconoce por la sesión */ }
  // Si la medición ya se había prendido en esta visita, la apagamos
  window.clarity?.('stop');
  if (analytics) (await import('firebase/analytics')).setAnalyticsCollectionEnabled(analytics, false);
});
const esSitioReal = () => typeof window !== 'undefined' && window.location.hostname.endsWith('portalveterinario.ar');

export const prenderMedicion = async () => {
  if (prendida || !esSitioReal() || localStorage.getItem('cookieConsent_v2') !== 'true') return;
  prendida = true;
  // Esperamos a saber quién es antes de prender nada
  await auth.authStateReady();
  if (esDispositivoPropio()) return;
  try {
    // Google Analytics (se carga aparte para no hacer más pesada la primera carga)
    const { getAnalytics, isSupported } = await import('firebase/analytics');
    if (await isSupported()) analytics = getAnalytics(app);
  } catch (e) {
    console.error('No se pudo prender Google Analytics:', e);
  }
  // Microsoft Clarity (código oficial de instalación)
  if (CLARITY_ID) {
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, 'clarity', 'script', CLARITY_ID);
    // Marca cada visita como "con cuenta" o "sin cuenta" (sin ningún dato de la persona),
    // para poder filtrar las grabaciones en Clarity → Filtros → Etiquetas personalizadas
    onAuthStateChanged(auth, (usuario) => {
      if (!esDispositivoPropio()) window.clarity?.('set', 'cuenta', usuario ? 'con cuenta' : 'sin cuenta');
    });
  }
};

// Registra un evento (ej: 'registro_iniciado'). Si la medición está apagada, no hace nada.
export const registrarEvento = async (nombre, datos = {}) => {
  try {
    if (!analytics) return;
    const { logEvent } = await import('firebase/analytics');
    logEvent(analytics, nombre, datos);
  } catch (e) {
    console.error('No se pudo registrar el evento:', e);
  }
};  