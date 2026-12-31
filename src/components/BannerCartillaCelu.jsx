import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, Bell, Sparkles, ArrowRight, Pointer, HardDrive, SquarePlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { esCelular, esIOS, estaInstalada, seAgregoRecien, sePuedeInstalarDirecto, instalarDirecto, escucharInstalacion } from '../utils/instalarApp';
import { hayCargaALaVista } from './PantallaCarga';
import { PasosInstalar } from './BotonInstalarApp';
import { avisosSoportados, activarAvisosDelAlta, activarAvisosVisitante, vaAPreguntarElNavegador } from '../utils/avisosPush';
import { CartelTocaPermitir, ComoActivarDespues } from './TarjetaAvisosAlta';
import CirculoCarga from './CirculoCarga';
import { anunciar } from '../utils/anunciar';

// ============================================================
// 1) BannerCartillaCelu: franja finita arriba del inicio para activar las notificaciones,
//    solo cuando el Portal se abrió desde el ícono. Con cuenta, el aviso queda en su usuario;
//    sin cuenta, solo el token del celu en avisosVisitantes (sin datos personales).
// 2) NovedadAccesoDirecto: tarjeta del inicio (compu, tablet y celu) para tener el acceso directo,
//    con sus carteles. Los estilos están en index.css (clases pv-nov y pv-hoja).
// Va en: src/components/BannerCartillaCelu.jsx
// ============================================================
// «Ahora no»: los mismos días que en TarjetaCelu.jsx
const DIAS_SIN_MOSTRAR = 5;

// Avisos: la misma marca que «Ahora no» de la tarjeta de avisos de Mi cuenta (TarjetaCelu.jsx), 5 días
const CLAVE_AVISOS = 'pv-avisos-celu-ahora-no';
const CLAVE_AVISOS_DESACTIVADOS = 'pv-avisos-desactivados'; // la misma que usa avisosPush.js
const avisosDesactivadosAca = () => {
  try { return localStorage.getItem(CLAVE_AVISOS_DESACTIVADOS) === '1'; } catch { return false; }
};

const estaCerrado = (clave, dias = DIAS_SIN_MOSTRAR) => {
  try {
    const cuando = Number(localStorage.getItem(clave) || 0);
    return cuando > 0 && Date.now() - cuando < dias * 24 * 60 * 60 * 1000;
  } catch { return false; }
};
const marcarCerrado = (clave) => {
  try { localStorage.setItem(clave, String(Date.now())); } catch { /* sin localStorage: solo se esconde ahora */ }
};

export default function BannerCartillaCelu() {
  const { currentUser } = useAuth();
  const [avisoCerradoAhora, setAvisoCerrado] = useState(false);
  const [puedeAvisos, setPuedeAvisos] = useState(false); // navegador compatible y todavía sin responder
  const [estadoAvisos, setEstadoAvisos] = useState('pregunta'); // pregunta | esperando | activando | listo | rechazado | error

  useEffect(() => {
    let vivo = true;
    avisosSoportados().then((si) => {
      if (vivo) setPuedeAvisos(si && Notification.permission === 'default');
    });
    return () => { vivo = false; };
  }, []);

  // Ya abierto desde el ícono: ofrecemos las notificaciones (con o sin cuenta)
  if (esCelular() && estaInstalada()) {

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
      marcarCerrado(CLAVE_AVISOS);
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
        marcarCerrado(CLAVE_AVISOS);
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
            data-metrica="avisos"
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

  // Todavía no está agregado: de invitar se encarga la tarjeta de novedad (más abajo)
  return null;
}

// ============================================================
// NOVEDAD: «Tené el acceso directo en tu celu»
// ============================================================
const CLAVE_NOVEDAD = 'pv-novedad-acceso-cerrada';
const DIAS_NOVEDAD_CERRADA = 1;
const DIRECCION_QR = 'https://www.portalveterinario.ar';
const CURVA = 'cubic-bezier(.22,.8,.3,1)';
const quieto = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const BENEFICIOS = [
  { Icono: Pointer, titulo: 'Entrás con un toque', texto: 'El ícono del Portal queda en tu pantalla, sin buscar la página.' },
  { Icono: HardDrive, titulo: 'No ocupa espacio como una app', texto: 'No hay que bajar nada de la tienda.' },
  { Icono: Bell, titulo: 'Te enterás de lo importante', texto: 'Si querés, te avisamos. Lo podés desactivar cuando quieras.' }
];

// Cartel con transiciones: entra subiendo, cambia de paso de costado y sale fundido.
// "paso" es lo que se quiere mostrar (null = cerrar); "children" dibuja cada paso.
function Cartel({ paso, onCerrar, children }) {
  const [visto, setVisto] = useState(paso); // lo que está en pantalla ahora
  const fondo = useRef(null);
  const hoja = useRef(null);
  const cuerpo = useRef(null);
  const alto = useRef(0);
  const cerrarRef = useRef(onCerrar);
  useEffect(() => { cerrarRef.current = onCerrar; });

  // Cambio de paso (o cierre): primero sale lo de antes
  useEffect(() => {
    if (paso === visto) return undefined;
    const elemento = paso ? cuerpo.current : fondo.current;
    if (!visto || !elemento || quieto()) { const ya = setTimeout(() => setVisto(paso), 0); return () => clearTimeout(ya); }
    alto.current = hoja.current?.offsetHeight || 0;
    const sale = elemento.animate(
      paso ? [{ opacity: 1 }, { opacity: 0, transform: 'translateX(-18px)' }] : [{ opacity: 1 }, { opacity: 0 }],
      { duration: paso ? 170 : 220, easing: 'ease-in', fill: 'forwards' }
    );
    sale.onfinish = () => setVisto(paso);
    return () => { sale.onfinish = null; sale.cancel(); };
  }, [paso, visto]);

  // Entra lo nuevo
  const antes = useRef(null);
  useEffect(() => {
    const previo = antes.current;
    antes.current = visto;
    if (!visto || quieto()) return;
    cuerpo.current?.getAnimations().forEach((a) => a.cancel());
    if (!previo) {
      fondo.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
      hoja.current?.animate([{ transform: 'translateY(28px) scale(.97)' }, { transform: 'none' }], { duration: 380, easing: CURVA });
      return;
    }
    const despues = hoja.current?.offsetHeight || 0;
    hoja.current?.animate([{ height: `${alto.current}px` }, { height: `${despues}px` }], { duration: 320, easing: CURVA });
    cuerpo.current?.animate([{ opacity: 0, transform: 'translateX(22px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: CURVA });
  }, [visto]);

  // Mientras está abierto: la página de atrás no se mueve, Escape cierra y el foco va al cartel
  const abierto = !!visto;
  useEffect(() => {
    if (!abierto) return undefined;
    const focoAntes = document.activeElement;
    const scrollAntes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    hoja.current?.focus();
    const tecla = (e) => { if (e.key === 'Escape') cerrarRef.current(); };
    window.addEventListener('keydown', tecla);
    return () => {
      document.body.style.overflow = scrollAntes;
      window.removeEventListener('keydown', tecla);
      focoAntes?.focus?.();
    };
  }, [abierto]);

  if (!visto) return null;

  return createPortal(
    <div ref={fondo} className="pv-fondo" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div ref={hoja} role="dialog" aria-modal="true" aria-label="Tené el acceso directo en tu celu" tabIndex={-1} className={`pv-hoja pv-hoja-${visto}`}>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="pv-cerrar"><X className="w-4 h-4" /></button>
        <div ref={cuerpo}>{children(visto)}</div>
      </div>
    </div>,
    document.body
  );
}

function Beneficios() {
  return (
    <ul className="pv-mas">
      {BENEFICIOS.map(({ Icono, titulo, texto }) => (
        <li key={titulo}><Icono aria-hidden="true" /><strong>{titulo}</strong>{texto}</li>
      ))}
    </ul>
  );
}

// Código para abrir el Portal en el celu (se arma recién cuando se abre el cartel en la compu)
function CodigoQR() {
  const [imagen, setImagen] = useState('');
  useEffect(() => {
    let vivo = true;
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(DIRECCION_QR, { margin: 2, width: 420 }))
      .then((url) => { if (vivo) setImagen(url); })
      .catch((error) => console.warn('No se pudo armar el código QR:', error));
    return () => { vivo = false; };
  }, []);
  return (
    <div className="pv-qr">
      <h4>Para agregarlo, apuntá la cámara del celu a este código</h4>
      {imagen ? <img src={imagen} alt="Código QR de portalveterinario.ar" /> : <span aria-hidden="true" />}
    </div>
  );
}

export function NovedadAccesoDirecto() {
  const { currentUser } = useAuth();
  const [cerrada, setCerrada] = useState(() => estaCerrado(CLAVE_NOVEDAD, DIAS_NOVEDAD_CERRADA));
  const [entra, setEntra] = useState(false); // la tarjeta rebota recién cuando se ve la página
  const [paso, setPaso] = useState(null); // inicio | pasos | avisos | esperando | rechazado | error | listo
  const [activando, setActivando] = useState(false);
  const [, setCambio] = useState(0); // redibuja cuando Chrome da el permiso o avisa que se agregó

  useEffect(() => escucharInstalacion(() => setCambio((n) => n + 1)), []);

  useEffect(() => {
    let t = null;
    const probar = () => {
      if (hayCargaALaVista()) t = setTimeout(probar, 150);
      else setEntra(true);
    };
    t = setTimeout(probar, 100);
    return () => clearTimeout(t);
  }, []);

  const tocable = esCelular();
  const tablet = tocable && window.innerWidth >= 768;
  // En Android solo aparece si el navegador deja abrir su cartel de «Instalar» (así nunca hay que explicar pasos)
  const sePuede = !tocable || esIOS() || sePuedeInstalarDirecto();
  const mostrarTarjeta = !cerrada && sePuede && !estaInstalada() && !seAgregoRecien();
  const cerrarCartel = () => setPaso(null);
  const cerrarTarjeta = () => { marcarCerrado(CLAVE_NOVEDAD); setCerrada(true); };

  // Una vez agregado: preguntar por los avisos (si el navegador los permite desde acá)
  const irAAvisos = async () => {
    const soportados = await avisosSoportados();
    // En iPhone los avisos solo se pueden pedir abriendo desde el ícono (lo ofrece la franja o Mi cuenta)
    if (!soportados || Notification.permission === 'denied') { setPaso(null); return; }
    setPaso(Notification.permission === 'granted' ? 'listo' : 'avisos');
  };

  const agregar = async () => {
    // iPhone no deja abrir ningún cartel desde la página: ahí van los pasos a mano
    if (esIOS()) { setPaso('pasos'); return; }
    // Android: cartel «Instalar» del navegador. Si la persona lo cancela, cerramos.
    if (await instalarDirecto()) await irAAvisos();
    else setPaso(null);
  };

  const activar = async () => {
    setActivando(true);
    if (vaAPreguntarElNavegador()) setPaso('esperando');
    const r = currentUser ? await activarAvisosDelAlta() : await activarAvisosVisitante();
    setActivando(false);
    if (r.ok) { setPaso('listo'); anunciar('Listo, te vamos a avisar por acá.'); return; }
    if (r.motivo === 'denegado') { marcarCerrado(CLAVE_AVISOS); setPaso('rechazado'); return; }
    setPaso(r.motivo === 'sin-guardar' ? null : 'error');
  };

  const contenido = (cual) => {
    if (cual === 'inicio') {
      return (
        <>
          <h3>Tené el acceso directo en tu celu</h3>
          {tocable ? (
            <>
              <Beneficios />
              <button data-metrica="instalar" type="button" onClick={agregar} className="pv-op"><SquarePlus aria-hidden="true" /> {tablet ? 'Agregar a esta tablet' : 'Agregar'}</button>
            </>
          ) : (
            <div className="pv-dos"><Beneficios /><CodigoQR /></div>
          )}
        </>
      );
    }
    if (cual === 'pasos') {
      return (
        <>
          <h3>Así se hace</h3>
          <div className="text-left"><PasosInstalar grande /></div>
          <button type="button" onClick={irAAvisos} className="pv-op"><Check aria-hidden="true" /> Ya lo agregué</button>
        </>
      );
    }
    if (cual === 'avisos' || cual === 'error') {
      return (
        <>
          <span className="pv-sello"><Bell aria-hidden="true" /></span>
          <h3>¿Querés que te avisemos?</h3>
          <p>{cual === 'error' ? 'No se pudo activar. Probá de nuevo en un rato.' : 'Te avisamos de novedades importantes. Las podés desactivar cuando quieras.'}</p>
          <button data-metrica="avisos" type="button" onClick={activar} disabled={activando} aria-busy={activando} className="pv-op">
            {activando ? <CirculoCarga className="w-5 h-5" /> : <Bell aria-hidden="true" />} Activar notificaciones
          </button>
          <button type="button" onClick={() => { marcarCerrado(CLAVE_AVISOS); cerrarCartel(); }} className="pv-op pv-op-sec">Ahora no</button>
        </>
      );
    }
    if (cual === 'esperando') return <div className="pt-6"><CartelTocaPermitir grande /></div>;
    if (cual === 'rechazado') return <div className="pt-6"><ComoActivarDespues grande onCerrar={cerrarCartel} /></div>;
    return (
      <>
        <span className="pv-sello"><Check aria-hidden="true" /></span>
        <h3>¡Ya está!</h3>
        <p>Tenés el Portal a un toque. Cuando haya algo importante, te avisamos.</p>
        <div className="pv-notif">
          <img src="/iconos/icono-192.png" alt="" />
          <span><small>Portal Veterinario · ahora</small>Así te van a llegar los avisos.</span>
        </div>
        <button type="button" onClick={cerrarCartel} className="pv-op"><ArrowRight aria-hidden="true" /> Entrar al Portal</button>
      </>
    );
  };

  return (
    <>
      {mostrarTarjeta && (
        <div className={`pv-nov ${entra ? 'pv-nov-entra' : ''}`}>
          <button type="button" onClick={cerrarTarjeta} aria-label="Cerrar la novedad" className="pv-nov-x"><X className="w-4 h-4" /></button>
          <i className="pv-destello pv-d1" aria-hidden="true" />
          <i className="pv-destello pv-d2" aria-hidden="true" />
          <i className="pv-destello pv-d3" aria-hidden="true" />
          <div className="pv-nov-caja">
            <button type="button" onClick={() => setPaso('inicio')} className="pv-nov-abre">
              <span className="pv-nov-texto">
                <em><Sparkles aria-hidden="true" />Novedad</em>
                <strong>Tené el acceso directo en tu celu</strong>
                <span className="pv-nov-sub">No ocupa espacio como una app.</span>
                <span className="pv-nov-boton">Ver cómo <ArrowRight aria-hidden="true" /></span>
              </span>
            </button>
            {/* Celu dibujado, de adorno */}
            <span className="pv-tel" aria-hidden="true">
              <span className="pv-pant">
                <b className="pv-isla" />
                <small className="pv-hora">9:41</small>
                <span className="pv-grilla">
                  <i /><i /><i /><i /><i />
                  <span className="pv-mio"><img src="/iconos/icono-192.png" alt="" /><u>Portal Vet</u></span>
                </span>
              </span>
            </span>
          </div>
        </div>
      )}
      <Cartel paso={paso} onCerrar={cerrarCartel}>{contenido}</Cartel>
    </>
  );
}
