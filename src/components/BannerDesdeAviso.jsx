import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { X, Check } from 'lucide-react';
import { desactivarAvisos } from '../utils/avisosPush';
import CirculoCarga from './CirculoCarga';
import { anunciar } from '../utils/anunciar';

// ============================================================
// Banner chiquito arriba cuando alguien entra tocando un aviso (notificación).
// Los avisos a usuarios llevan "?desde=aviso" en el link: si está, ofrecemos apagarlos.
// «Desactivar» borra este dispositivo y marca la cuenta para no mandarle más avisos.
// Va en: src/components/BannerDesdeAviso.jsx
// ============================================================
export default function BannerDesdeAviso() {
  const location = useLocation();
  const [estado, setEstado] = useState('pregunta'); // pregunta | desactivando | listo | error | fin
  const [cerrado, setCerrado] = useState(false);
  // Al tocar el aviso se abre el sitio con "?desde=aviso". Lo miramos al cargar (algunas páginas
  // redirigen enseguida y el link pierde la marca) y también en la dirección actual.
  const [vinoDeAviso] = useState(() => {
    try { return new URLSearchParams(window.location.search).get('desde') === 'aviso'; } catch { return false; }
  });
  const vieneDeAviso = vinoDeAviso || new URLSearchParams(location.search).get('desde') === 'aviso';
  // En el panel admin no se muestra
  const visible = !location.pathname.startsWith('/admin') && estado !== 'fin' && !cerrado && (estado === 'listo' || vieneDeAviso);

  // Después de desactivar, el cartel de «listo» se va solo (y no vuelve a aparecer)
  useEffect(() => {
    if (estado !== 'listo') return undefined;
    const t = setTimeout(() => setEstado('fin'), 6000);
    return () => clearTimeout(t);
  }, [estado]);

  if (!visible) return null;

  const desactivar = async () => {
    setEstado('desactivando');
    const r = await desactivarAvisos();
    setEstado(r.ok ? 'listo' : 'error');
    if (r.ok) anunciar('Listo, no te mandamos más avisos.');
  };

  // Va fijo arriba de todo (por encima del menú), finito, y se cierra con la X
  return (
    <div className="fixed top-0 left-0 w-full z-[120] bg-[#F4F7F7] border-b border-[#2D6A6A]/15 shadow-sm text-[13px] text-[#1A3D3D] print:hidden" role="region" aria-label="Avisos">
      <div className="relative max-w-5xl mx-auto flex items-center justify-center gap-3 px-10 py-2 text-center">
        {estado === 'listo' ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#2D6A6A]">
            <Check className="w-4 h-4" /> Listo, no te mandamos más avisos.
          </span>
        ) : estado === 'error' ? (
          <span className="text-[#B3261E]" role="alert">No se pudo desactivar. Probá de nuevo en un rato.</span>
        ) : (
          <span>
            ¿No querés recibir más avisos?{' '}
            <button aria-busy={estado === 'desactivando'}
              type="button"
              onClick={desactivar}
              disabled={estado === 'desactivando'}
              className="inline-flex items-center gap-1 font-semibold text-[#2D6A6A] hover:text-[#1A3D3D] underline underline-offset-2 disabled:opacity-60"
            >
              {estado === 'desactivando' && <CirculoCarga className="w-3.5 h-3.5" />} Desactivar
            </button>
          </span>
        )}
        <button
          type="button"
          onClick={() => setCerrado(true)}
          aria-label="Cerrar"
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#666666] hover:text-[#1A3D3D] hover:bg-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
