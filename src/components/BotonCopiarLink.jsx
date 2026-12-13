import { useEffect, useRef, useState } from 'react';
import { Copy, Check } from 'lucide-react';

// ============================================================
// Botón «Copiar link» (mismo estilo que el de la Bolsa de trabajo).
// Copia la dirección y avisa unos segundos: «Link copiado: pegalo en WhatsApp o en tu historia».
// Si el navegador no deja copiar: abre el menú de compartir del celu, y si tampoco,
// muestra el link seleccionado para copiarlo a mano.
// Lo usan la Cartilla, la Cartilla de proveedores y Capacitaciones.
// Va en: src/components/BotonCopiarLink.jsx
// ============================================================
export default function BotonCopiarLink({ url, texto = 'Copiar link', className = '' }) {
  const [estado, setEstado] = useState(''); // '' | copiado | manual
  const campo = useRef(null);
  const reloj = useRef(null);

  // Al desmontar, cortamos el reloj del aviso
  useEffect(() => () => clearTimeout(reloj.current), []);

  // Cuando hay que copiarlo a mano, dejamos el link seleccionado
  useEffect(() => {
    if (estado === 'manual') campo.current?.select();
  }, [estado]);

  const avisar = (nuevo) => {
    setEstado(nuevo);
    clearTimeout(reloj.current);
    if (nuevo === 'copiado') reloj.current = setTimeout(() => setEstado(''), 4000);
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(url);
      avisar('copiado');
      return;
    } catch {
      // No dejó copiar: probamos con el menú de compartir del celu
    }
    if (navigator.share) {
      try {
        await navigator.share({ url });
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return; // cerró el menú: no hacemos nada
      }
    }
    avisar('manual');
  };

  return (
    <div className={`flex flex-col items-start gap-2 ${className}`}>
      <button
        type="button"
        onClick={copiar}
        className="inline-flex items-center gap-2 min-h-[44px] bg-[#F4F7F7] hover:bg-gray-200 text-[#1A3D3D] rounded-xl px-4 py-2 text-[15px] md:text-[14px] font-semibold transition-colors"
      >
        {estado === 'copiado' ? <Check className="w-4 h-4 text-[#2D6A6A]" /> : <Copy className="w-4 h-4 text-[#2D6A6A]" />}
        {texto}
      </button>
      {estado === 'copiado' && (
        <p role="status" className="text-[15px] md:text-[14px] font-semibold text-[#2D6A6A]">
          Link copiado: pegalo en WhatsApp o en tu historia
        </p>
      )}
      {estado === 'manual' && (
        <div className="w-full max-w-sm">
          <p className="text-[15px] md:text-[14px] text-[#666666] mb-1.5">Copialo desde acá:</p>
          <input
            ref={campo}
            readOnly
            value={url}
            aria-label="Link para copiar"
            onFocus={(e) => e.target.select()}
            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2.5 text-[15px] text-[#1A3D3D]"
          />
        </div>
      )}
    </div>
  );
}
