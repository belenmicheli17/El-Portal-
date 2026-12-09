// Lleva la pantalla hasta el campo que falta completar, lo marca un momento y le pone el foco.
// "donde" puede ser:
//   - un selector (ej. '[data-campo="rol"]' o '#ob-mat'), o
//   - el texto con que empieza la etiqueta del campo (ej. 'Número de matrícula').
// Si no lo encuentra, lleva al cartel de error ([data-aviso-error]).
const ENFOCABLES = 'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';

const visible = (el) => !!el && el.offsetParent !== null;

function buscarPorEtiqueta(texto) {
  const candidatos = document.querySelectorAll('main label, main span, main p, main h2, main h3, main legend, label, legend');
  for (const el of candidatos) {
    if (el.closest('[data-aviso-error]')) continue;
    if (visible(el) && el.textContent.trim().startsWith(texto)) return el;
  }
  return null;
}

// El primer campo para escribir o tocar que aparece después de la etiqueta
function campoDespuesDe(etiqueta) {
  if (etiqueta.htmlFor) return document.getElementById(etiqueta.htmlFor);
  const dentro = etiqueta.querySelector?.(ENFOCABLES);
  if (dentro) return dentro;
  for (const el of document.querySelectorAll(ENFOCABLES)) {
    if (visible(el) && (etiqueta.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) return el;
  }
  return null;
}

export function irAlCampo(donde) {
  try {
    let etiqueta = null;
    let campo = null;
    if (donde && /^[#[.]/.test(donde)) {
      const el = [...document.querySelectorAll(donde)].find(visible) || document.querySelector(donde);
      if (el) {
        campo = el.matches(ENFOCABLES) ? el : el.querySelector(ENFOCABLES);
        etiqueta = el;
      }
    } else if (donde) {
      etiqueta = buscarPorEtiqueta(donde);
      if (etiqueta) campo = campoDespuesDe(etiqueta);
    }

    const destino = etiqueta || document.querySelector('[data-aviso-error]');
    if (!destino) return;
    destino.scrollIntoView({ behavior: 'smooth', block: 'center' });

    // Marca suave en el campo (o en la etiqueta si no hay donde escribir)
    const marcar = campo && campo.tagName !== 'BUTTON' ? campo : etiqueta;
    if (marcar) {
      marcar.classList.remove('pv-campo-falta');
      void marcar.offsetWidth; // reinicia la animación si se repite
      marcar.classList.add('pv-campo-falta');
      setTimeout(() => marcar.classList.remove('pv-campo-falta'), 2700);
    }
    // El foco, cuando ya terminó de deslizarse (en el celu abre el teclado en ese campo)
    if (campo && ['INPUT', 'TEXTAREA', 'SELECT'].includes(campo.tagName)) {
      setTimeout(() => campo.focus({ preventScroll: true }), 500);
    }
  } catch { /* nunca tiene que romper el formulario */ }
}

export default irAlCampo;
