// Anuncia un texto a los lectores de pantalla (personas ciegas) por la zona
// invisible "pv-anuncios" que está en App.jsx. No repite el mismo texto si ya se
// dijo en los últimos 2 segundos. Si la zona todavía no existe, no hace nada.
let ultimoTexto = '';
let ultimaVez = 0;
let espera = null;

export function anunciar(texto) {
  if (!texto || typeof document === 'undefined') return;
  const ahora = Date.now();
  if (texto === ultimoTexto && ahora - ultimaVez < 2000) return;
  const zona = document.getElementById('pv-anuncios');
  if (!zona) return;
  ultimoTexto = texto;
  ultimaVez = ahora;
  // Se vacía y se vuelve a llenar, así se lee aunque el mensaje se repita
  zona.textContent = '';
  clearTimeout(espera);
  espera = setTimeout(() => { zona.textContent = texto; }, 50);
}

export default anunciar;
