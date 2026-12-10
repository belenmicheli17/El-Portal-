import { useEffect, useState } from 'react';
import { Smartphone, Share, PlusSquare, MoreVertical, Check } from 'lucide-react';
import { esIOS, esCelular, estaInstalada, sePuedeInstalarDirecto, instalarDirecto, escucharInstalacion } from '../utils/instalarApp';

// ============================================================
// Botón «Instalar acceso directo» (solo se ve desde el celular y si el Portal no está instalado).
// - Android con Chrome: abre el cartel de instalación del navegador.
// - iPhone/iPad (o si el navegador no da el cartel): muestra los pasos para hacerlo a mano.
// Va en: src/components/BotonInstalarApp.jsx
// ============================================================

// Los pasos a mano, con dibujitos de los botones que tiene que tocar
export function PasosInstalar() {
  const ios = esIOS();
  return (
    <ol className="mt-2 space-y-1.5 text-[14px] text-[#666666] leading-relaxed">
      {ios ? (
        <>
          <li className="flex items-start gap-2">
            <span className="font-semibold text-[#1A3D3D]">1.</span>
            <span>Tocá <strong className="text-[#1A3D3D]">Compartir</strong> <Share className="inline w-4 h-4 -mt-1 text-[#2D6A6A]" aria-hidden="true" /> (abajo en Safari, o arriba en el iPad).</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-semibold text-[#1A3D3D]">2.</span>
            <span>Elegí <strong className="text-[#1A3D3D]">Agregar a inicio</strong> <PlusSquare className="inline w-4 h-4 -mt-1 text-[#2D6A6A]" aria-hidden="true" /> y tocá Agregar.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-semibold text-[#1A3D3D]">3.</span>
            <span>Abrí el Portal desde el ícono nuevo.</span>
          </li>
        </>
      ) : (
        <>
          <li className="flex items-start gap-2">
            <span className="font-semibold text-[#1A3D3D]">1.</span>
            <span>Tocá el menú del navegador <MoreVertical className="inline w-4 h-4 -mt-1 text-[#2D6A6A]" aria-hidden="true" /> (arriba a la derecha).</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-semibold text-[#1A3D3D]">2.</span>
            <span>Elegí <strong className="text-[#1A3D3D]">Instalar app</strong> o <strong className="text-[#1A3D3D]">Agregar a la pantalla principal</strong>.</span>
          </li>
        </>
      )}
    </ol>
  );
}

export default function BotonInstalarApp({ className = '' }) {
  const [, setCambio] = useState(0); // para redibujar cuando Chrome da el permiso de instalar
  const [verPasos, setVerPasos] = useState(false);
  const [instalada, setInstalada] = useState(estaInstalada());

  useEffect(() => escucharInstalacion(() => setCambio((n) => n + 1)), []);

  // Solo desde el celular, y si ya está instalada (abierta desde el ícono) no aparece
  if (!esCelular() || instalada) return null;

  const tocar = async () => {
    if (sePuedeInstalarDirecto()) {
      const acepto = await instalarDirecto();
      if (acepto) setInstalada(true);
      return;
    }
    setVerPasos((v) => !v);
  };

  return (
    <div className={className}>
      <button
        type="button"
        onClick={tocar}
        aria-expanded={sePuedeInstalarDirecto() ? undefined : verPasos}
        className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#F4F7F7] hover:bg-[#E8EFEF] text-[#1A3D3D] text-[14px] font-semibold px-4 py-2 transition-colors"
      >
        <Smartphone className="w-4 h-4 text-[#2D6A6A]" /> Instalar acceso directo
      </button>
      {verPasos && (
        <div className="mt-2 rounded-2xl border border-[#2D6A6A]/20 bg-white px-4 py-3 text-left">
          <p className="text-[14px] text-[#666666] leading-relaxed flex items-start gap-2">
            <Check className="w-4 h-4 mt-0.5 shrink-0 text-[#2D6A6A]" aria-hidden="true" />
            <span>Es un acceso directo: <strong className="text-[#1A3D3D]">no ocupa espacio</strong> en el celu y abre el Portal de una.</span>
          </p>
          <PasosInstalar />
        </div>
      )}
    </div>
  );
}
