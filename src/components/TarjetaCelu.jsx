import { useEffect, useState } from 'react';
import { Smartphone, Bell, Check, X } from 'lucide-react';
import { esCelular, estaInstalada, seAgregoRecien, sePuedeInstalarDirecto, instalarDirecto, escucharInstalacion } from '../utils/instalarApp';
import { avisosSoportados, activarAvisosDelAlta, vaAPreguntarElNavegador } from '../utils/avisosPush';
import { PasosInstalar } from './BotonInstalarApp';
import { CartelTocaPermitir, ComoActivarDespues } from './TarjetaAvisosAlta';
import CirculoCarga from './CirculoCarga';
import { anunciar } from '../utils/anunciar';

// ============================================================
// Tarjeta grande del Ecosistema (solo celular), pensada para gente que no sabe qué es una "app":
// 1) Si el Portal no está en la pantalla del celu: «Tené el Portal a mano en tu celu» + «Agregar a mi celular».
//    - Android: abre el cartel del navegador. Si no hay cartel (o en iPhone): pasos grandes y simples.
// 2) Ya agregado (Android avisa al terminar; o se abrió desde el ícono): «Activá los avisos».
//    Recién al tocar «Activar avisos» se pide el permiso del navegador.
// «Ahora no» la esconde por unos días (se guarda en este navegador).
// Va en: src/components/TarjetaCelu.jsx
// ============================================================
const DIAS_SIN_MOSTRAR = 5;
const CLAVE_CELU = 'pv-celu-ahora-no';
const CLAVE_AVISOS = 'pv-avisos-celu-ahora-no';
const CLAVE_AVISOS_DESACTIVADOS = 'pv-avisos-desactivados'; // la misma que usa avisosPush.js

// ¿Dijo «Ahora no» hace menos de unos días?
const estaPausada = (clave) => {
  try {
    const cuando = Number(localStorage.getItem(clave) || 0);
    return cuando > 0 && Date.now() - cuando < DIAS_SIN_MOSTRAR * 24 * 60 * 60 * 1000;
  } catch { return false; }
};
const pausar = (clave) => {
  try { localStorage.setItem(clave, String(Date.now())); } catch { /* sin localStorage: solo se esconde ahora */ }
};
const avisosDesactivadosAca = () => {
  try { return localStorage.getItem(CLAVE_AVISOS_DESACTIVADOS) === '1'; } catch { return false; }
};

// Botones con el estilo del sitio, grandes y de alto contraste
const claseBotonGrande = 'pv-anima w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white text-[18px] font-bold px-6 py-4 shadow-md transition-colors disabled:opacity-70';
const claseAhoraNo = 'w-full sm:w-auto rounded-2xl px-5 py-3 text-[16px] font-semibold text-[#4A5757] hover:text-[#1A3D3D] hover:bg-[#F4F7F7] transition-colors';

export default function TarjetaCelu({ avisosDesactivadosEnCuenta = false }) {
  const [, setCambio] = useState(0); // para redibujar cuando Chrome da el permiso o avisa que se agregó
  const [verPasos, setVerPasos] = useState(false);
  const [pausaCelu, setPausaCelu] = useState(() => estaPausada(CLAVE_CELU));
  const [pausaAvisos, setPausaAvisos] = useState(() => estaPausada(CLAVE_AVISOS));
  // ¿Se le puede ofrecer activar avisos? (navegador compatible y todavía sin responder)
  const [puedeAvisos, setPuedeAvisos] = useState(false);
  const [estadoAvisos, setEstadoAvisos] = useState('pregunta'); // pregunta | esperando (cartel del navegador) | activando | listo | rechazado | error

  useEffect(() => escucharInstalacion(() => setCambio((n) => n + 1)), []);

  useEffect(() => {
    let vivo = true;
    avisosSoportados().then((si) => {
      if (vivo) setPuedeAvisos(si && Notification.permission === 'default');
    });
    return () => { vivo = false; };
  }, []);

  if (!esCelular()) return null;

  const agregado = estaInstalada() || seAgregoRecien();

  // ── Paso 2: ya está en el celu → ofrecemos los avisos ──
  if (agregado) {
    if (estadoAvisos === 'listo') {
      return (
        <div className="mb-8 rounded-[24px] border-2 border-[#2D6A6A]/30 bg-white px-5 py-5 shadow-[0_8px_32px_rgba(0,0,0,0.04)]" role="status">
          <p className="flex items-center gap-2.5 text-[18px] font-bold text-[#2D6A6A]">
            <Check className="w-6 h-6" /> Listo, te vamos a avisar por acá.
          </p>
        </div>
      );
    }
    // Mientras está el cartelito del navegador, o si dijo que no: mensaje grande y claro
    if (estadoAvisos === 'esperando' || estadoAvisos === 'rechazado') {
      return (
        <div className="mb-8 rounded-[24px] border-2 border-[#2D6A6A]/30 bg-white px-5 py-6 md:px-8 shadow-[0_8px_32px_rgba(0,0,0,0.04)]">
          {estadoAvisos === 'esperando'
            ? <CartelTocaPermitir grande />
            : <ComoActivarDespues grande onCerrar={() => { setPausaAvisos(true); setEstadoAvisos('pregunta'); }} />}
        </div>
      );
    }
    if (!puedeAvisos || pausaAvisos || avisosDesactivadosEnCuenta || avisosDesactivadosAca()) return null;

    const activar = async () => {
      // Si el navegador va a abrir su cartelito, mostramos el mensaje grande de «tocá Permitir»
      setEstadoAvisos(vaAPreguntarElNavegador() ? 'esperando' : 'activando');
      const r = await activarAvisosDelAlta();
      if (r.ok) { setEstadoAvisos('listo'); anunciar('Listo, te vamos a avisar por acá.'); return; }
      // Si dijo que no en el cartel del navegador, no insistimos: queda en pausa y le contamos cómo activarlos después
      if (r.motivo === 'denegado') { pausar(CLAVE_AVISOS); setEstadoAvisos('rechazado'); return; }
      setEstadoAvisos('error');
    };

    return (
      <section aria-labelledby="titulo-avisos-celu" className="mb-8 rounded-[24px] border-2 border-[#2D6A6A]/30 bg-white px-5 py-6 md:px-8 shadow-[0_8px_32px_rgba(0,0,0,0.04)]">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E8EFEF] text-[#2D6A6A] flex items-center justify-center shrink-0">
            {/* Se menea una vez al aparecer (clases en index.css) */}
            <Bell className="w-6 h-6 pv-aparece-meneo" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 id="titulo-avisos-celu" className="font-['Montserrat'] font-black text-[#1A3D3D] text-[22px] leading-tight">Activá los avisos</h2>
            <p className="text-[17px] text-[#4A5757] leading-relaxed mt-2">Te avisamos si te falta algo y las novedades importantes. Nada más.</p>
          </div>
        </div>
        {estadoAvisos === 'error' && (
          <p className="text-[15px] text-[#B3261E] mt-3" role="alert">No se pudo activar. Probá de nuevo en un rato.</p>
        )}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 mt-5">
          <button data-metrica="avisos" type="button" onClick={activar} disabled={estadoAvisos === 'activando'} aria-busy={estadoAvisos === 'activando'} className={claseBotonGrande}>
            {estadoAvisos === 'activando' ? <CirculoCarga className="w-5 h-5" /> : <Bell className="w-5 h-5 pv-icono-meneo" />} Activar avisos
          </button>
          <button type="button" onClick={() => { pausar(CLAVE_AVISOS); setPausaAvisos(true); }} className={claseAhoraNo}>
            Ahora no
          </button>
        </div>
      </section>
    );
  }

  // ── Paso 1: todavía no está en el celu ──
  if (pausaCelu) return null;

  const tocar = async () => {
    // Android con cartel del navegador: lo abrimos. Si acepta, el componente pasa solo a «Activá los avisos».
    if (sePuedeInstalarDirecto()) {
      await instalarDirecto();
      setCambio((n) => n + 1);
      return;
    }
    // iPhone (o sin cartel): pasos a mano
    setVerPasos(true);
  };

  const ahoraNo = () => { pausar(CLAVE_CELU); setPausaCelu(true); };

  return (
    <section aria-labelledby="titulo-celu" className="mb-8 rounded-[24px] border-2 border-[#2D6A6A]/30 bg-white px-5 py-6 md:px-8 shadow-[0_8px_32px_rgba(0,0,0,0.04)]">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-2xl bg-[#E8EFEF] text-[#2D6A6A] flex items-center justify-center shrink-0">
          <Smartphone className="w-6 h-6 pv-aparece-salto" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 id="titulo-celu" className="font-['Montserrat'] font-black text-[#1A3D3D] text-[22px] leading-tight">Tené el Portal a mano en tu celu</h2>
          <p className="text-[17px] text-[#4A5757] leading-relaxed mt-2">Sumá un ícono del Portal a la pantalla de tu celular para entrar con un toque. No ocupa espacio y no hace falta descargar nada.</p>
        </div>
      </div>

      {verPasos ? (
        <div className="mt-5 rounded-2xl bg-[#F4F7F7] px-4 py-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[18px] font-bold text-[#1A3D3D]">Así se hace:</p>
            <button type="button" onClick={() => setVerPasos(false)} aria-label="Cerrar los pasos" className="w-9 h-9 rounded-full flex items-center justify-center text-[#4A5757] hover:bg-white transition-colors shrink-0">
              <X className="w-5 h-5" />
            </button>
          </div>
          <PasosInstalar grande />
          <p className="flex items-start gap-2 text-[16px] text-[#4A5757] leading-relaxed mt-4">
            <Check className="w-5 h-5 mt-0.5 shrink-0 text-[#2D6A6A]" aria-hidden="true" />
            <span><strong className="text-[#1A3D3D]">No ocupa espacio</strong> en tu celular: es solo un ícono para entrar más rápido.</span>
          </p>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 mt-5">
          <button data-metrica="instalar" type="button" onClick={tocar} className={claseBotonGrande}>
            <Smartphone className="w-5 h-5 pv-icono-salto" /> Agregar a mi celular
          </button>
          <button type="button" onClick={ahoraNo} className={claseAhoraNo}>
            Ahora no
          </button>
        </div>
      )}
      {verPasos && (
        <button type="button" onClick={ahoraNo} className={`${claseAhoraNo} mt-2`}>
          Ahora no
        </button>
      )}
    </section>
  );
}
