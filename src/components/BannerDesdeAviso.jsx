import { useEffect, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { X, Check } from 'lucide-react';
import { desactivarAvisos, avisosSoportados } from '../utils/avisosPush';
import { useAuth } from '../context/AuthContext';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { COMO_VOLVIO } from '../data/pasosOnboarding';
import CirculoCarga from './CirculoCarga';
import { anunciar } from '../utils/anunciar';

// ============================================================
// Banner chiquito arriba cuando alguien entra tocando un aviso (notificación).
// Los avisos a usuarios llevan "?desde=aviso" en el link: si está, ofrecemos apagarlos.
// «Desactivar» borra este dispositivo y marca la cuenta para no mandarle más avisos.
// - Va arriba de todo y EMPUJA el menú y la página hacia abajo (no tapa nada).
// - Se ve solo en la página a la que se llegó desde el aviso: al ir a otra página, se va.
// Va en: src/components/BannerDesdeAviso.jsx
// ============================================================
const ALTO = 36; // alto del banner en píxeles (el mismo que usa el banner propio del menú)

const tieneMarca = (search) => new URLSearchParams(search).get('desde') === 'aviso';

// «Cómo volvió» (aparte del banner): los recordatorios llevan ?volvio=<código>.
// Lo guardamos un ratito en este navegador (por si primero tiene que iniciar sesión)
// y, ya con sesión y el alta sin terminar, lo anotamos en su cuenta para verlo en el panel.
const CLAVE_VOLVIO = 'pv-volvio-por';
const guardarMarcaVolvio = (search) => {
  const codigo = new URLSearchParams(search).get('volvio');
  if (!codigo || !COMO_VOLVIO[codigo]) return;
  try { sessionStorage.setItem(CLAVE_VOLVIO, codigo); } catch { /* sin memoria: no pasa nada */ }
};

export default function BannerDesdeAviso() {
  const location = useLocation();
  const tipoNavegacion = useNavigationType(); // PUSH (fue a otra página), REPLACE (redirección), POP (atrás)
  const { currentUser } = useAuth();
  const [estado, setEstado] = useState('pregunta'); // pregunta | desactivando | listo | error | fin
  // ¿Sigue en la página a la que llegó desde el aviso? (lo miramos en la dirección con la que se abrió el sitio,
  // porque algunas páginas redirigen enseguida y la dirección pierde la marca)
  const [enPaginaDelAviso, setEnPaginaDelAviso] = useState(() => {
    try { return tieneMarca(window.location.search); } catch { return false; }
  });
  const [ultimaLlave, setUltimaLlave] = useState(location.key);
  // Sin sesión, solo tiene sentido si este navegador maneja avisos (null = todavía no sabemos)
  const [soportado, setSoportado] = useState(null);

  // Cambió la página: si llegó con la marca, se muestra; si fue a otra página por su cuenta, se va.
  // (las redirecciones automáticas, tipo REPLACE, no cuentan como «irse»)
  if (location.key !== ultimaLlave) {
    setUltimaLlave(location.key);
    if (tieneMarca(location.search)) {
      setEnPaginaDelAviso(true);
      if (estado === 'fin') setEstado('pregunta');
    } else if (tipoNavegacion !== 'REPLACE') {
      setEnPaginaDelAviso(false);
    }
  }

  useEffect(() => {
    let vivo = true;
    avisosSoportados().then((si) => { if (vivo) setSoportado(si); });
    return () => { vivo = false; };
  }, []);

  // «Cómo volvió»: miramos la marca en la dirección (la de apertura y cada página nueva)
  useEffect(() => {
    try { guardarMarcaVolvio(window.location.search); } catch { /* nada */ }
    guardarMarcaVolvio(location.search);
  }, [location.search]);

  // Con sesión: si tiene el alta sin terminar, anotamos por dónde volvió (lo más nuevo queda)
  const uid = currentUser?.uid;
  const altaSinTerminar = currentUser?.onboardingCompleto === false;
  useEffect(() => {
    if (!uid) return;
    let codigo = null;
    try { codigo = sessionStorage.getItem(CLAVE_VOLVIO); } catch { codigo = null; }
    if (!codigo) return;
    try { sessionStorage.removeItem(CLAVE_VOLVIO); } catch { /* nada */ }
    if (!altaSinTerminar) return; // ya la había terminado: no hace falta anotar nada
    updateDoc(doc(db, 'usuarios', uid), { volvioPor: codigo, volvioFecha: serverTimestamp() })
      .catch((error) => console.error('No se pudo anotar por dónde volvió:', error));
  }, [uid, altaSinTerminar, location.search]);

  const visible = !location.pathname.startsWith('/admin')
    && estado !== 'fin'
    && (estado === 'listo' || enPaginaDelAviso)
    && (Boolean(currentUser) || soportado === true);

  // Mientras se ve, corre el menú (y la página) hacia abajo el alto del banner
  useEffect(() => {
    if (!visible) return undefined;
    const raiz = document.documentElement;
    raiz.style.setProperty('--pv-alto-aviso', `${ALTO}px`);
    const paddingAnterior = document.body.style.paddingTop;
    document.body.style.paddingTop = `${ALTO}px`;
    return () => {
      raiz.style.removeProperty('--pv-alto-aviso');
      document.body.style.paddingTop = paddingAnterior;
    };
  }, [visible]);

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

  // Fijo arriba de todo, finito (36 px); el menú y la página se corren hacia abajo. Se cierra con la X
  return (
    <div className="fixed top-0 left-0 w-full h-9 z-[105] bg-[#F4F7F7] border-b border-[#2D6A6A]/15 text-[15px] md:text-[12px] text-[#1A3D3D] print:hidden" role="region" aria-label="Avisos">
      <div className="relative h-full max-w-5xl mx-auto flex items-center justify-center gap-3 px-10 text-center whitespace-nowrap overflow-hidden">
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
          onClick={() => { setEnPaginaDelAviso(false); if (estado === 'listo') setEstado('fin'); }}
          aria-label="Cerrar"
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#666666] hover:text-[#1A3D3D] hover:bg-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
