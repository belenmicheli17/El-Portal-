import { useEffect, useState } from 'react';
import { Smartphone, Share, PlusSquare, MoreVertical, Check } from 'lucide-react';
import { esIOS, esCelular, estaInstalada, sePuedeInstalarDirecto, instalarDirecto, escucharInstalacion } from '../utils/instalarApp';

// ============================================================
// Botón «Agregar a mi celular» (suma el ícono del Portal; solo se ve desde el celular y si el Portal no está instalado).
// - Android con Chrome: abre el cartel de instalación del navegador.
// - iPhone/iPad (o si el navegador no da el cartel): muestra los pasos para hacerlo a mano.
// Va en: src/components/BotonInstalarApp.jsx
// ============================================================

// Los pasos a mano, con dibujitos de los botones que tiene que tocar.
// "grande": letra y dibujitos más grandes (para la tarjeta del Ecosistema)
export function PasosInstalar({ grande = false }) {
  const ios = esIOS();
  const claseLista = grande
    ? 'mt-3 space-y-3 text-[17px] text-[#1A3D3D] leading-relaxed'
    : 'mt-2 space-y-1.5 text-[15px] md:text-[14px] text-[#666666] leading-relaxed';
  const claseNumero = grande
    ? 'w-8 h-8 rounded-full bg-[#2D6A6A] text-white font-bold flex items-center justify-center shrink-0'
    : 'font-semibold text-[#1A3D3D]';
  const claseDibujo = grande ? 'inline w-6 h-6 -mt-1 mx-0.5 text-[#2D6A6A]' : 'inline w-4 h-4 -mt-1 text-[#2D6A6A]';
  return (
    <ol className={claseLista}>
      {ios ? (
        <>
          <li className="flex items-start gap-2.5">
            <span className={claseNumero}>1{grande ? '' : '.'}</span>
            <span>Tocá <strong className="text-[#1A3D3D]">Compartir</strong> <Share className={claseDibujo} aria-hidden="true" /> (abajo en Safari, o arriba en el iPad).</span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className={claseNumero}>2{grande ? '' : '.'}</span>
            <span>Elegí <strong className="text-[#1A3D3D]">Agregar a inicio</strong> <PlusSquare className={claseDibujo} aria-hidden="true" /> y tocá <strong className="text-[#1A3D3D]">Agregar</strong>.</span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className={claseNumero}>3{grande ? '' : '.'}</span>
            <span>Listo: vas a ver el ícono del Portal en tu pantalla. Entrá desde ahí.</span>
          </li>
        </>
      ) : (
        <>
          <li className="flex items-start gap-2.5">
            <span className={claseNumero}>1{grande ? '' : '.'}</span>
            <span>Tocá los tres puntitos <MoreVertical className={claseDibujo} aria-hidden="true" /> arriba a la derecha.</span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className={claseNumero}>2{grande ? '' : '.'}</span>
            {/* El texto del menú lo pone el navegador: lo nombramos tal cual para que lo encuentren */}
            <span>Elegí <strong className="text-[#1A3D3D]">Agregar a la pantalla principal</strong> (en algunos celulares dice <strong className="text-[#1A3D3D]">Instalar</strong>).</span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className={claseNumero}>3{grande ? '' : '.'}</span>
            <span>Listo: vas a ver el ícono del Portal en tu pantalla. Entrá desde ahí.</span>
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
        data-metrica="instalar"
        onClick={tocar}
        aria-expanded={sePuedeInstalarDirecto() ? undefined : verPasos}
        className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#F4F7F7] hover:bg-[#E8EFEF] text-[#1A3D3D] text-[15px] md:text-[14px] font-semibold px-4 py-2 transition-colors"
      >
        <Smartphone className="w-4 h-4 text-[#2D6A6A]" /> Agregar a mi celular
      </button>
      {/* Aclaración siempre visible: lo que más frena es creer que ocupa lugar */}
      <p className="mt-1.5 text-[15px] md:text-[13px] text-[#666666]">No ocupa espacio y no hace falta descargar nada.</p>
      {verPasos && (
        <div className="mt-2 rounded-2xl border border-[#2D6A6A]/20 bg-white px-4 py-3 text-left">
          <p className="text-[15px] md:text-[14px] text-[#666666] leading-relaxed flex items-start gap-2">
            <Check className="w-4 h-4 mt-0.5 shrink-0 text-[#2D6A6A]" aria-hidden="true" />
            <span>Suma un ícono del Portal a tu pantalla: <strong className="text-[#1A3D3D]">no ocupa espacio</strong> en el celu y entrás con un toque.</span>
          </p>
          <PasosInstalar />
        </div>
      )}
    </div>
  );
}
