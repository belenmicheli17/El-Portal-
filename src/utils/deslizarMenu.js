// Gesto de deslizar en el celu para abrir y cerrar un menú.
// Abrir: deslizar desde el borde (izquierdo o derecho) hacia el centro.
// Cerrar: con el menú abierto, deslizar hacia cualquier costado.
// Ojo: en algunos celulares el gesto desde el mismo borde es "volver atrás" del sistema;
// por eso se toma desde un poco más adentro del borde (hasta 60 px).
import { useEffect, useRef } from 'react';

const BORDE = 60;        // desde cuántos píxeles del borde cuenta como "desde el borde"
const DISTANCIA = 70;    // cuánto hay que deslizar para que cuente
const SOLO_CELU = 1024;  // en pantallas más anchas no se usa

// ¿El dedo está sobre algo que se desliza de costado (un carrusel, una fila de botones)? Ahí no abrimos el menú.
const dentroDeAlgoQueSeDesliza = (elemento) => {
  for (let el = elemento; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 2) {
      const estilo = getComputedStyle(el).overflowX;
      if (estilo === 'auto' || estilo === 'scroll') return true;
    }
  }
  return false;
};

export function useDeslizarMenu(abierto, abrir, cerrar) {
  const inicio = useRef(null);
  // Guardamos lo último sin volver a enganchar el gesto
  const estado = useRef({ abierto, abrir, cerrar });
  useEffect(() => { estado.current = { abierto, abrir, cerrar }; }, [abierto, abrir, cerrar]);

  useEffect(() => {
    const alTocar = (e) => {
      // En el celu solamente, con un dedo, y nunca encima de una ventana abierta (por ejemplo, el CV en grande)
      if (window.innerWidth >= SOLO_CELU || e.touches.length !== 1 || e.target.closest?.('[aria-modal="true"]')) { inicio.current = null; return; }
      const t = e.touches[0];
      const ancho = window.innerWidth;
      const desdeBorde = t.clientX <= BORDE ? 'izquierda' : t.clientX >= ancho - BORDE ? 'derecha' : null;
      inicio.current = { x: t.clientX, y: t.clientY, desdeBorde, enCarrusel: dentroDeAlgoQueSeDesliza(e.target) };
    };
    const alSoltar = (e) => {
      const i = inicio.current;
      inicio.current = null;
      if (!i) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - i.x;
      const dy = t.clientY - i.y;
      // Tiene que ser un deslizamiento de costado, no para arriba o abajo
      if (Math.abs(dx) < DISTANCIA || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      const { abierto: estaAbierto, abrir: abrirMenu, cerrar: cerrarMenu } = estado.current;
      if (estaAbierto) { cerrarMenu(); return; }
      if (i.enCarrusel) return;
      if ((i.desdeBorde === 'izquierda' && dx > 0) || (i.desdeBorde === 'derecha' && dx < 0)) abrirMenu();
    };
    document.addEventListener('touchstart', alTocar, { passive: true });
    document.addEventListener('touchend', alSoltar, { passive: true });
    return () => {
      document.removeEventListener('touchstart', alTocar);
      document.removeEventListener('touchend', alSoltar);
    };
  }, []);
}
