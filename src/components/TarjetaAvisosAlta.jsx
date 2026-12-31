import { useEffect, useState } from 'react';
import { Bell, BellOff, Check, Pointer, Smartphone } from 'lucide-react';
import { avisosSoportados, activarAvisosDelAlta, vaAPreguntarElNavegador } from '../utils/avisosPush';
import { esIOS, estaInstalada } from '../utils/instalarApp';
import BotonInstalarApp, { PasosInstalar } from './BotonInstalarApp';
import CirculoCarga from './CirculoCarga';
import { anunciar } from '../utils/anunciar';

// ============================================================
// Tarjeta suave al arrancar el alta: ofrece activar los avisos (notificaciones).
// No pide el permiso del navegador de entrada: solo cuando la persona toca «Activar avisos».
// - iPhone/iPad: los avisos solo funcionan con el Portal instalado en la pantalla de inicio,
//   así que primero invita a instalar el acceso directo; abierta desde el ícono, ofrece los avisos.
// - Android: después de activar los avisos ofrece instalar el acceso directo.
// Si dice «Ahora no», no vuelve a aparecer en esa visita.
// Se ofrece UNA sola vez por visita: si ya se mostró (en cualquier paso), no vuelve a aparecer
// al cambiar de paso. Cada cuestionario la pone solo en el primer paso
// (o, en iPhone abierto desde el ícono, en el paso en que esté).
// "plural" es para las clínicas (les / avisamos).
// Va en: src/components/TarjetaAvisosAlta.jsx
// ============================================================
const CLAVE_AHORA_NO = 'pv-avisos-alta-ahora-no';

// Mensaje grande mientras está abierto el cartelito del navegador (pasa desapercibido, sobre todo en Chrome)
// "grande" es para la tarjeta del Ecosistema (letra más grande)
export function CartelTocaPermitir({ grande = false }) {
  return (
    <div role="status" aria-live="polite" className="flex items-start gap-3">
      <div className={`${grande ? 'w-12 h-12' : 'w-10 h-10'} rounded-2xl bg-[#2D6A6A] text-white flex items-center justify-center shrink-0 animate-pulse`}>
        <Pointer className={grande ? 'w-6 h-6' : 'w-5 h-5'} />
      </div>
      <div className="flex-1 min-w-0">
        <p className={`font-['Montserrat'] font-black text-[#1A3D3D] leading-tight ${grande ? 'text-[22px]' : 'text-[19px]'}`}>
          Ahora tocá «Permitir» en el cartelito que apareció
        </p>
        <p className={`text-[#4A5757] leading-relaxed mt-1.5 ${grande ? 'text-[17px]' : 'text-[15px]'}`}>
          Es un aviso chiquito del navegador, arriba o abajo de la pantalla.
        </p>
      </div>
    </div>
  );
}

// Si dijo que no en el cartelito: cómo activarlos más adelante, en pocas palabras
export function ComoActivarDespues({ grande = false, onCerrar }) {
  const instrucciones = esIOS()
    ? 'Entrá a Ajustes del iPhone → Notificaciones → Portal Veterinario y activalas.'
    : 'Tocá el candado o los tres puntitos al lado de la dirección del sitio → Notificaciones → Permitir.';
  return (
    <div role="status" className="flex items-start gap-3">
      <div className={`${grande ? 'w-12 h-12' : 'w-10 h-10'} rounded-2xl bg-[#F4F7F7] text-[#4A5757] flex items-center justify-center shrink-0`}>
        <BellOff className={grande ? 'w-6 h-6' : 'w-5 h-5'} />
      </div>
      <div className="flex-1 min-w-0">
        <p className={`font-bold text-[#1A3D3D] leading-snug ${grande ? 'text-[19px]' : 'text-[16px]'}`}>No hay problema, quedan apagados.</p>
        <p className={`text-[#4A5757] leading-relaxed mt-1 ${grande ? 'text-[17px]' : 'text-[15px]'}`}>
          Si más adelante los querés: {instrucciones}
        </p>
        {onCerrar && (
          <button type="button" onClick={onCerrar} className={`mt-2 font-semibold text-[#2D6A6A] hover:text-[#1A3D3D] underline underline-offset-4 ${grande ? 'text-[17px]' : 'text-[15px]'}`}>
            Entendido
          </button>
        )}
      </div>
    </div>
  );
}
// Marca de "ya se ofreció en esta visita" (se borra sola al cerrar la pestaña o la app)
const CLAVE_YA_OFRECIDA = 'pv-avisos-alta-ofrecida';

const leerMarca = (clave) => {
  try { return !!sessionStorage.getItem(clave); } catch { return false; }
};

export default function TarjetaAvisosAlta({ plural = false, className = 'mb-6' }) {
  // oculto | instalar (iPhone sin instalar) | pregunta | esperando (cartel del navegador abierto) | activando | listo | rechazado | error
  // ¿Ya se ofreció antes en esta visita? Se mira una sola vez, al aparecer
  const [yaOfrecida] = useState(() => leerMarca(CLAVE_YA_OFRECIDA));
  const [estado, setEstado] = useState(() => {
    if (leerMarca(CLAVE_AHORA_NO) || leerMarca(CLAVE_YA_OFRECIDA)) return 'oculto';
    // iPhone/iPad desde el navegador: primero hay que instalar
    return esIOS() && !estaInstalada() ? 'instalar' : 'oculto';
  });

  // Apenas se ve la tarjeta, dejamos anotado que ya se ofreció en esta visita
  useEffect(() => {
    if (estado !== 'instalar' && estado !== 'pregunta') return;
    try { sessionStorage.setItem(CLAVE_YA_OFRECIDA, '1'); } catch { /* nada */ }
  }, [estado]);

  useEffect(() => {
    if (estado !== 'oculto') return undefined;
    if (leerMarca(CLAVE_AHORA_NO)) return undefined;
    let vivo = true;
    avisosSoportados().then((si) => {
      if (!vivo || !si) return;
      // Si ya dio permiso antes, renovamos el dispositivo sin preguntar (y sin mostrar nada)
      if (Notification.permission === 'granted') {
        activarAvisosDelAlta({ silencioso: true });
        return;
      }
      // Si el navegador ya los tiene bloqueados, o ya se ofreció en esta visita, no insistimos
      if (Notification.permission === 'default' && !yaOfrecida) setEstado('pregunta');
    });
    return () => { vivo = false; };
    // Solo al aparecer la tarjeta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ahoraNo = () => {
    try { sessionStorage.setItem(CLAVE_AHORA_NO, '1'); } catch { /* nada */ }
    setEstado('oculto');
  };

  const activar = async () => {
    // Si el navegador va a abrir su cartelito, mostramos el mensaje grande de «tocá Permitir»
    setEstado(vaAPreguntarElNavegador() ? 'esperando' : 'activando');
    const r = await activarAvisosDelAlta();
    if (r.ok) {
      setEstado('listo');
      anunciar(plural ? 'Listo, les vamos a avisar por acá.' : 'Listo, te vamos a avisar por acá.');
      return;
    }
    // Si dijo que no en el cartel del navegador, no insistimos: le contamos cómo activarlos después
    if (r.motivo === 'denegado') {
      try { sessionStorage.setItem(CLAVE_AHORA_NO, '1'); } catch { /* nada */ }
      setEstado('rechazado');
      return;
    }
    setEstado('error');
  };

  if (estado === 'oculto') return null;

  if (estado === 'esperando' || estado === 'rechazado') {
    return (
      <div className={`${className} rounded-2xl border-2 border-[#2D6A6A]/30 bg-white px-4 py-4 text-left`}>
        {estado === 'esperando' ? <CartelTocaPermitir /> : <ComoActivarDespues onCerrar={() => setEstado('oculto')} />}
      </div>
    );
  }

  if (estado === 'listo') {
    return (
      <div className={className}>
        <p className="flex items-center gap-2 text-[15px] md:text-[14px] font-semibold text-[#2D6A6A]">
          <Check className="w-4 h-4" /> {plural ? 'Listo, les vamos a avisar por acá.' : 'Listo, te vamos a avisar por acá.'}
        </p>
        {/* Android: aprovechamos para ofrecer el acceso directo (solo aparece en el celu y si no está instalada) */}
        <BotonInstalarApp className="mt-3" />
      </div>
    );
  }

  const esInstalar = estado === 'instalar';

  return (
    <div className={`${className} rounded-2xl border border-[#2D6A6A]/20 bg-white px-4 py-4 text-left`}>
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-full bg-[#F4F7F7] text-[#2D6A6A] flex items-center justify-center shrink-0">
          {esInstalar ? <Smartphone className="w-[18px] h-[18px]" /> : <Bell className="w-[18px] h-[18px]" />}
        </div>
        <div className="flex-1">
          <p className="text-[15px] font-semibold text-[#1A3D3D] leading-snug">
            {esInstalar
              ? 'Sumá el Portal a la pantalla de inicio'
              : plural ? '¿Les avisamos por acá?' : '¿Te avisamos por acá?'}
          </p>
          <p className="text-[15px] md:text-[14px] text-[#666666] leading-relaxed mt-0.5">
            {esInstalar
              ? <>Así {plural ? 'les' : 'te'} podemos avisar si falta algo para terminar el perfil y contar{plural ? 'les' : 'te'} las novedades importantes. Es un acceso directo: <strong className="text-[#1A3D3D]">no ocupa espacio</strong> en el celu.</>
              : plural
                ? 'Activen los avisos y les contamos si falta algo para terminar el perfil, y las novedades importantes del Portal. Nada más.'
                : 'Activá los avisos y te contamos si te falta algo para terminar tu perfil, y las novedades importantes del Portal. Nada más.'}
          </p>

          {esInstalar && (
            <>
              <PasosInstalar />
              <p className="text-[15px] md:text-[13px] text-[#666666] leading-relaxed mt-2">
                Desde el ícono {plural ? 'les' : 'te'} vamos a ofrecer activar los avisos.
              </p>
            </>
          )}

          {estado === 'error' && (
            <p className="text-[15px] md:text-[13px] text-[#B3261E] mt-1.5" role="alert">No se pudo activar. Probá de nuevo en un rato.</p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3">
            {!esInstalar && (
              <button aria-busy={estado === 'activando'}
                type="button"
                data-metrica="avisos"
                onClick={activar}
                disabled={estado === 'activando'}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white text-[15px] md:text-[14px] font-semibold px-4 py-2 transition-colors disabled:opacity-70"
              >
                {estado === 'activando' ? <CirculoCarga className="w-4 h-4" /> : <Bell className="w-4 h-4" />} Activar avisos
              </button>
            )}
            <button type="button" onClick={ahoraNo} className="whitespace-nowrap text-[15px] md:text-[14px] font-semibold text-[#666666] hover:text-[#1A3D3D]">
              Ahora no
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
