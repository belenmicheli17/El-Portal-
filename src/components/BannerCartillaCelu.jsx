import { useEffect, useState } from 'react';
import { Smartphone, X, Check, Bell } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { esCelular, estaInstalada, seAgregoRecien, sePuedeInstalarDirecto, instalarDirecto, escucharInstalacion } from '../utils/instalarApp';
import { PasosInstalar } from './BotonInstalarApp';
import { avisosSoportados, activarAvisosDelAlta, activarAvisosVisitante, vaAPreguntarElNavegador } from '../utils/avisosPush';
import { CartelTocaPermitir, ComoActivarDespues } from './TarjetaAvisosAlta';
import CirculoCarga from './CirculoCarga';
import { anunciar } from '../utils/anunciar';

// ============================================================
// Franja finita arriba del inicio: «Tené la Cartilla veterinaria en tu celu».
// Para visitantes sin cuenta y también con cuenta («Tené el Portal a mano en tu celu»); solo en el celular y solo si el Portal no está agregado.
// - Android: abre el cartel del navegador. Si no hay cartel (o en iPhone): los mismos pasos de siempre.
// - La X la esconde unos días (se guarda en este navegador).
// Al abrir el ícono sin cuenta se entra directo a la Cartilla (ver AbrirApp.jsx).
// Una vez agregado el Portal (Android: en el momento; iPhone: al abrirlo desde el ícono), la franja pasa a
// «¿Querés que el Portal te mande notificaciones?» (misma lógica que TarjetaCelu). Con cuenta, el aviso queda
// en su usuario; sin cuenta, solo el token del celu en avisosVisitantes (sin datos personales).
// No aparece si ya están permitidos, bloqueados, desactivados o si el navegador no los soporta.
// Va en: src/components/BannerCartillaCelu.jsx
// ============================================================
const DIAS_SIN_MOSTRAR = 7; // visitantes sin cuenta
const DIAS_SIN_MOSTRAR_CON_CUENTA = 5; // los mismos días que «Ahora no» de TarjetaCelu.jsx
const CLAVE = 'pv-banner-cartilla-celu-cerrado'; // visitantes sin cuenta
// Con cuenta: la misma marca que «Ahora no» de la tarjeta de Mi cuenta (TarjetaCelu.jsx),
// así si la cerró en un lado no le aparece en el otro
const CLAVE_CON_CUENTA = 'pv-celu-ahora-no';

// Avisos: la misma marca que «Ahora no» de la tarjeta de avisos de Mi cuenta (TarjetaCelu.jsx), 5 días
const CLAVE_AVISOS = 'pv-avisos-celu-ahora-no';
const CLAVE_AVISOS_DESACTIVADOS = 'pv-avisos-desactivados'; // la misma que usa avisosPush.js
const avisosDesactivadosAca = () => {
  try { return localStorage.getItem(CLAVE_AVISOS_DESACTIVADOS) === '1'; } catch { return false; }
};

const estaCerrado = (clave) => {
  const dias = clave === CLAVE ? DIAS_SIN_MOSTRAR : DIAS_SIN_MOSTRAR_CON_CUENTA;
  try {
    const cuando = Number(localStorage.getItem(clave) || 0);
    return cuando > 0 && Date.now() - cuando < dias * 24 * 60 * 60 * 1000;
  } catch { return false; }
};

export default function BannerCartillaCelu() {
  const { currentUser } = useAuth();
  const [, setCambio] = useState(0); // redibuja cuando Chrome da el permiso o avisa que se agregó
  const clave = currentUser ? CLAVE_CON_CUENTA : CLAVE;
  const [cerradoAhora, setCerrado] = useState(false);
  const cerrado = cerradoAhora || estaCerrado(clave);
  const [verPasos, setVerPasos] = useState(false);
  // Avisos (solo con cuenta)
  const [avisoCerradoAhora, setAvisoCerrado] = useState(false);
  const [puedeAvisos, setPuedeAvisos] = useState(false); // navegador compatible y todavía sin responder
  const [estadoAvisos, setEstadoAvisos] = useState('pregunta'); // pregunta | esperando | activando | listo | rechazado | error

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

  // ── Ya agregado: ofrecemos las notificaciones (con o sin cuenta) ──
  if (agregado) {

    if (estadoAvisos === 'listo') {
      return (
        <section role="status" className="relative z-10 bg-[#1A3D3D] text-white">
          <p className="flex items-center gap-2.5 px-4 min-h-[56px] text-[15px] font-bold">
            <Check className="w-5 h-5 shrink-0 text-[#4DB6AC]" aria-hidden="true" /> Listo, te vamos a avisar por acá.
          </p>
        </section>
      );
    }
    // Mientras está el cartelito del navegador, o si dijo que no: el mismo mensaje grande que en Mi cuenta
    if (estadoAvisos === 'esperando' || estadoAvisos === 'rechazado') {
      return (
        <section className="relative z-10 bg-white px-4 py-4 border-b border-[#E6ECEC]">
          {estadoAvisos === 'esperando'
            ? <CartelTocaPermitir grande />
            : <ComoActivarDespues grande onCerrar={() => { setAvisoCerrado(true); setEstadoAvisos('pregunta'); }} />}
        </section>
      );
    }
    const avisoCerrado = avisoCerradoAhora || estaCerrado(CLAVE_AVISOS);
    if (!puedeAvisos || avisoCerrado || currentUser?.avisosDesactivados === true || avisosDesactivadosAca()) return null;

    // Texto según quién es (solo lo que de verdad hacen los avisos de functions/index.js):
    // profesionales → ofertas de su especialidad y provincia; estudiantes → ofertas de su provincia; clínicas → postulaciones; el resto → novedades
    const textoAvisos = !currentUser
      ? 'Te avisamos de novedades importantes. Las podés desactivar cuando quieras.'
      : currentUser.rol === 'profesional'
        ? 'Te avisamos cuando haya ofertas de trabajo para tu perfil y tu provincia.'
        : currentUser.rol === 'alumnx'
          // A estudiantes se les avisa por provincia (sin filtrar por especialidad), ver avisarOfertaAEstudiantes
          ? 'Te avisamos cuando haya ofertas de trabajo para tu provincia.'
        : currentUser.rol === 'clinica'
          ? 'Te avisamos cuando alguien se postule a tus búsquedas en la Bolsa de trabajo.'
          : 'Te avisamos de novedades importantes. Las podés desactivar cuando quieras.';

    const cerrarAviso = () => {
      try { localStorage.setItem(CLAVE_AVISOS, String(Date.now())); } catch { /* sin localStorage: solo se esconde ahora */ }
      setAvisoCerrado(true);
    };

    const activar = async () => {
      // Si el navegador va a abrir su cartelito, mostramos el mensaje grande de «tocá Permitir»
      setEstadoAvisos(vaAPreguntarElNavegador() ? 'esperando' : 'activando');
      const r = currentUser ? await activarAvisosDelAlta() : await activarAvisosVisitante();
      if (r.ok) { setEstadoAvisos('listo'); anunciar('Listo, te vamos a avisar por acá.'); return; }
      // Visitante: el permiso quedó pero el token no se guardó → cerramos la franja sin mensaje
      if (r.motivo === 'sin-guardar') { setEstadoAvisos('pregunta'); setAvisoCerrado(true); return; }
      // Si dijo que no, no insistimos: queda en pausa y le contamos cómo activarlos después
      if (r.motivo === 'denegado') {
        try { localStorage.setItem(CLAVE_AVISOS, String(Date.now())); } catch { /* nada */ }
        setEstadoAvisos('rechazado');
        return;
      }
      setEstadoAvisos('error');
    };

    return (
      <section aria-label="¿Querés que el Portal te mande notificaciones?" className="relative z-10 bg-[#1A3D3D] text-white">
        <div className="flex items-center gap-3 px-4 py-2.5">
          <Bell className="w-6 h-6 shrink-0 text-[#4DB6AC] pv-aparece-meneo" aria-hidden="true" />
          <div className="flex-1 min-w-0">
            <p className="text-[15px] font-bold leading-tight">¿Querés que el Portal te mande notificaciones?</p>
            <p className="text-[15px] text-white/80 leading-tight mt-0.5">
              {estadoAvisos === 'error' ? 'No se pudo activar. Probá de nuevo en un rato.' : textoAvisos}
            </p>
          </div>
          <button
            type="button"
            onClick={activar}
            disabled={estadoAvisos === 'activando'}
            aria-busy={estadoAvisos === 'activando'}
            className="shrink-0 min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#4DB6AC] hover:bg-white text-[#1A3D3D] text-[15px] font-bold px-3.5 transition-colors disabled:opacity-70"
          >
            {estadoAvisos === 'activando' && <CirculoCarga className="w-4 h-4" />} Activar notificaciones
          </button>
          <button type="button" onClick={cerrarAviso} aria-label="Cerrar" className="shrink-0 -mr-1 w-11 h-11 flex items-center justify-center rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
      </section>
    );
  }

  // ── Todavía no está agregado: invitar a sumarlo ──
  if (cerrado) return null;

  // Textos: visitantes → la Cartilla; con cuenta → el Portal
  const titulo = currentUser ? 'Tené el Portal a mano en tu celu' : 'Tené la Cartilla veterinaria en tu celu';
  const bajada = currentUser ? 'Entrá con un toque. No ocupa espacio.' : 'Encontrá veterinarios con un toque. No ocupa espacio.';

  const cerrar = () => {
    try { localStorage.setItem(clave, String(Date.now())); } catch { /* sin localStorage: solo se esconde ahora */ }
    setCerrado(true);
  };

  const agregar = async () => {
    // Android con cartel del navegador: lo abrimos; si acepta, la franja se va sola
    if (sePuedeInstalarDirecto()) {
      await instalarDirecto();
      setCambio((n) => n + 1);
      return;
    }
    // iPhone (o sin cartel): pasos a mano
    setVerPasos((v) => !v);
  };

  return (
    <section aria-label={titulo} className="relative z-10 bg-[#1A3D3D] text-white">
      <div className="flex items-center gap-3 px-4 py-2.5">
        <Smartphone className="w-6 h-6 shrink-0 text-[#4DB6AC]" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-bold leading-tight">{titulo}</p>
          <p className="text-[15px] text-white/80 leading-tight mt-0.5">{bajada}</p>
        </div>
        <button
          type="button"
          onClick={agregar}
          aria-expanded={sePuedeInstalarDirecto() ? undefined : verPasos}
          className="shrink-0 min-h-[44px] rounded-xl bg-[#4DB6AC] hover:bg-white text-[#1A3D3D] text-[15px] font-bold px-4 transition-colors"
        >
          Agregar
        </button>
        <button type="button" onClick={cerrar} aria-label="Cerrar" className="shrink-0 -mr-1 w-11 h-11 flex items-center justify-center rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors">
          <X className="w-5 h-5" />
        </button>
      </div>
      {verPasos && (
        <div className="bg-white text-left px-4 pt-1 pb-4 border-b border-[#E6ECEC]">
          <PasosInstalar grande />
          <p className="flex items-start gap-2 text-[16px] text-[#4A5757] leading-relaxed mt-3">
            <Check className="w-5 h-5 mt-0.5 shrink-0 text-[#2D6A6A]" aria-hidden="true" />
            <span><strong className="text-[#1A3D3D]">No ocupa espacio</strong> en tu celular: es solo un ícono para entrar más rápido.</span>
          </p>
        </div>
      )}
    </section>
  );
}
