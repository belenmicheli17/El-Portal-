import { useEffect, useRef, useState } from 'react';

// Cambiar de lugar fotos YA cargadas arrastrándolas (no confundir con ZonaArrastre, que sube archivos).
// Con mouse se arrastra directo. Con el dedo hay que mantener apretada la foto un momento;
// así deslizar la página sigue funcionando como siempre.

const ESPERA_DEDO_MS = 300;
const MARGEN_PX = 8; // cuánto puede moverse sin contar como arrastre
const BORDE_SCROLL_PX = 80;

// Devuelve una lista nueva con el elemento movido de "desde" a "hasta"
export const moverEnLista = (lista, desde, hasta) => {
  const nueva = [...lista];
  const [elemento] = nueva.splice(desde, 1);
  nueva.splice(hasta, 0, elemento);
  return nueva;
};

export default function useOrdenarFotos() {
  const [arrastre, setArrastre] = useState(null); // { grupo, desde, sobre }
  const activo = useRef(false);
  const conDedo = useRef(false);
  const soltarTodo = useRef(null);

  useEffect(() => {
    // Mientras se arrastra con el dedo, la página no se desliza.
    // Se engancha al entrar: en iPhone no alcanza con engancharlo cuando ya se está tocando.
    const frenarScroll = (e) => { if (activo.current && e.cancelable) e.preventDefault(); };
    window.addEventListener('touchmove', frenarScroll, { passive: false });
    return () => {
      window.removeEventListener('touchmove', frenarScroll);
      soltarTodo.current?.();
    };
  }, []);

  const empezar = (e, grupo, desde, mover) => {
    // Los botones y campos de adentro de la foto funcionan como siempre
    if (e.button !== 0 || !e.isPrimary || e.target.closest('button, input, textarea, a, label')) return;
    soltarTodo.current?.();
    const puntero = e.pointerId;
    const inicio = { x: e.clientX, y: e.clientY };
    let sobre = desde;
    let espera;
    conDedo.current = e.pointerType !== 'mouse';

    const activar = () => {
      activo.current = true;
      setArrastre({ grupo, desde, sobre });
    };

    const alMover = (ev) => {
      if (ev.pointerId !== puntero) return;
      if (!activo.current) {
        if (Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) < MARGEN_PX) return;
        if (conDedo.current) { terminar(); return; } // está deslizando la página
        activar();
      }
      // Cerca del borde de arriba o de abajo, la página acompaña
      if (ev.clientY < BORDE_SCROLL_PX) window.scrollBy(0, -12);
      else if (ev.clientY > window.innerHeight - BORDE_SCROLL_PX) window.scrollBy(0, 12);
      const destino = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(`[data-orden="${grupo}"]`);
      if (!destino) return;
      sobre = Number(destino.dataset.indice);
      setArrastre({ grupo, desde, sobre });
    };

    const alSoltar = (ev) => {
      if (ev.pointerId !== puntero) return;
      const hayCambio = activo.current && sobre !== desde;
      terminar();
      if (hayCambio) mover(desde, sobre);
    };

    const alCancelar = (ev) => { if (ev.pointerId === puntero) terminar(); };

    function terminar() {
      clearTimeout(espera);
      window.removeEventListener('pointermove', alMover);
      window.removeEventListener('pointerup', alSoltar);
      window.removeEventListener('pointercancel', alCancelar);
      activo.current = false;
      soltarTodo.current = null;
      setArrastre(null);
    }

    window.addEventListener('pointermove', alMover);
    window.addEventListener('pointerup', alSoltar);
    window.addEventListener('pointercancel', alCancelar);
    soltarTodo.current = terminar;
    if (conDedo.current) espera = setTimeout(activar, ESPERA_DEDO_MS);
  };

  // Lo que se le pone a cada foto de una lista. "grupo" distingue una lista de otra en la misma página.
  return (grupo, indice, mover) => {
    const enEstaLista = arrastre?.grupo === grupo;
    const esLaMovida = enEstaLista && arrastre.desde === indice;
    const esElDestino = enEstaLista && arrastre.sobre === indice && !esLaMovida;
    return {
      'data-orden': grupo,
      'data-indice': indice,
      onPointerDown: (e) => empezar(e, grupo, indice, mover),
      onDragStart: (e) => e.preventDefault(), // el navegador no arrastra la imagen por su cuenta
      onContextMenu: (e) => { if (conDedo.current) e.preventDefault(); }, // sin menú al mantener apretado
      style: {
        cursor: 'grab',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
        opacity: esLaMovida ? 0.45 : undefined,
        outline: esElDestino ? '3px solid #2D6A6A' : undefined,
        outlineOffset: esElDestino ? '2px' : undefined
      }
    };
  };
}
