import { useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';

// ============================================================
// Ayuda para escribir el «Sobre mí» en los cuestionarios de alta.
// Frases guía que se tocan y se suman al texto para completarlas, y un ejemplo que se despliega.
// Va debajo del campo de texto. Lo usan Onboarding, OnboardingClinica y OnboardingAlumnx.
// Va en: src/components/AyudaSobreMi.jsx
// ============================================================

const AYUDAS = {
  profesional: {
    frases: ['Me especializo en…', 'Atiendo en…', 'Me formé en…', 'Lo que más disfruto de mi trabajo es…'],
    ejemplo: 'Me especializo en clínica de pequeños animales y atiendo en Palermo y a domicilio. Me formé en la UBA. Lo que más disfruto de mi trabajo es acompañar a las familias en cada etapa de sus mascotas.'
  },
  clinica: {
    frases: ['Somos una clínica que…', 'Atendemos…', 'Nos destacamos por…', 'Nuestro equipo…'],
    ejemplo: 'Somos una clínica familiar de barrio con más de 15 años. Atendemos perros y gatos, con guardia los fines de semana. Nos destacamos por el trato cercano con cada familia.'
  },
  alumnx: {
    frases: ['Estoy cursando…', 'Me interesa…', 'Busco…', 'Lo que más disfruto es…'],
    ejemplo: 'Estoy en 4.º año de la carrera y me interesa la clínica de pequeños animales. Busco mis primeras guardias como asistente para seguir aprendiendo.'
  }
};

// tipo: 'profesional' | 'clinica' | 'alumnx'
// valor / onCambio: el texto del campo y cómo cambiarlo
// idCampo: id del cuadro de texto (para dejar el cursor al final después de sumar una frase)
// maximo: cantidad máxima de letras del campo
export default function AyudaSobreMi({ tipo = 'profesional', valor = '', onCambio, idCampo, maximo }) {
  const [verEjemplo, setVerEjemplo] = useState(false);
  const { frases, ejemplo } = AYUDAS[tipo] || AYUDAS.profesional;

  // Suma la frase al final del texto (con un espacio si hace falta) y deja el cursor listo para completarla
  const sumarFrase = (frase) => {
    // Sacamos los puntos suspensivos para que la persona siga escribiendo ahí
    const base = frase.replace(/…$/, '');
    const actual = valor.replace(/\s+$/, '');
    const separador = actual ? (/[.!?]$/.test(actual) ? ' ' : '. ') : '';
    const nuevo = `${actual}${separador}${base}${base.endsWith(' ') ? '' : ' '}`;
    if (maximo && nuevo.length > maximo) return; // no entra: no cortamos el texto
    onCambio(nuevo);
    if (idCampo) {
      requestAnimationFrame(() => {
        const campo = document.getElementById(idCampo);
        if (!campo) return;
        campo.focus();
        campo.setSelectionRange(nuevo.length, nuevo.length);
      });
    }
  };

  return (
    <div className="mt-3">
      <p className="text-[15px] md:text-sm text-[#666666] leading-normal">¿No sabés qué poner? Tocá una frase y completala:</p>
      <div className="flex flex-wrap gap-2 mt-2">
        {frases.map((frase) => (
          <button
            key={frase}
            type="button"
            onClick={() => sumarFrase(frase)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#2D6A6A]/30 bg-white px-3.5 py-2 text-[15px] md:text-sm font-semibold text-[#2D6A6A] hover:bg-[#2D6A6A]/5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" /> {frase}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setVerEjemplo((v) => !v)}
        aria-expanded={verEjemplo}
        className="mt-3 inline-flex items-center gap-1 text-[15px] md:text-sm font-semibold text-[#1A3D3D] underline underline-offset-4 hover:text-[#2D6A6A] transition-colors"
      >
        Ver un ejemplo
        <ChevronDown className={`w-4 h-4 transition-transform ${verEjemplo ? 'rotate-180' : ''}`} />
      </button>
      {verEjemplo && (
        <p className="mt-2 bg-[#F4F7F7] rounded-2xl px-4 py-3 text-[15px] md:text-sm text-[#1A3D3D] leading-relaxed italic">
          «{ejemplo}»
        </p>
      )}
    </div>
  );
}
