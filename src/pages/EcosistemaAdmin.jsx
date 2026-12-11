import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FlaskConical, ClipboardList, LayoutDashboard, ChevronRight } from 'lucide-react';
import { useCuentasPrueba } from '../hooks/useCuentasPrueba';
import { useAuth } from '../context/AuthContext';
import { estiloRol } from '../utils/estiloRol';
import CirculoCarga from '../components/CirculoCarga';

// ============================================================
// «Ecosistema de admin»: adonde lleva el ícono de la cuenta cuando entra la admin.
// Muestra las mismas opciones que la solapa amarilla de prueba (ver el sitio como cada rol)
// y un botón para volver al panel. La admin solo pasa a otra cuenta si la elige acá.
// La lógica de las cuentas de prueba vive en hooks/useCuentasPrueba.js.
// Va en: src/pages/EcosistemaAdmin.jsx
// ============================================================
export default function EcosistemaAdmin() {
  const navigate = useNavigate();
  const { cuentas, isLoading, error, handleSaltar, irAlOnboarding } = useCuentasPrueba();
  const { logout } = useAuth();

  // Cierra la sesión (la misma función que usa el resto del sitio) y lleva al inicio
  const cerrarSesion = async () => {
    try {
      if (logout) await logout();
      navigate('/');
    } catch (err) {
      console.error('Error al cerrar sesión:', err);
    }
  };

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#F4F7F7] font-['Inter'] px-5 py-10 md:py-14">
      <div className="max-w-xl mx-auto">
        <p className="text-[13px] font-semibold text-[#2D6A6A] mb-1.5 flex items-center gap-2">
          <FlaskConical className="w-4 h-4" /> Tu cuenta de admin
        </p>
        <h1 className="font-['Montserrat'] font-extrabold text-2xl md:text-[28px] leading-tight text-[#1A3D3D] mb-2">
          Ver el Portal como cada cuenta
        </h1>
        <p className="text-[15px] leading-relaxed text-[#666666] mb-8">
          Entrá a una cuenta de prueba para ver el sitio como lo ve esa persona, o abrí su cuestionario de alta.
          Para volver, usá el botón «Admin» de la solapa amarilla.
        </p>

        <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm divide-y divide-gray-50">
          {cuentas.map(({ rol, etiqueta, onboarding }) => {
            const estilo = estiloRol(rol);
            return (
              <div key={rol} className="flex items-center gap-3 p-4">
                <span className={`inline-flex items-center px-3 py-1 rounded-lg text-[11px] font-bold uppercase tracking-widest whitespace-nowrap ${estilo.clase}`}>
                  {estilo.texto}
                </span>
                <div className="flex-1" />
                {onboarding && (
                  <button
                    type="button"
                    onClick={() => irAlOnboarding(rol, onboarding)}
                    disabled={isLoading}
                    title={`Ver el cuestionario de alta de ${etiqueta}`}
                    aria-label={`Ver el cuestionario de alta de ${etiqueta}`}
                    className="p-2.5 rounded-xl text-[#666666] hover:text-[#2D6A6A] hover:bg-[#2D6A6A]/10 transition-all disabled:opacity-50"
                  >
                    <ClipboardList className="w-5 h-5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleSaltar(rol)}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F4F7F7] text-[#1A3D3D] text-[13px] font-bold hover:bg-[#2D6A6A] hover:text-white transition-all disabled:opacity-50"
                >
                  Entrar como {etiqueta.toLowerCase()} <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>

        {isLoading && (
          <p className="mt-4 text-[13px] text-[#666666] flex items-center gap-2" role="status">
            <CirculoCarga className="w-4 h-4" /> Entrando…
          </p>
        )}
        {error && <p className="mt-4 text-[13px] font-semibold text-red-600" role="alert">{error}</p>}

        <button
          type="button"
          onClick={() => navigate('/admin')}
          disabled={isLoading}
          className="mt-8 w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded-2xl bg-[#1A3D3D] text-white text-[13px] font-black uppercase tracking-widest hover:bg-[#2D6A6A] transition-all shadow-md disabled:opacity-50"
        >
          <LayoutDashboard className="w-5 h-5" /> Volver al panel
        </button>

        {/* Link chico pero legible para cerrar la sesión */}
        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={cerrarSesion}
            disabled={isLoading}
            className="text-[15px] font-semibold text-[#666666] hover:text-[#1A3D3D] underline underline-offset-4 transition-colors disabled:opacity-50"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  );
}
