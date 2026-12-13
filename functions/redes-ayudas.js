// Ayudas de la sección Redes (sin Firebase adentro, así se pueden probar solas).

// Palabras que se pueden poner en el nombre para elegir la red
const REDES = {
  "historia-ig": "Historia de Instagram",
  "post-ig": "Post de Instagram",
  "historia-fb": "Historia de Facebook",
  "estado-wa": "Estado de WhatsApp"
};

// "2026-12-10 20-05 historia-ig Nota (2).jpg" → { clave, fechaHora, red, nota }
// Si el nombre no tiene el formato, devuelve null.
function leerNombre(nombre) {
  const m = String(nombre).trim().match(/^(\d{4})-(\d{2})-(\d{2})[ _T]+(\d{1,2})[-:.h](\d{2})\s*(.*?)(\.[a-z0-9]{2,5})?$/i);
  if (!m) return null;
  const [, a, me, d, hRaw, mi, resto] = m;
  const h = hRaw.padStart(2, "0");
  // El horario del nombre es hora de Argentina (UTC-3, sin horario de verano)
  const fechaHora = new Date(`${a}-${me}-${d}T${h}:${mi}:00-03:00`);
  if (isNaN(fechaHora.getTime())) return null;
  let texto = resto.replace(/\(\d+\)\s*$/, "").trim();
  let red = "historia-ig";
  const primera = (texto.split(/\s+/)[0] || "").toLowerCase();
  if (REDES[primera]) {
    red = primera;
    texto = texto.slice(primera.length).trim();
  }
  const nota = texto.replace(/^[-·–]\s*/, "").trim();
  // horaClave: día y hora sin la red (así las indicaciones se pegan a todas las piezas de esa hora)
  return { clave: `${a}-${me}-${d}_${h}${mi}_${red}`, horaClave: `${a}-${me}-${d}_${h}${mi}`, fechaHora, red, nota };
}

// ¿Es un Google Doc de indicaciones? ("2026-12-10 20-05 INDICACIONES historia del post.gdoc")
const MIME_DOC = "application/vnd.google-apps.document";
function esIndicaciones(archivo) {
  return archivo && archivo.mimeType === MIME_DOC && /\bINDICACIONES\b/i.test(String(archivo.name || ""));
}

// Largo máximo de las indicaciones que se guardan (alcanza de sobra para un texto de historia)
const MAX_INDICACIONES = 4000;

// Deja prolijo el texto exportado del Doc: sin marca invisible del principio, sin \r ni renglones vacíos de más
function limpiarIndicaciones(texto) {
  return String(texto || "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_INDICACIONES);
}

// Traduce el error de Drive a algo que se entienda en el panel
function explicarErrorDrive(status, texto) {
  const t = String(texto || "");
  if (/accessNotConfigured|SERVICE_DISABLED|has not been used|is disabled/i.test(t)) {
    return "La «Google Drive API» está apagada en el proyecto de Firebase. Hay que activarla una vez (es gratis).";
  }
  if (/insufficient.*scope|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(t)) {
    return "La función no tiene permiso de Drive (le falta el alcance de lectura de Drive).";
  }
  if (status === 404 || /notFound|File not found/i.test(t)) {
    return "No se encontró la carpeta de Drive: puede que no esté compartida con la cuenta de las funciones o que se haya borrado.";
  }
  if (status === 401 || status === 403) {
    return "Drive no dejó entrar a la función. Revisá que la carpeta esté compartida con la cuenta de las funciones.";
  }
  return `Drive respondió con un error (${status || "sin código"}).`;
}

module.exports = { REDES, leerNombre, explicarErrorDrive, esIndicaciones, limpiarIndicaciones, MAX_INDICACIONES };
