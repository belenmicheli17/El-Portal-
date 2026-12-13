import { useEffect, useState } from 'react';
import { Smartphone, X, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { esCelular, estaInstalada, seAgregoRecien, sePuedeInstalarDirecto, instalarDirecto, escucharInstalacion } from '../utils/instalarApp';
import { PasosInstalar } from './BotonInstalarApp';

// ============================================================
// Franja finita arriba del inicio: «Tené la Cartilla veterinaria en tu celu».
// Para visitantes sin cuenta y también con cuenta («Tené el Portal a mano en tu celu»); solo en el celular y solo si el Portal no está agregado.
// - Android: abre el cartel del navegador. Si no hay cartel (o en iPhone): los mismos pasos de siempre.
// - La X la esconde unos días (se guarda en este navegador).
// Al abrir el ícono sin cuenta se entra directo a la Cartilla (ver AbrirApp.jsx).
// Va en: src/components/BannerCartillaCelu.jsx
// ============================================================
const DIAS_SIN_MOSTRAR = 7; // visitantes sin cuenta
const DIAS_SIN_MOSTRAR_CON_CUENTA = 5; // los mismos días que «Ahora no» de TarjetaCelu.jsx
const CLAVE = 'pv-banner-cartilla-celu-cerrado'; // visitantes sin cuenta
// Con cuenta: la misma marca que «Ahora no» de la tarjeta de Mi cuenta (TarjetaCelu.jsx),
// así si la cerró en un lado no le aparece en el otro
const CLAVE_CON_CUENTA = 'pv-celu-ahora-no';

const estaCerrado = (clave) => {
  const dias = clave === CLAVE_CON_CUENTA ? DIAS_SIN_MOSTRAR_CON_CUENTA : DIAS_SIN_MOSTRAR;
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

  useEffect(() => escucharInstalacion(() => setCambio((n) => n + 1)), []);

  if (cerrado || !esCelular() || estaInstalada() || seAgregoRecien()) return null;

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
