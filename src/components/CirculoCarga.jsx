import { useEffect } from 'react';
import { anunciar } from '../utils/anunciar';
// Círculo de carga del Portal: se dibuja y se borra mientras gira.
// Toma el color del texto donde está (ej. blanco en un botón oscuro).
// Con "marca", va pasando de petróleo a esmeralda (para cargas sueltas en la página).
// Al aparecer le dice "Cargando…" al lector de pantalla; con "silencioso" no.

export default function CirculoCarga({ className = 'w-5 h-5', marca = false, silencioso = false, style }) {
  useEffect(() => {
    if (!silencioso) anunciar('Cargando…');
  }, [silencioso]);

  return (
    <svg className={`pv-circulo shrink-0 ${className}`} style={style} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="19" stroke={marca ? '#1A3D3D' : 'currentColor'} strokeOpacity={marca ? 0.1 : 0.2} strokeWidth="5.4" />
      <g className="pv-circulo-giro">
        <circle
          className={`pv-circulo-trazo ${marca ? 'pv-circulo-marca' : ''}`}
          cx="24" cy="24" r="19" pathLength="1"
          stroke="currentColor" strokeWidth="5.4" strokeLinecap="round"
          transform="rotate(-90 24 24)"
        />
      </g>
    </svg>
  );
}
