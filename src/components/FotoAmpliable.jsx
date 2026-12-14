import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

// Foto que se puede tocar para verla en grande (mismo estilo que el visor de la galería de perfiles).
// "pie" es lo que va abajo de la foto ampliada (texto, links). Se cierra con la X, tocando afuera o con Escape.
export default function FotoAmpliable({ src, alt, width, height, className = '', etiqueta, pie }) {
  const [abierta, setAbierta] = useState(false);
  const botonFoto = useRef(null);

  return (
    <>
      <button
        ref={botonFoto}
        type="button"
        onClick={() => setAbierta(true)}
        aria-label={etiqueta || `Ver en grande: ${alt}`}
        className="group relative block w-full cursor-pointer rounded-[28px] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#4DB6AC]/50"
      >
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          loading="lazy"
          className={`${className} transition-transform duration-300 group-hover:scale-[1.015]`}
        />
      </button>

      {abierta && <VisorAmpliado src={src} alt={alt} pie={pie} onCerrar={() => setAbierta(false)} volverA={botonFoto} />}
    </>
  );
}

// Visor a pantalla completa con fondo oscuro, para una foto o un video (con controles).
// Se cierra con la X, tocando afuera o con Escape. Lo usan FotoAmpliable y Redes (panel admin).
// volverA: el botón que lo abrió (al cerrar, el foco vuelve ahí, para quien usa teclado)
// Opcional (Redes): onAnterior / onSiguiente muestran flechas a los costados, y también se pasa con ← → o
// deslizando con el dedo. posicion ("3 de 12") y detalle (día, hora y red) van arriba.
export function VisorAmpliado({ src, alt = '', esVideo = false, pie, onCerrar, volverA, onAnterior, onSiguiente, posicion = '', detalle = '' }) {
  const botonCerrar = useRef(null);
  // Guardamos las funciones en "cajitas" para que el efecto corra una sola vez al abrir
  const cerrar = useRef(onCerrar);
  const anterior = useRef(onAnterior);
  const siguiente = useRef(onSiguiente);
  useEffect(() => { cerrar.current = onCerrar; anterior.current = onAnterior; siguiente.current = onSiguiente; }, [onCerrar, onAnterior, onSiguiente]);
  // Dónde empezó a tocar el dedo (para saber si deslizó a un costado)
  const inicioToque = useRef(null);
  const alEmpezarToque = (e) => { const t = e.touches[0]; inicioToque.current = { x: t.clientX, y: t.clientY }; };
  const alTerminarToque = (e) => {
    const inicio = inicioToque.current;
    inicioToque.current = null;
    if (!inicio) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - inicio.x;
    const dy = t.clientY - inicio.y;
    // Tiene que ser un deslizamiento claro y más de costado que de arriba a abajo
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) siguiente.current?.(); else anterior.current?.();
  };
  const hayFlechas = Boolean(onAnterior || onSiguiente);

  useEffect(() => {
    // Escape cierra y las flechas del teclado pasan de pieza; mientras está abierto, la página de atrás no se mueve
    const alTocarTecla = (e) => {
      if (e.key === 'Escape') cerrar.current?.();
      else if (e.key === 'ArrowLeft' && anterior.current) { e.preventDefault(); anterior.current(); }
      else if (e.key === 'ArrowRight' && siguiente.current) { e.preventDefault(); siguiente.current(); }
    };
    document.addEventListener('keydown', alTocarTecla);
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    botonCerrar.current?.focus();
    const origen = volverA?.current;
    return () => {
      document.removeEventListener('keydown', alTocarTecla);
      document.body.style.overflow = overflowAnterior;
      origen?.focus();
    };
  }, [volverA]);

  // Va directo al body para que nada lo recorte
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt || 'Vista ampliada'}
      className="fixed inset-0 z-[9999] bg-[#1A3D3D]/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onCerrar}
      onTouchStart={hayFlechas ? alEmpezarToque : undefined}
      onTouchEnd={hayFlechas ? alTerminarToque : undefined}
    >
      {/* ARRIBA: «3 de 12» y día, hora y red de la pieza (solo cuando se puede pasar de una a otra) */}
      {(posicion || detalle) && (
        <div className="absolute top-5 left-5 right-20 text-white" onClick={(e) => e.stopPropagation()} aria-live="polite">
          {posicion && <p className="text-[15px] font-bold">{posicion}</p>}
          {detalle && <p className="text-[15px] md:text-[14px] text-white/80 first-letter:uppercase">{detalle}</p>}
        </div>
      )}

      {/* FLECHAS GRANDES A LOS COSTADOS (52px), por encima de la foto */}
      {onAnterior && (
        <button type="button" aria-label="Anterior" onClick={(e) => { e.stopPropagation(); onAnterior(); }}
          className="absolute left-2 md:left-5 top-1/2 -translate-y-1/2 w-[52px] h-[52px] rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center z-10 transition-colors">
          <ChevronLeft className="w-8 h-8 text-white" />
        </button>
      )}
      {onSiguiente && (
        <button type="button" aria-label="Siguiente" onClick={(e) => { e.stopPropagation(); onSiguiente(); }}
          className="absolute right-2 md:right-5 top-1/2 -translate-y-1/2 w-[52px] h-[52px] rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center z-10 transition-colors">
          <ChevronRight className="w-8 h-8 text-white" />
        </button>
      )}

      {/* BOTÓN CERRAR */}
      <button
        ref={botonCerrar}
        type="button"
        aria-label="Cerrar"
        onClick={onCerrar}
        className="absolute top-5 right-5 w-10 h-10 bg-white/20 rounded-full flex items-center justify-center hover:bg-white/40 transition-all z-10"
      >
        <X className="w-5 h-5 text-white" />
      </button>

      {/* FOTO O VIDEO Y PIE: solo la foto, el video y el pie no cierran; tocar el espacio vacío alrededor sí cierra */}
      <div className="flex flex-col items-center gap-4 max-w-4xl w-full">
        {esVideo ? (
          // key: al pasar a otra pieza el video anterior se desarma (y deja de sonar)
          <video
            key={src}
            src={src}
            controls
            autoPlay
            playsInline
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80vh] max-w-full rounded-[24px] shadow-2xl bg-black animate-in zoom-in duration-200"
          />
        ) : (
          <img
            key={src}
            src={src}
            alt={alt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[75vh] max-w-full rounded-[24px] object-contain shadow-2xl animate-in zoom-in duration-200"
          />
        )}
        {pie && <div className="text-white text-[15px] font-medium text-center max-w-lg" onClick={(e) => e.stopPropagation()}>{pie}</div>}
      </div>
    </div>,
    document.body
  );
}

// Pie de la foto de Belén y su mamá, con link al perfil de Mercedes
export function PieFotoMama() {
  return (
    <>
      Mercedes Arenas · Médica veterinaria ·{' '}
      <Link to="/profesional/mercedes-arenas" className="font-bold underline underline-offset-4 hover:text-[#4DB6AC]">Ver su perfil</Link>
    </>
  );
}
