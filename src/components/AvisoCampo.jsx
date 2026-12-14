import { AlertCircle } from 'lucide-react';

// Cartel de "falta completar" de los formularios (mismo estilo en todo el sitio)
export default function AvisoCampo({ mensaje, className = 'mt-4' }) {
  if (!mensaje) return null;
  return (
    <div role="alert" data-aviso-error className={`flex items-start gap-2.5 rounded-2xl border border-[#B3261E]/20 bg-[#FDECEA] px-4 py-3 text-left ${className}`}>
      <AlertCircle className="w-5 h-5 text-[#B3261E] shrink-0 mt-0.5" aria-hidden="true" />
      <p className="text-[15px] md:text-[14px] font-semibold text-[#8C1D18] leading-snug">{mensaje}</p>
    </div>
  );
}
