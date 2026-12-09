// Registra los errores de JavaScript que pasan en el navegador de las personas:
// - Los manda a Avisos del panel admin (etiqueta "Error de la página"), con la página y el navegador.
// - Los marca en Clarity con la etiqueta "error_js", para filtrar esas grabaciones y verlas.
// Para no llenar el panel: cada error distinto se manda una sola vez por visita, y como mucho 5 por visita.
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';

const yaEnviados = new Set();
const MAXIMO = 5;

// Errores que no son nuestros o no dicen nada útil
const IGNORAR = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /chrome-extension:|moz-extension:|safari-extension:/i,
  /Non-Error promise rejection captured/i,
];

export function registrarError(mensaje, donde = '') {
  try {
    const texto = String(mensaje || 'Error sin mensaje').replace(/\s+/g, ' ').trim();
    if (IGNORAR.some((r) => r.test(texto) || r.test(donde))) return;
    if (yaEnviados.has(texto) || yaEnviados.size >= MAXIMO) return;
    yaEnviados.add(texto);

    // Clarity: etiqueta para encontrar la grabación de esta visita
    if (typeof window.clarity === 'function') {
      window.clarity('set', 'error_js', texto.slice(0, 100));
      window.clarity('event', 'error_js');
    }

    const usuario = auth.currentUser;
    addDoc(collection(db, 'reportes'), {
      lugar: 'error-js',
      detalle: `${texto}${donde ? ` — ${donde}` : ''}`.slice(0, 300),
      ruta: String(window.location.pathname + window.location.search).slice(0, 200),
      uid: usuario?.uid || '',
      email: usuario?.email || '',
      navegador: String(navigator.userAgent || '').slice(0, 200),
      fecha: serverTimestamp(),
      estado: 'nuevo',
    }).catch(() => { /* si no se pudo guardar, no hacemos nada más */ });
  } catch { /* registrar un error nunca tiene que romper la página */ }
}

// Escucha los errores de toda la página (se llama una vez, al arrancar)
export function escucharErrores() {
  window.addEventListener('error', (e) => {
    const archivo = e.filename ? `${String(e.filename).split('/').pop()}:${e.lineno || 0}` : '';
    registrarError(e.message || e.error?.message, archivo);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const motivo = e.reason;
    registrarError(motivo?.message || motivo, 'promesa sin atrapar');
  });
}
