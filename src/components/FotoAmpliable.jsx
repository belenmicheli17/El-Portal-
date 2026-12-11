import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';

// Foto que se puede tocar para verla en grande (mismo estilo que el visor de la galería de perfiles).
// "pie" es lo que va abajo de la foto ampliada (texto, links). Se cierra con la X, tocando afuera o con Escape.
export default function FotoAmpliable({ src, alt, width, height, className = '', etiqueta, pie }) {
  const [abierta, setAbierta] = useState(false);
  const botonFoto = useRef(null);
  const botonCerrar = useRef(null);

  useEffect(() => {
    if (!abierta) return;
    // Escape cierra; mientras está abierta, la página de atrás no se mueve
    const alTocarTecla = (e) => { if (e.key === 'Escape') setAbierta(false); };
    document.addEventListener('keydown', alTocarTecla);
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    botonCerrar.current?.focus();
    const foto = botonFoto.current;
    return () => {
      document.removeEventListener('keydown', alTocarTecla);
      document.body.style.overflow = overflowAnterior;
      // Al cerrar, el foco vuelve a la foto (para quien usa teclado)
      foto?.focus();
    };
  }, [abierta]);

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

      {/* Visor a pantalla completa (va directo al body para que nada lo recorte) */}
      {abierta && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          className="fixed inset-0 z-[9999] bg-[#1A3D3D]/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setAbierta(false)}
        >
          {/* BOTÓN CERRAR */}
          <button
            ref={botonCerrar}
            type="button"
            aria-label="Cerrar foto"
            onClick={() => setAbierta(false)}
            className="absolute top-5 right-5 w-10 h-10 bg-white/20 rounded-full flex items-center justify-center hover:bg-white/40 transition-all z-10"
          >
            <X className="w-5 h-5 text-white" />
          </button>

          {/* FOTO Y PIE (tocar acá no cierra) */}
          <div className="flex flex-col items-center gap-4 max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
            <img
              src={src}
              alt={alt}
              className="max-h-[75vh] max-w-full rounded-[24px] object-contain shadow-2xl animate-in zoom-in duration-200"
            />
            {pie && <div className="text-white text-[15px] font-medium text-center max-w-lg">{pie}</div>}
          </div>
        </div>,
        document.body
      )}
    </>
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
