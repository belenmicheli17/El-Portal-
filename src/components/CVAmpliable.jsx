// Currículum que se puede ver en grande: muestra la vista chica de siempre y, al tocarla
// (o el botón "Ver en grande"), lo abre a pantalla completa dentro del Portal, con zoom.
// Sirve igual para PDF y para foto. No abre pestañas nuevas ni el visor del navegador.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import VisorPdf from './VisorPdf';

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 4;
const limitar = (z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));

function PantallaCompleta({ url, esFoto, textoError, alCerrar }) {
  const [zoom, setZoom] = useState(1);
  const [anchoBase, setAnchoBase] = useState(() => Math.min(window.innerWidth - 24, 900));
  const zona = useRef(null);
  const botonCerrar = useRef(null);
  const pellizco = useRef(null);
  // El zoom de este momento, para el gesto de pellizcar (que se engancha una sola vez)
  const zoomActual = useRef(zoom);
  useEffect(() => { zoomActual.current = zoom; }, [zoom]);

  // Mientras está abierto: la página de atrás no se mueve, Escape cierra y el foco va a la X
  useEffect(() => {
    const scrollPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    botonCerrar.current?.focus();
    const alTeclear = (e) => {
      if (e.key === 'Escape') {
        // Se escucha en la fase de captura y se frena acá: así la ficha que está debajo no se cierra también
        e.stopPropagation();
        alCerrar();
      }
      if (e.key === '+' || e.key === '=') setZoom((z) => limitar(z + 0.25));
      if (e.key === '-') setZoom((z) => limitar(z - 0.25));
    };
    const alCambiarTamano = () => setAnchoBase(Math.min(window.innerWidth - 24, 900));
    window.addEventListener('keydown', alTeclear, true);
    window.addEventListener('resize', alCambiarTamano);
    return () => {
      document.body.style.overflow = scrollPrevio;
      window.removeEventListener('keydown', alTeclear, true);
      window.removeEventListener('resize', alCambiarTamano);
    };
  }, [alCerrar]);

  // Pellizcar con dos dedos en el celu: agranda o achica
  useEffect(() => {
    const caja = zona.current;
    if (!caja) return undefined;
    const distancia = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const inicio = (e) => {
      if (e.touches.length === 2) pellizco.current = { d: distancia(e.touches), zoom: zoomActual.current };
    };
    const mover = (e) => {
      if (e.touches.length === 2 && pellizco.current) {
        e.preventDefault(); // que no haga zoom la página entera
        setZoom(limitar(pellizco.current.zoom * (distancia(e.touches) / pellizco.current.d)));
      }
    };
    const fin = (e) => { if (e.touches.length < 2) pellizco.current = null; };
    caja.addEventListener('touchstart', inicio, { passive: true });
    caja.addEventListener('touchmove', mover, { passive: false });
    caja.addEventListener('touchend', fin, { passive: true });
    return () => {
      caja.removeEventListener('touchstart', inicio);
      caja.removeEventListener('touchmove', mover);
      caja.removeEventListener('touchend', fin);
    };
  }, []);
  const botonRedondo = 'w-11 h-11 rounded-full flex items-center justify-center bg-white/10 text-white hover:bg-white/20 transition-colors disabled:opacity-40';

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Currículum en pantalla completa" className="fixed inset-0 z-[20000] bg-[#0A0A0A] flex flex-col">
      <div className="flex items-center justify-between gap-3 px-3 py-3 shrink-0">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setZoom((z) => limitar(z - 0.25))} disabled={zoom <= ZOOM_MIN} className={botonRedondo} aria-label="Achicar">
            <ZoomOut className="w-5 h-5" />
          </button>
          <button type="button" onClick={() => setZoom(1)} className="min-w-[56px] h-11 px-2 rounded-full text-white text-[15px] md:text-[13px] font-semibold hover:bg-white/10" aria-label="Volver al tamaño normal">
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" onClick={() => setZoom((z) => limitar(z + 0.25))} disabled={zoom >= ZOOM_MAX} className={botonRedondo} aria-label="Agrandar">
            <ZoomIn className="w-5 h-5" />
          </button>
        </div>
        <button ref={botonCerrar} type="button" onClick={alCerrar}
          className="inline-flex items-center gap-2 h-11 pl-3 pr-4 rounded-full bg-white text-[#1A3D3D] font-bold text-[15px] md:text-[14px] hover:bg-[#F4F7F7] transition-colors">
          <X className="w-5 h-5" /> Cerrar
        </button>
      </div>
      {/* Zona que se desplaza para todos lados: se baja por todas las hojas y, con zoom, también de costado */}
      <div ref={zona} className="flex-1 overflow-auto overscroll-contain px-3 pb-6" style={{ touchAction: 'pan-x pan-y' }}>
        <div className="mx-auto" style={{ width: anchoBase * zoom }}>
          {esFoto
            ? <img src={url} alt="Currículum" className="w-full rounded-lg bg-white" />
            : <VisorPdf url={url} textoError={textoError} nitidezExtra={2.5} oscuro />}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function CVAmpliable({ url, esFoto, textoError }) {
  const [abierto, setAbierto] = useState(false);
  const cerrar = useCallback(() => setAbierto(false), []);
  return (
    <div>
      <button type="button" onClick={() => setAbierto(true)}
        className="w-full mb-3 py-3 rounded-2xl text-[15px] md:text-[14px] font-semibold flex items-center justify-center gap-2 bg-[#1A3D3D] text-white hover:bg-[#2D6A6A] transition-colors">
        <Maximize2 className="w-4 h-4" /> Ver en grande
      </button>
      {/* La vista chica también se puede tocar para abrirlo en grande */}
      <div role="button" tabIndex={0} aria-label="Ver el currículum en grande"
        onClick={() => setAbierto(true)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAbierto(true); } }}
        className="cursor-zoom-in rounded-2xl focus:outline-none focus-visible:ring-4 focus-visible:ring-[#2D6A6A]/30">
        {esFoto
          ? <img src={url} alt="Currículum" className="w-full rounded-2xl border border-gray-100 bg-[#F4F7F7]" />
          : <VisorPdf url={url} textoError={textoError} />}
      </div>
      {abierto && <PantallaCompleta url={url} esFoto={esFoto} textoError={textoError} alCerrar={cerrar} />}
    </div>
  );
}
