import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { Mail, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { auth } from '../firebase';
import { anunciar } from '../utils/anunciar';
import CirculoCarga from '../components/CirculoCarga';

// Página a la que llega la persona desde el mail de "Confirmá tu nuevo mail".
// Al abrirla le pedimos a nuestra función (api/cambiar-email.js) que haga el cambio.
export default function ConfirmarEmail() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  // paso: 'confirmando' | 'exito' | 'invalido' | 'en-uso' | 'error'
  const [paso, setPaso] = useState('confirmando');
  const [emailNuevo, setEmailNuevo] = useState('');

  // Tipografías del Portal
  useEffect(() => {
    const link = document.createElement('link');
    link.href = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@600;700;800&family=Inter:wght@300;400;500;600&display=swap';
    link.rel = 'stylesheet';
    document.head.appendChild(link);
    return () => document.head.removeChild(link);
  }, []);

  // Al abrir la página hacemos el cambio (una sola vez)
  useEffect(() => {
    let cancelado = false;
    const confirmar = async () => {
      if (!token) {
        setPaso('invalido');
        return;
      }
      try {
        const respuesta = await fetch('/api/cambiar-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accion: 'confirmar', token })
        });
        const datos = await respuesta.json().catch(() => ({}));
        if (cancelado) return;
        if (respuesta.ok) {
          setEmailNuevo(datos.email || '');
          // Cerramos la sesión de este navegador: tiene que entrar con el mail nuevo
          try { await signOut(auth); } catch { /* si no había sesión, no pasa nada */ }
          setPaso('exito');
          anunciar('Listo, tu mail se cambió.');
        } else if (datos.error === 'mail_en_uso') {
          setPaso('en-uso');
        } else if (datos.error === 'link_invalido') {
          setPaso('invalido');
        } else {
          setPaso('error');
        }
      } catch {
        if (!cancelado) setPaso('error');
      }
    };
    confirmar();
    return () => { cancelado = true; };
  }, [token]);

  const titulo =
    paso === 'exito' ? 'Mail cambiado' :
    paso === 'confirmando' ? 'Confirmando' :
    'No pudimos cambiarlo';

  const botonLogin = (texto) => (
    <button
      onClick={() => navigate('/login')}
      className="w-full mt-2 bg-[#2D6A6A] text-white font-bold rounded-xl py-4 flex items-center justify-center gap-2 tracking-[0.1em] text-[15px] md:text-[12px] uppercase shadow-lg shadow-[#2D6A6A]/30 hover:bg-[#1A3D3D] hover:-translate-y-0.5 transition-all duration-300"
    >
      {texto} <ArrowRight size={16} />
    </button>
  );

  return (
    <div className="min-h-screen bg-[#E8EFEF] flex justify-center items-center p-4 font-['Inter'] antialiased">
      <div className="w-full max-w-[440px] bg-[#F4F7F7] rounded-[40px] shadow-2xl overflow-hidden flex flex-col">

        {/* CABECERA */}
        <div className="bg-[#1A3D3D] pt-8 pb-14 px-8 rounded-b-[40px] relative overflow-hidden shrink-0 shadow-lg">
          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
          <div className="relative z-10 flex flex-col items-center text-center">
            <div className="bg-[#2D6A6A] p-3 rounded-2xl mb-3 shadow-inner border border-white/10">
              <Mail className="text-white w-8 h-8" />
            </div>
            <p className="text-white font-['Montserrat'] font-extrabold text-xl tracking-tight">
              Portal Veterinario<span className="text-[#2D6A6A]">.</span>
            </p>
          </div>
        </div>

        {/* CONTENIDO */}
        <div className="px-6 md:px-8 -mt-10 relative z-20 pb-8">
          <div className="bg-white rounded-[32px] shadow-[0_15px_40px_rgba(0,0,0,0.08)] p-6 border border-gray-50">

            <h2 className="text-[#1A3D3D] font-['Montserrat'] font-bold text-lg text-center mb-5 uppercase tracking-wider">
              {titulo}
            </h2>

            {paso === 'confirmando' && (
              <div className="flex flex-col items-center text-center gap-3 py-6">
                <CirculoCarga className="w-8 h-8" marca />
                <p className="text-[#666666] text-[15px] md:text-[13px]">Confirmando tu nuevo mail...</p>
              </div>
            )}

            {paso === 'exito' && (
              <div className="flex flex-col items-center text-center gap-4 py-2">
                <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8 text-green-500" />
                </div>
                <h3 className="font-bold text-[#1A3D3D] text-[16px]">¡Listo!</h3>
                <p className="text-[#666666] text-[15px] md:text-[13px] leading-relaxed max-w-[280px]">
                  Desde ahora entrás con{emailNuevo ? <> <strong className="text-[#1A3D3D]">{emailNuevo}</strong></> : ' tu nuevo mail'}. La contraseña es la misma de siempre.
                </p>
                {botonLogin('Ingresar a mi cuenta')}
              </div>
            )}

            {paso === 'invalido' && (
              <div className="flex flex-col items-center text-center gap-4 py-2">
                <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center">
                  <AlertCircle className="w-8 h-8 text-red-500" />
                </div>
                <p className="text-[#666666] text-[15px] md:text-[13px] leading-relaxed max-w-[280px]">
                  Este link ya no sirve: puede haber vencido o ya no corresponde a tu cuenta. No pasa nada: entrá a tu cuenta y pedí el cambio de mail de nuevo.
                </p>
                {botonLogin('Ir a iniciar sesión')}
              </div>
            )}

            {paso === 'en-uso' && (
              <div className="flex flex-col items-center text-center gap-4 py-2">
                <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center">
                  <AlertCircle className="w-8 h-8 text-red-500" />
                </div>
                <p className="text-[#666666] text-[15px] md:text-[13px] leading-relaxed max-w-[280px]">
                  Ese mail ya lo usa otra cuenta del Portal. Probá con otro, o escribinos a portalveterinario.ar@gmail.com y lo resolvemos.
                </p>
                {botonLogin('Ir a iniciar sesión')}
              </div>
            )}

            {paso === 'error' && (
              <div className="flex flex-col items-center text-center gap-4 py-2">
                <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center">
                  <AlertCircle className="w-8 h-8 text-red-500" />
                </div>
                <p className="text-[#666666] text-[15px] md:text-[13px] leading-relaxed max-w-[280px]">
                  Algo falló de nuestro lado. Volvé a abrir el link del mail en unos minutos; si sigue igual, escribinos a portalveterinario.ar@gmail.com.
                </p>
              </div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}
