import React, { useState } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { Mail, CheckCircle2, AlertCircle } from 'lucide-react';
import { auth } from '../firebase';
import { InputGroup } from './editor/EditorComponents';
import { anunciar } from '../utils/anunciar';
import CirculoCarga from './CirculoCarga';

// Traduce los errores a mensajes simples
const traducirError = (codigo) => {
  switch (codigo) {
    case 'auth/wrong-password':
    case 'auth/invalid-credential': return 'La contraseña no es correcta. Revisala y volvé a intentar.';
    case 'auth/too-many-requests': return 'Demasiados intentos. Esperá unos minutos y volvé a probar.';
    case 'auth/network-request-failed': return 'No hay conexión. Revisá tu internet y volvé a intentar.';
    case 'mail_invalido': return 'Revisá el mail: parece que falta algo.';
    case 'mismo_mail': return 'Ese ya es tu mail de acceso.';
    case 'mail_en_uso': return 'Ese mail ya lo usa otra cuenta del Portal.';
    case 'muy_seguido': return 'Ya te mandamos un mail hace un momento. Esperá un minuto y volvé a probar.';
    default: return 'No pudimos mandar el mail de confirmación. Intentá de nuevo en unos minutos.';
  }
};

// Tarjeta "Mail de acceso": muestra el mail con el que entra la persona y le deja cambiarlo ella misma.
// Para cambiarlo pide la contraseña (por seguridad) y manda un mail de confirmación al mail NUEVO;
// el cambio recién se hace cuando abre el link. Se usa en la pestaña de cuenta de los editores.
// sinSeparador: para cuando la sección de arriba ya trae su propia línea divisoria
export default function CambiarMailCuenta({ sinSeparador = false }) {
  const emailActual = auth.currentUser?.email || '';
  const [abierto, setAbierto] = useState(false);
  const [nuevoEmail, setNuevoEmail] = useState('');
  const [password, setPassword] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [enviadoA, setEnviadoA] = useState('');

  const cerrar = () => {
    setAbierto(false);
    setNuevoEmail('');
    setPassword('');
    setError('');
  };

  const handleEnviar = async (e) => {
    e.preventDefault();
    const nuevo = nuevoEmail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(nuevo)) { setError(traducirError('mail_invalido')); return; }
    if (nuevo === emailActual.toLowerCase()) { setError(traducirError('mismo_mail')); return; }
    if (!password) { setError('Escribí tu contraseña para confirmar que sos vos.'); return; }

    const usuario = auth.currentUser;
    if (!usuario) return;
    setEnviando(true);
    setError('');
    try {
      // 1) Confirmamos la contraseña
      await reauthenticateWithCredential(usuario, EmailAuthProvider.credential(usuario.email, password));
      const idToken = await usuario.getIdToken(true);

      // 2) Le pedimos a nuestra función que mande el mail de confirmación al mail nuevo
      const respuesta = await fetch('/api/cambiar-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ accion: 'pedir', nuevoEmail: nuevo })
      });
      if (!respuesta.ok) {
        const datos = await respuesta.json().catch(() => ({}));
        throw Object.assign(new Error('fallo'), { code: datos.error });
      }
      setEnviadoA(nuevo);
      anunciar(`Te mandamos un mail de confirmación a ${nuevo}.`);
      cerrar();
    } catch (err) {
      console.error('Error al pedir el cambio de mail:', err.code || err.message);
      setError(traducirError(err.code));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className={sinSeparador ? '' : 'mt-10 pt-8 border-t border-gray-100'}>
      <h4 className="flex items-center gap-2 text-[15px] md:text-sm font-bold text-[#1A3D3D] uppercase tracking-[0.08em] md:tracking-widest leading-none mb-4">
        <Mail className="w-5 h-5 text-[#2D6A6A]" /> Mail de acceso
      </h4>

      <div className="bg-gray-50 border border-gray-200 rounded-2xl p-5 md:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[15px] md:text-xs font-bold text-[#666666] uppercase tracking-[0.08em] md:tracking-widest mb-1">Con este mail entrás al Portal</p>
            <p className="font-bold text-[#1A3D3D] text-base break-all">{emailActual || '—'}</p>
          </div>
          {!abierto && (
            <button
              type="button"
              onClick={() => { setAbierto(true); setEnviadoA(''); }}
              className="px-5 py-2.5 rounded-xl text-[15px] md:text-sm font-bold transition-all shadow-sm border bg-white border-gray-200 text-[#333333] hover:border-[#4DB6AC] hover:text-[#4DB6AC] w-full sm:w-auto text-center shrink-0"
            >
              Cambiar mi mail
            </button>
          )}
        </div>

        {/* AVISO: ya mandamos el mail de confirmación */}
        {enviadoA && !abierto && (
          <div className="mt-5 p-4 bg-green-50 border border-green-100 rounded-xl flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
            <p className="text-[15px] md:text-sm text-green-700 font-medium leading-relaxed">
              Te mandamos un mail a <strong className="break-all">{enviadoA}</strong>. Abrí el link que trae para confirmar el cambio. Hasta entonces seguís entrando con tu mail de siempre.
            </p>
          </div>
        )}

        {/* FORMULARIO */}
        {abierto && (
          <form onSubmit={handleEnviar} className="mt-6">
            <InputGroup
              label="Nuevo mail"
              id="nuevoEmailAcceso"
              type="email"
              value={nuevoEmail}
              onChange={(e) => { setNuevoEmail(e.target.value); if (error) setError(''); }}
              placeholder="tunuevomail@gmail.com"
            />
            <InputGroup
              label="Tu contraseña"
              id="passwordCambioMail"
              type="password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); if (error) setError(''); }}
              tooltip="Te la pedimos para confirmar que sos vos."
            />
            <p className="text-[15px] md:text-xs text-[#666666] font-medium leading-relaxed mb-5 -mt-3 ml-1">
              Te mandamos un mail al mail nuevo para que lo confirmes. Después entrás con él y con la misma contraseña.
            </p>

            {error && (
              <div role="alert" className="mb-5 p-3 bg-red-50 border border-red-100 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                <p className="text-red-600 text-[15px] md:text-xs font-semibold">{error}</p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="submit"
                disabled={enviando}
                aria-busy={enviando}
                className="px-6 py-3 rounded-xl text-[15px] md:text-sm font-bold bg-[#2D6A6A] text-white shadow-sm hover:bg-[#1A3D3D] transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {enviando ? <><CirculoCarga className="w-4 h-4" /> Enviando...</> : 'Enviar mail de confirmación'}
              </button>
              <button
                type="button"
                onClick={cerrar}
                disabled={enviando}
                className="px-6 py-3 rounded-xl text-[15px] md:text-sm font-bold bg-white border border-gray-200 text-[#666666] hover:border-gray-300 transition-all"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
