import { useEffect, useState } from 'react';
import { Bell, Check } from 'lucide-react';
import { avisosSoportados, activarAvisosDeVerificacion } from '../utils/avisosPush';
import CirculoCarga from './CirculoCarga';
import { anunciar } from '../utils/anunciar';

// Cartel de la pantalla final del onboarding: ofrece avisar por el navegador
// cuando la cuenta quede verificada. "plural" es para las clínicas (les / avisamos).
// "textos" permite reusarlo en otros lugares (ej. la Bolsa): { pregunta, explicacion, listo }
export default function CartelAvisoVerificacion({ plural = false, textos = null, className = 'mt-5' }) {
  const [estado, setEstado] = useState('oculto'); // oculto | pregunta | activando | listo | error | rechazado
  const [bloqueado, setBloqueado] = useState(false); // el navegador ya no deja volver a preguntar

  useEffect(() => {
    let vivo = true;
    avisosSoportados().then((si) => {
      if (!vivo || !si) return;
      // Si ya dio permiso antes, lo registramos sin preguntar
      if (Notification.permission === 'granted') {
        // Si la persona los había desactivado, le volvemos a ofrecer activarlos (no se reactivan solos)
        activarAvisosDeVerificacion({ silencioso: true }).then((r) => vivo && setEstado(r.ok ? 'listo' : r.motivo === 'desactivados' ? 'pregunta' : 'oculto'));
      } else if (Notification.permission === 'default') {
        setEstado('pregunta');
      } else if (Notification.permission === 'denied') {
        setBloqueado(true);
        setEstado('rechazado');
      }
    });
    return () => { vivo = false; };
  }, []);

  const activar = async () => {
    setEstado('activando');
    const r = await activarAvisosDeVerificacion();
    // Si no lo permitió: mostramos el cartel de "no activaste" con la opción de volver a intentar
    if (r.motivo === 'denegado') setBloqueado(typeof Notification !== 'undefined' && Notification.permission === 'denied');
    setEstado(r.ok ? 'listo' : r.motivo === 'denegado' ? 'rechazado' : 'error');
  };

  // Cuando queda activado, se lo decimos al lector de pantalla
  useEffect(() => {
    if (estado === 'listo') anunciar(textos?.listo || (plural ? 'Les vamos a avisar acá también.' : 'Te vamos a avisar acá también.'));
  }, [estado, plural, textos]);

  if (estado === 'oculto') return null;

  if (estado === 'listo') {
    return (
      <p className="flex items-center justify-center gap-2 text-[15px] md:text-[14px] font-semibold text-[#2D6A6A] mt-4">
        <Check className="w-4 h-4" /> {textos?.listo || (plural ? 'Les vamos a avisar acá también.' : 'Te vamos a avisar acá también.')}
      </p>
    );
  }

  return (
    <div className={`${className} rounded-2xl border border-[#2D6A6A]/20 bg-white px-4 py-4 text-left`}>
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-full bg-[#F4F7F7] text-[#2D6A6A] flex items-center justify-center shrink-0">
          <Bell className="w-[18px] h-[18px]" />
        </div>
        <div className="flex-1">
          <p className="text-[15px] font-semibold text-[#1A3D3D] leading-snug">
            {estado === 'rechazado'
              ? 'No activaste los avisos'
              : textos?.pregunta || (plural ? '¿Les avisamos también por el navegador?' : '¿Te avisamos también por el navegador?')}
          </p>
          <p className="text-[15px] md:text-[14px] text-[#666666] leading-relaxed mt-0.5">
            {estado === 'rechazado'
              ? bloqueado
                ? 'El navegador los tiene bloqueados. Tocá el candadito al lado de la dirección, en Notificaciones elegí "Permitir" y después tocá Volver a intentar.'
                : textos ? 'Si cambiás de idea, tocá Volver a intentar.' : 'Igual te avisamos por mail. Si cambiás de idea, tocá Volver a intentar.'
              : textos?.explicacion || (plural ? 'Les llega una notificación apenas verifiquemos la cuenta.' : 'Te llega una notificación apenas verifiquemos tu cuenta.')}
          </p>
          {estado === 'error' && (
            <p className="text-[15px] md:text-[13px] text-[#B3261E] mt-1.5" role="alert">No se pudo activar. Probá de nuevo en un rato.</p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3">
            <button aria-busy={estado === 'activando'}
              type="button"
              data-metrica="avisos"
              onClick={activar}
              disabled={estado === 'activando'}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white text-[15px] md:text-[14px] font-semibold px-4 py-2 transition-colors disabled:opacity-70"
            >
              {estado === 'activando' ? <CirculoCarga className="w-4 h-4" /> : <Bell className="w-4 h-4" />} {estado === 'rechazado' ? 'Volver a intentar' : 'Activar avisos'}
            </button>
            <button type="button" onClick={() => setEstado('oculto')} className="whitespace-nowrap text-[15px] md:text-[14px] font-semibold text-[#666666] hover:text-[#1A3D3D]">
              Ahora no
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
