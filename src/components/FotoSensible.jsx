import React, { useState } from 'react';
import { Eye } from 'lucide-react';
import { BLUR_SENSIBLE, CLASE_VELO } from '../utils/fotoSensible';

// Cómo se tapan las fotos marcadas como sensibles en los perfiles públicos:
// se insinúa la imagen (desenfoque y velo suaves), pero no se ve nítida.

// Ojito y textos del cartel. "grande" para las fotos que ocupan la ventana.
export function CartelSensible({ grande = false }) {
  return (
    <>
      <Eye className={`${grande ? 'w-7 h-7' : 'w-6 h-6'} drop-shadow-md`} />
      <span className={`text-[16px] font-bold ${grande ? 'md:text-[15px]' : 'md:text-[13px]'}`}>Contenido sensible</span>
      <span className={`text-[16px] font-medium ${grande ? 'md:text-[13px]' : 'md:text-[12px]'}`}>Tocá para ver la imagen</span>
    </>
  );
}

// Velo para las miniaturas: solo el ojito (el texto no entra). Al tocar, se abre la foto grande.
export function VeloSensible() {
  return (
    <div className="absolute inset-0 bg-[#1A3D3D]/40 flex items-center justify-center text-white pointer-events-none">
      <Eye className="w-5 h-5 drop-shadow-md" aria-label="Contenido sensible" />
    </div>
  );
}

// Foto en pantalla completa: si es sensible, arranca tapada.
// Ponerle "key" distinta por foto, así cada una vuelve a arrancar tapada.
export function FotoGrandeSensible({ src, alt, sensible, yaRevelada = false, className = '' }) {
  const [revelada, setRevelada] = useState(yaRevelada);
  const oculta = sensible && !revelada;

  // Las fotos comunes se ven como siempre
  if (!sensible) return <img src={src} alt={alt} className={className} />;

  return (
    <div className="relative overflow-hidden rounded-[24px] max-w-full mx-auto w-fit">
      <img src={src} alt={alt} className={`${className} ${oculta ? BLUR_SENSIBLE : ''}`} />
      {oculta && (
        <button type="button" onClick={() => setRevelada(true)} className={CLASE_VELO}>
          <CartelSensible grande />
        </button>
      )}
    </div>
  );
}
