import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Eye, EyeOff, ArrowRight, CheckCircle2, Stethoscope, ChevronDown, Info,
  Hospital, Store, AlertCircle, GraduationCap
} from 'lucide-react';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import { pedirRecuperacionClave } from '../utils/recuperarClave';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, functions, registrarEvento } from '../firebase';
import { useAuth } from '../context/AuthContext';
import BarraCupos from '../components/BarraCupos';
import { traducirErrorFirebase, MENSAJE_FALLA_DATOS, ATRIBUTOS_CAMPO_LOGIN } from '../utils/erroresLogin';
import BotonAvisarProblema from '../components/BotonAvisarProblema';
import { vieneDeBolsa, olvidarVieneDeBolsa, rutaCuestionario, PARAM_DESPUES_BOLSA } from '../utils/bolsa';

import CirculoCarga from '../components/CirculoCarga';
import { crearDocumentoUsuario } from '../utils/completarCuenta';
// Tipos de cuenta que se pueden abrir directo desde la dirección (?registro=profesional).
// Proveedor queda afuera porque todavía figura como "Próximamente" (lleva a la lista de espera).
const TIPOS_REGISTRO = ['profesional', 'clinica', 'alumnx'];
// Lo que la persona ya escribió en el registro, para no perderlo si sale a leer los Términos y vuelve.
// La contraseña NO se guarda (por seguridad): solo el mail.
const CLAVE_BORRADOR = 'registroBorrador';
const leerBorrador = () => {
  try { return JSON.parse(sessionStorage.getItem(CLAVE_BORRADOR) || '{}'); } catch { return {}; }
};
const guardarBorrador = (datos) => {
  try { sessionStorage.setItem(CLAVE_BORRADOR, JSON.stringify(datos)); } catch { /* sin almacenamiento: no pasa nada */ }
};
const borrarBorrador = () => {
  try { sessionStorage.removeItem(CLAVE_BORRADOR); } catch { /* sin almacenamiento: no pasa nada */ }
};
// Lee de la dirección (o del aviso interno de la navbar) si hay que abrir el registro y con qué tipo
const registroPedido = (location) => new URLSearchParams(location.search).get('registro') || location.state?.registro || null;

export default function Login() {
  const location = useLocation();
  // Arrancamos ya en la pestaña correcta: así, al volver de los Términos (botón atrás), sigue en el registro
  const [view, setView] = useState(() => (registroPedido(location) ? 'register' : 'login'));
  const [accountType, setAccountType] = useState(() => {
    const registro = registroPedido(location);
    return TIPOS_REGISTRO.includes(registro) ? registro : null;
  });
  const [showPassword, setShowPassword] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  // Código técnico del error de lectura de "usuarios" (va en el aviso de "no funciona")
  const [detalleError, setDetalleError] = useState('');
  // Casilla de "Acepto los Términos y la Política de Privacidad" (obligatoria para registrarse)
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  // ── Transición de entrada ──────────────────────────────────────────────────
  const [visible, setVisible] = useState(false);

  // Si estaba registrándose y salió de la página, recuperamos el mail que ya había escrito
  const [formData, setFormData] = useState(() => ({
    nombre: '',
    email: registroPedido(location) ? (leerBorrador().email || '') : '',
    password: ''
  }));
  const navigate = useNavigate();
  const { refreshUser } = useAuth();

  // ¿Llegó desde la Bolsa de Trabajo para publicar? (?despues=bolsa en la dirección)
  // Si entró al login por otro lado, olvidamos una marca vieja que haya quedado guardada.
  const deBolsa = new URLSearchParams(location.search).get('despues') === 'bolsa';
  useEffect(() => {
    if (!deBolsa) olvidarVieneDeBolsa();
  }, [deBolsa]);

  // Si llegan desde el botón "¿Sos veterinario? Registrate" de la navbar, abrimos el registro mostrando las opciones de tipo de cuenta
  // Medición: cuando elige el tipo de cuenta y ve el formulario, empezó el registro
  useEffect(() => {
    if (view === 'register' && accountType) registrarEvento('registro_iniciado', { tipo_cuenta: accountType });
  }, [view, accountType]);

  useEffect(() => {
    // El aviso de "ir a registro" puede venir de dos lugares:
    // 1) de adentro de la app (navbar, sala de espera) -> location.state.registro
    // 2) de un link externo (WhatsApp, mail, redes) -> en la dirección: ?registro=profesional
    const parametros = new URLSearchParams(location.search);
    const registroDesdeLink = parametros.get('registro');
    const registro = location.state?.registro || registroDesdeLink;

    if (registro) {
      setView('register');
      // Si el link trae un tipo de cuenta válido, saltamos directo al formulario.
      // Si no trae ninguno (o no es válido), mostramos las opciones para elegir.
      setAccountType(TIPOS_REGISTRO.includes(registro) ? registro : null);
    }
  }, [location.state, location.search]);

  // La pestaña en la que está queda escrita en la dirección (igual que los filtros de la Cartilla).
  // Ejemplo: /Login?registro=profesional. Así, si toca "Términos" y vuelve atrás, aparece donde estaba.
  useEffect(() => {
    const parametros = new URLSearchParams(location.search);
    const actual = parametros.get('registro');
    const deseado = view === 'register' ? (accountType || 'elegir') : null;
    if (actual === deseado) return;
    if (deseado) parametros.set('registro', deseado); else parametros.delete('registro');
    const busqueda = parametros.toString();
    // replace: no suma pasos al botón "atrás" del navegador
    navigate({ pathname: location.pathname, search: busqueda ? `?${busqueda}` : '' }, { replace: true });
  }, [view, accountType, location.pathname, location.search, navigate]);

  // Mientras se registra, guardamos el mail escrito (se borra al crear la cuenta)
  useEffect(() => {
    if (view === 'register') guardarBorrador({ email: formData.email });
  }, [view, formData.email]);

  useEffect(() => {
    const link = document.createElement('link');
    link.href = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@600;700;800&family=Inter:wght@300;400;500;600&display=swap';
    link.rel = 'stylesheet';
    document.head.appendChild(link);
    return () => document.head.removeChild(link);
  }, []);

  // Al cambiar de pantalla (ej. tocar «Registrate»), volvemos arriba para que se vea el comienzo de la caja.
  // (Si la caja no entra en la pantalla, scrollea la página entera)
  const primeraVez = useRef(true);
  useEffect(() => {
    if (primeraVez.current) { primeraVez.current = false; return; }
    window.scrollTo({ top: 0 });
  }, [view, accountType]);

  // Dispara la animación de entrada en el siguiente frame
  useEffect(() => {
    const t = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(t);
  }, []);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    if (errorMsg) setErrorMsg('');
  };

  // Después de entrar (con contraseña o con Google): lleva a cada persona a donde corresponde según su cuenta
  const seguirSegunCuenta = async (user) => {
    const userDocRef = doc(db, 'usuarios', user.uid);
    // A partir de acá la persona ya entró. Si falla la lectura de sus datos,
    // lo decimos aparte para que no parezca un problema de contraseña.
    let userDoc;
    try {
      userDoc = await getDoc(userDocRef);
    } catch (errorLectura) {
      console.error('Ingresó bien pero no se pudo leer usuarios:', errorLectura);
      setDetalleError(`lectura usuarios: ${errorLectura?.code || errorLectura?.message || 'desconocido'}`);
      setErrorMsg(MENSAJE_FALLA_DATOS);
      return;
    }

    if (userDoc.exists()) {
      const userData = userDoc.data();
      const rolesBolsa = ['profesional', 'clinica', 'alumnx'];
      if (userData.rol !== 'admin' && rolesBolsa.includes(userData.rol) && vieneDeBolsa(location.search)) {
        if (userData.onboardingCompleto === false) {
          // Todavía no terminó el cuestionario: lo retoma y, al final, vuelve a la Bolsa
          navigate(`${rutaCuestionario(userData.rol)}?${PARAM_DESPUES_BOLSA}`);
        } else {
          // Ya tenía el perfil hecho: vuelve a la Bolsa en vez de ir al Ecosistema
          olvidarVieneDeBolsa();
          navigate('/bolsa-de-trabajo');
        }
        return;
      }
      navigate(userData.rol === 'admin' ? '/admin' : '/ecosistema');
    } else {
      // Cuenta creada en Authentication pero sin documento en "usuarios": elige su tipo de cuenta y lo crea
      navigate('/completar-cuenta');
    }
  };

  // Mail de bienvenida (si falla, no frena el registro)
  const mandarBienvenida = (user, tipo) => {
    user.getIdToken()
      .then((token) => fetch('/api/enviar-mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ tipo: 'bienvenida', rol: tipo })
      }))
      .catch((errorMail) => console.error('Error enviando el mail de bienvenida:', errorMail));
  };

  // Una vez que Google dijo quién es: si ya tenía cuenta entra; si se está registrando, se le crea
  const terminarConGoogle = async (user, tipoRegistro) => {
    const tieneDatos = await getDoc(doc(db, 'usuarios', user.uid)).then((d) => d.exists()).catch(() => false);
    if (!tieneDatos) {
      // Cuenta de Google sin datos en el Portal: antes de seguir, el servidor revisa si ese mail
      // ya tiene una cuenta con contraseña. Si la tiene, borra solo esta cuenta de Google nueva.
      let revision;
      try {
        revision = (await httpsCallable(functions, 'revisarMailGoogle')()).data;
      } catch (errorRevision) {
        console.error('No se pudo revisar el mail de Google:', errorRevision);
        await signOut(getAuth()).catch(() => {});
        setErrorMsg('No pudimos completar el ingreso con Google. Probá de nuevo o entrá con tu correo y contraseña.');
        return;
      }
      if (revision?.yaRegistrado) {
        await signOut(getAuth()).catch(() => {});
        setErrorMsg('Ya estás registrado con este mail. Entrá con tu correo y contraseña.');
        return;
      }
      if (tipoRegistro) {
        await crearDocumentoUsuario(user, tipoRegistro);
        mandarBienvenida(user, tipoRegistro);
        registrarEvento('registro_completado', { tipo_cuenta: tipoRegistro, metodo: 'google' });
        borrarBorrador();
        await refreshUser();
        navigate(`${rutaCuestionario(tipoRegistro)}${deBolsa ? `?${PARAM_DESPUES_BOLSA}` : ''}`);
        return;
      }
    }
    await refreshUser();
    await seguirSegunCuenta(user);
  };

  // Botón "Continuar con Google"
  const entrarConGoogle = async () => {
    const tipoRegistro = view === 'register' ? accountType : null;
    // Para crear una cuenta nueva también hay que aceptar los términos
    if (tipoRegistro && !aceptaTerminos) {
      setErrorMsg('Para crear tu cuenta tenés que aceptar los Términos y Condiciones y la Política de Privacidad.');
      return;
    }
    setErrorMsg('');
    setIsLoading(true);
    const proveedor = new GoogleAuthProvider();
    // Que siempre pregunte con qué cuenta de Google entrar (por si tiene varias)
    proveedor.setCustomParameters({ prompt: 'select_account' });
    try {
      const resultado = await signInWithPopup(getAuth(), proveedor);
      await terminarConGoogle(resultado.user, tipoRegistro);
    } catch (error) {
      if (error.code === 'auth/popup-blocked') {
        // Algunos celulares bloquean la ventanita: entonces vamos a Google en la misma pestaña y volvemos
        try { sessionStorage.setItem('googleRegistro', tipoRegistro || ''); } catch { /* sin almacenamiento */ }
        await signInWithRedirect(getAuth(), proveedor);
        return;
      }
      setErrorMsg(traducirErrorFirebase(error.code));
    } finally {
      setIsLoading(false);
    }
  };

  // Si volvió de Google en la misma pestaña (cuando la ventanita estaba bloqueada), terminamos el ingreso
  useEffect(() => {
    getRedirectResult(getAuth())
      .then((resultado) => {
        if (!resultado) return;
        let tipo = '';
        try { tipo = sessionStorage.getItem('googleRegistro') || ''; sessionStorage.removeItem('googleRegistro'); } catch { /* nada */ }
        return terminarConGoogle(resultado.user, tipo || null);
      })
      .catch((error) => setErrorMsg(traducirErrorFirebase(error.code)));
    // Solo una vez, al abrir la página
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (view === 'login') {
      setIsLoading(true);
      setErrorMsg('');
      try {
        const auth = getAuth();
        // El teclado del celular a veces deja un espacio al final del mail: lo sacamos
        const userCredential = await signInWithEmailAndPassword(auth, formData.email.trim(), formData.password);
        await seguirSegunCuenta(userCredential.user);
      } catch (error) {
        setErrorMsg(traducirErrorFirebase(error.code));
      } finally {
        setIsLoading(false);
      }

    } else if (view === 'register') {
      // Sin aceptar los términos no se puede crear la cuenta
      if (!aceptaTerminos) {
        setErrorMsg('Para crear tu cuenta tenés que aceptar los Términos y Condiciones y la Política de Privacidad.');
        return;
      }
      setIsLoading(true);
      setErrorMsg('');
      try {
        const auth = getAuth();
        const emailLimpio = formData.email.trim();
        const userCredential = await createUserWithEmailAndPassword(auth, emailLimpio, formData.password);
        const user = userCredential.user;
        const userDocRef = doc(db, 'usuarios', user.uid);
        // El nombre y el resto de los datos se piden después, en el cuestionario de alta de cada tipo de cuenta.
        // OJO: si cambiás estos campos, cambialos también en src/utils/completarCuenta.js (recuperación de cuentas sin datos).
        await setDoc(userDocRef, {
          nombre: '',
          email: emailLimpio,
          rol: ['clinica', 'alumnx'].includes(accountType) ? accountType : 'profesional',
          slug: '',
          fechaRegistro: new Date().toISOString(),
          estado: 'pendiente',
          onboardingCompleto: false,
          onboardingPaso: 0,
          // Constancia de aceptación de términos (mismos nombres que en Capacitaciones)
          aceptaTerminos: true,
          fechaAceptacionTerminos: new Date().toISOString()
        });
        mandarBienvenida(user, accountType);

        // Releemos los datos del usuario para que la app sepa que es profesional y debe pasar por el cuestionario
        registrarEvento('registro_completado', { tipo_cuenta: accountType || 'profesional' });
        borrarBorrador();
        await refreshUser();
        // Si vino desde la Bolsa, el cuestionario lo sabe (?despues=bolsa) y al final le ofrece publicar
        navigate(`${rutaCuestionario(accountType)}${deBolsa ? `?${PARAM_DESPUES_BOLSA}` : ''}`);
      } catch (error) {
        setErrorMsg(traducirErrorFirebase(error.code));
      } finally {
        setIsLoading(false);
      }

    } else if (view === 'forgot_password') {
      setIsLoading(true);
      setErrorMsg('');
      try {
        // El mail sale por Brevo desde nuestra función de Vercel (con el diseño del Portal)
        await pedirRecuperacionClave(formData.email.trim());
        setView('recovery_sent'); 
      } catch (error) {
        setErrorMsg(traducirErrorFirebase(error.code));
      } finally {
        setIsLoading(false);
      }
    }
  };

  const handleBack = () => {
    if (view === 'register' && accountType) {
      setAccountType(null);
    } else {
      setView('login');
      setAccountType(null);
      setErrorMsg('');
    }
  };

  // ── Estilos compartidos de la caja (rediseño aprobado) ─────────────────────
  const claseEtiqueta = 'flex flex-col gap-1.5 text-[16px] md:text-[14px] font-semibold text-[#1A3D3D]';
  const claseCampo = 'w-full h-[52px] md:h-[50px] px-4 bg-[#F7FAFA] border border-[#D5E0E0] rounded-[14px] text-[16px] font-normal text-[#1A3D3D] placeholder-[#9AA8A8] focus:bg-white focus:border-[#2D6A6A] focus:ring-4 focus:ring-[#2D6A6A]/10 transition-all outline-none';
  const claseBotonPrincipal = 'w-full h-[54px] md:h-[52px] bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white font-[\'Montserrat\'] font-bold text-[16px] rounded-[14px] flex items-center justify-center gap-2 transition-colors disabled:opacity-70 disabled:cursor-not-allowed';
  const claseLinkTexto = 'font-medium text-[#2D6A6A] hover:text-[#1A3D3D] transition-colors';

  // Tipos de cuenta del registro (tarjetas grandes)
  const TIPOS_CUENTA = [
    { valor: 'profesional', label: 'Soy Profesional', sub: 'Veterinario/a que busca conectar y crecer.', Icono: Stethoscope, fondo: 'bg-[#EFF6FF]', color: 'text-[#2563EB]' },
    { valor: 'clinica', label: 'Soy una Clínica', sub: 'Institución que busca talento y visibilidad.', Icono: Hospital, fondo: 'bg-[#F5F3FF]', color: 'text-[#7C3AED]' },
    { valor: 'alumnx', label: 'Soy Estudiante', sub: 'Estudiante de veterinaria.', Icono: GraduationCap, fondo: 'bg-[#FFF1F2]', color: 'text-[#E11D48]' },
    // Proveedor: todavía no se crea cuenta; lleva a la cartilla de proveedores (lista de espera)
    { valor: 'proveedor', label: 'Proveedor o empresa', sub: 'Anotate en la lista de espera.', Icono: Store, fondo: 'bg-[#ECFDF5]', color: 'text-[#059669]', listaEspera: true },
  ];

  const irARegistro = () => { setView('register'); setAccountType(null); setErrorMsg(''); };
  const irALogin = () => { setView('login'); setAccountType(null); setErrorMsg(''); };

  // Lo de adentro de la caja (tarjetas, mail enviado o formulario): se arma una vez y se usa en las dos distribuciones
  const contenidoCaja = (
    <>
          {view === 'register' && !accountType ? (
            /* ── REGISTRO: elegir tipo de cuenta ── */
            <>
              {TIPOS_CUENTA.map(({ valor, label, sub, Icono, fondo, color, listaEspera }) => (
                <button
                  key={valor}
                  type="button"
                  onClick={() => {
                    if (listaEspera) { navigate('/cartilla-proveedores'); return; }
                    setAccountType(valor); setErrorMsg('');
                  }}
                  className={`pv-anima w-full flex items-center gap-3.5 p-3.5 rounded-2xl border-[1.5px] text-left transition-colors hover:border-[#2D6A6A] hover:bg-[#F7FAFA] active:scale-[0.99] ${listaEspera ? 'border-dashed border-[#D5E0E0]' : 'border-[#D5E0E0]'}`}
                >
                  <span className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${fondo}`}>
                    {/* Saltito suave al pasar el mouse o tocar la tarjeta (clases en index.css) */}
                    <Icono className={`w-[22px] h-[22px] ${color} pv-icono-salto`} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-['Montserrat'] font-bold text-[16px] text-[#1A3D3D]">
                      {label}
                      {listaEspera && (
                        <span className="font-['Inter'] font-semibold text-[15px] md:text-[14px] text-[#4A5757] bg-[#EEF2F2] rounded-lg px-2 py-0.5">Próximamente</span>
                      )}
                    </span>
                    <span className="block text-[16px] md:text-[14px] text-[#4A5757] leading-snug mt-0.5">{sub}</span>
                  </span>
                </button>
              ))}
            </>
          ) : view === 'recovery_sent' ? (
            /* ── RECUPERAR: mail enviado ── */
            <div className="flex flex-col items-center text-center gap-3 py-2">
              <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-green-500" />
              </div>
              <h2 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[18px]">¡Revisá tu bandeja!</h2>
              <p className="text-[#4A5757] text-[16px] md:text-[15px] leading-relaxed">Te enviamos un enlace de recuperación a <br /><strong className="text-[#1A3D3D] break-all">{formData.email}</strong></p>
              <button type="button" onClick={() => setView('login')} className={`${claseBotonPrincipal} mt-3`}>Volver a iniciar sesión</button>
            </div>
          ) : (
            /* ── FORMULARIO: iniciar sesión, crear cuenta o recuperar ── */
            <>
              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-100 rounded-xl flex items-start gap-2 animate-in fade-in" role="alert">
                  <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-px" />
                  <p className="text-red-700 text-[16px] md:text-[14px] font-semibold leading-snug">{errorMsg}</p>
                </div>
              )}
              {/* Si la contraseña estaba bien pero no cargaron sus datos, puede avisarnos con un toque */}
              {errorMsg === MENSAJE_FALLA_DATOS && (
                <BotonAvisarProblema lugar="ingreso" detalle={detalleError} />
              )}

              <form onSubmit={handleSubmit} className="flex flex-col gap-4 md:gap-3.5">
                <label className={claseEtiqueta}>
                  Correo electrónico
                  <input type="email" name="email" value={formData.email} onChange={handleChange} placeholder="tunombre@mail.com" autoComplete="email" {...ATRIBUTOS_CAMPO_LOGIN}
                    className={claseCampo} required />
                </label>

                {(view === 'login' || view === 'register') && (
                  <label className={claseEtiqueta}>
                    Contraseña
                    <span className="relative block">
                      <input type={showPassword ? 'text' : 'password'} name="password" value={formData.password} onChange={handleChange} placeholder="••••••••" autoComplete={view === 'register' ? 'new-password' : 'current-password'} {...ATRIBUTOS_CAMPO_LOGIN}
                        className={`${claseCampo} pr-12`} required />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} className="absolute inset-y-0 right-0 px-4 flex items-center text-[#9AA8A8] hover:text-[#2D6A6A] transition-colors">
                        {showPassword ? <Eye size={20} /> : <EyeOff size={20} />}
                      </button>
                    </span>
                  </label>
                )}

                {view === 'login' && (
                  <button type="button" onClick={() => setView('forgot_password')} className={`self-end -mt-1.5 text-[16px] md:text-[14px] ${claseLinkTexto}`}>
                    ¿Olvidaste tu contraseña?
                  </button>
                )}

                {view === 'register' && (
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aceptaTerminos}
                      onChange={(e) => { setAceptaTerminos(e.target.checked); if (errorMsg) setErrorMsg(''); }}
                      className="mt-0.5 w-5 h-5 shrink-0 accent-[#2D6A6A] cursor-pointer"
                    />
                    <span className="text-[16px] md:text-[14px] text-[#4A5757] leading-relaxed">
                      Acepto los{' '}
                      <a href="/terminos-y-condiciones" target="_blank" rel="noreferrer" className="font-bold text-[#2D6A6A] underline underline-offset-2 hover:text-[#1A3D3D]">Términos y Condiciones</a>
                      {' '}y la{' '}
                      <a href="/politica-de-privacidad" target="_blank" rel="noreferrer" className="font-bold text-[#2D6A6A] underline underline-offset-2 hover:text-[#1A3D3D]">Política de Privacidad</a>.
                    </span>
                  </label>
                )}

                <button aria-busy={isLoading} type="submit" disabled={isLoading} className={claseBotonPrincipal}>
                  {isLoading ? (
                    <><CirculoCarga className="w-5 h-5" /> Ingresando...</>
                  ) : (
                    <>
                      {view === 'login' && 'Ingresar a mi cuenta'}
                      {view === 'register' && 'Crear cuenta ahora'}
                      {view === 'forgot_password' && 'Enviar enlace'}
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </form>

              {(view === 'login' || view === 'register') && (
                <button type="button" onClick={entrarConGoogle} disabled={isLoading} aria-busy={isLoading}
                  className="w-full h-[54px] md:h-[52px] bg-white border border-[#D5E0E0] text-[#1A3D3D] font-semibold text-[16px] rounded-[14px] flex items-center justify-center gap-2.5 hover:border-[#2D6A6A] hover:bg-[#F7FAFA] transition-colors disabled:opacity-70 disabled:cursor-not-allowed">
                  {/* Logo de Google (los colores oficiales son obligatorios en este botón) */}
                  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
                    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
                    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
                    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
                  </svg>
                  {view === 'register' ? 'Registrarme con Google' : 'Entrar con Google'}
                </button>
              )}
            </>
          )}

    </>
  );

  return (
    <div className={`min-h-screen bg-[#F4F7F7] flex font-['Inter'] antialiased relative transition-opacity duration-500 ease-out ${visible ? 'opacity-100' : 'opacity-0'}`}>

      {/* Sin barra de arriba en el login (era lo que generaba scroll): el logo va en el panel oscuro
          o, donde el panel no se ve, arriba de la caja */}

      {/* PANEL PROMOCIONAL (PC) — igual que antes; en el registro se achica (y en pantallas medianas no aparece) para que entre la caja de dos columnas */}
      <div className={`hidden ${view === 'register' ? 'xl:flex xl:w-[38%] px-12' : 'md:flex md:w-[45%] lg:w-[50%] px-12 lg:px-20'} bg-[#1A3D3D] pt-8 pb-8 flex-col justify-between relative overflow-hidden`}>
        <div className="absolute top-[-20%] left-[-10%] w-[70%] h-[70%] bg-[#2D6A6A]/30 rounded-full blur-[120px] pointer-events-none"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-emerald-500/10 rounded-full blur-[120px] pointer-events-none"></div>
        <div className="relative z-10">
          {/* Logo en colores invertidos, link al inicio */}
          <Link to="/" aria-label="Ir al inicio de Portal Veterinario" className="inline-block font-['Montserrat'] font-extrabold text-[26px] tracking-[-0.5px] text-white whitespace-nowrap transition-opacity hover:opacity-80">
            Portal Veterinario<span className="text-[#4DB6AC]">.</span>
          </Link>
          <h2 className="mt-10 text-white font-['Montserrat'] font-extrabold text-4xl lg:text-5xl tracking-tight leading-[1.1] mb-6">
            Una plataforma <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#4DB6AC] to-[#2D6A6A]">pensada exclusivamente</span> <br />
            para la Veterinaria Argentina.
          </h2>
          <p className="text-white/70 text-[15px] lg:text-[16px] leading-relaxed max-w-[400px] mb-6">
            Unite a la primera cartilla diseñada exclusivamente para potenciar tu presencia, facilitar derivaciones y acceder a oportunidades laborales.
          </p>
        </div>
        <div className="relative z-10 mt-6">
          <p className="text-white/40 text-[15px] md:text-[12px] font-medium">© {new Date().getFullYear()} Portal Veterinario.</p>
        </div>
      </div>

      {/* LADO DERECHO (y todo el celu): fondo claro con burbujas difuminadas y una sola caja blanca.
          La caja queda centrada en la altura (con margen arriba y abajo). Sin scroll propio:
          si en una ventana muy baja no entra, empieza arriba y scrollea la página entera. */}
      <div className={`relative w-full ${view === 'register' ? 'md:w-full xl:w-[62%]' : 'md:w-[55%] lg:w-[50%]'} min-h-screen flex flex-col items-center justify-center py-6 md:py-5 px-6 md:px-8 overflow-hidden`}>
        {/* Burbujas: turquesa arriba a la derecha y naranja abajo a la izquierda */}
        <div className="fixed md:absolute top-[60px] md:top-[90px] -right-[90px] md:-right-[60px] w-[260px] h-[260px] md:w-[320px] md:h-[320px] rounded-full bg-[#4DB6AC]/30 md:bg-[#4DB6AC]/[0.28] blur-[60px] md:blur-[70px] pointer-events-none" aria-hidden="true" />
        <div className="fixed md:absolute bottom-[40px] md:-bottom-[80px] -left-[100px] md:left-[40px] w-[240px] h-[240px] md:w-[280px] md:h-[280px] rounded-full bg-[#FF9800]/[0.16] blur-[60px] md:blur-[70px] pointer-events-none" aria-hidden="true" />

        {/* Celu: fila de arriba con «Volver al inicio» (para que se vea que se puede salir) y el logo chico */}
        <div className="relative md:hidden w-full max-w-[360px] flex items-center justify-between gap-3 mb-4">
          <Link to="/" className="inline-flex items-center min-h-[44px] -ml-1 px-1 whitespace-nowrap text-[16px] font-semibold text-[#2D6A6A] hover:text-[#1A3D3D] transition-colors">
            ← Volver al inicio
          </Link>
          <Link to="/" aria-label="Ir al inicio de Portal Veterinario" className="max-[359px]:hidden inline-flex items-center min-h-[44px] font-['Montserrat'] font-extrabold text-[16px] tracking-[-0.5px] text-[#1A3D3D] whitespace-nowrap">
            Portal Veterinario<span className="text-[#2D6A6A]">.</span>
          </Link>
        </div>

        {/* PC/tablet en el registro (entre 768 y 1279 px, sin panel oscuro): logo oscuro arriba de la caja */}
        <Link to="/" aria-label="Ir al inicio de Portal Veterinario" className={`relative hidden ${view === 'register' ? 'md:block xl:hidden' : ''} mb-5 font-['Montserrat'] font-extrabold text-[22px] tracking-[-0.5px] text-[#1A3D3D] whitespace-nowrap transition-opacity hover:opacity-80`}>
          Portal Veterinario<span className="text-[#2D6A6A]">.</span>
        </Link>

        {/* LA CAJA: se ajusta al contenido (sin hueco abajo); en PC queda centrada en la altura */}
        <div className={`relative w-full max-w-[360px] ${view === 'register' ? 'md:max-w-[800px] md:py-6' : 'md:max-w-[460px] md:py-7'} bg-white rounded-[26px] md:rounded-[28px] shadow-[0_16px_40px_rgba(26,61,61,0.12)] md:shadow-[0_20px_50px_rgba(26,61,61,0.12)] px-5 py-8 md:px-10 flex flex-col gap-4 md:gap-3.5`}>

          {view === 'register' ? (
            /* ── REGISTRO: en el celu una sola columna; en PC dos columnas:
                  izquierda = tarjetas de tipo de cuenta (o el formulario de alta);
                  derecha = título, cupos, socio fundador y links ── */
            <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:grid-rows-[auto_1fr] md:gap-x-8 md:gap-y-4">
              <div className="md:col-start-1 md:row-start-1">
          {/* ── ENCABEZADO ── */}
          {view === 'login' ? (
            <div>
              <p className="text-[16px] md:text-[15px] text-[#4A5757] mb-1">Bienvenido/a a tu espacio exclusivo</p>
              <h1 className="font-['Montserrat'] font-extrabold text-[26px] md:text-[28px] text-[#1A3D3D] leading-tight">Iniciar sesión</h1>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <button type="button" onClick={handleBack} className={`self-start text-[16px] md:text-[15px] ${claseLinkTexto}`}>
                ← Volver
              </button>
              <h1 className="font-['Montserrat'] font-extrabold text-[24px] md:text-[26px] text-[#1A3D3D] leading-tight">
                {view === 'register' && !accountType && '¿Cómo querés sumarte?'}
                {view === 'register' && accountType && 'Crear mi cuenta'}
                {(view === 'forgot_password' || view === 'recovery_sent') && 'Recuperar contraseña'}
              </h1>
              {view === 'forgot_password' && (
                <p className="text-[16px] md:text-[15px] text-[#4A5757] leading-relaxed -mt-1">Ingresá tu correo y te enviaremos un enlace para restablecer tu contraseña.</p>
              )}
            </div>
          )}

              </div>
              <div className="flex flex-col gap-4 md:gap-3 md:col-start-1 md:row-start-2">
          {contenidoCaja}
              </div>
              <div className="flex flex-col gap-4 md:gap-3.5 md:col-start-2 md:row-start-1 md:row-span-2 md:self-center">
          {/* Barra de cupos de fundadores: solo en la pantalla de elegir tipo de cuenta */}
          {view === 'register' && !accountType && (
            <div className="bg-[#1A3D3D] rounded-2xl p-4 md:px-5 md:py-3.5 mt-1">
              <BarraCupos integrada legible etiqueta="Profesionales" color="#60A5FA" pie={null} />
              <BarraCupos
                integrada
                legible
                etiqueta="Clínicas"
                endpoint="/api/cupos-clinicas"
                limite={80}
                color="#A78BFA"
                textoQuedan="para ser clínica fundadora."
                textoAgotado="lugares de clínicas fundadoras ya fueron ocupados."
                pie={null}
              />
              <p className="text-[16px] md:text-[14px] text-white/70 leading-snug">
                Para las clínicas, después de esos lugares el acceso podrá ser por suscripción. <strong className="text-white font-black">¡Registrate ahora!</strong>
              </p>
              {/* Desplegable: qué es ser socio fundador (se ve como botón: ícono de info + flechita) */}
              <details className="group mt-3 md:mt-2">
                <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden flex w-full items-center gap-2.5 rounded-xl bg-white/10 hover:bg-white/[0.16] border border-white/30 px-3.5 py-3 text-[16px] md:text-[15px] font-semibold text-white transition-colors">
                  <Info className="w-5 h-5 shrink-0 text-[#4DB6AC]" aria-hidden="true" />
                  ¿Qué es ser socio fundador?
                  <ChevronDown className="w-5 h-5 ml-auto shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="mt-2.5 px-1 text-[16px] md:text-[15px] text-white/90 leading-relaxed">
                  Los primeros profesionales y clínicas que se suman al Portal son quienes arman el comienzo de la plataforma, y en su perfil aparece el sello «Socio fundador» o «Clínica fundadora». Las clínicas fundadoras, además, tienen su cuenta gratis para siempre.</p>
              </details>
            </div>
          )}

          {view === 'register' && (
            <>
              {!accountType && (
                /* Para quien duda antes de registrarse */
                <a href="/nosotras?seccion=como-funciona" target="_blank" rel="noopener noreferrer" className="text-center text-[16px] md:text-[14px] font-semibold text-[#2D6A6A] hover:text-[#1A3D3D] underline underline-offset-4">
                  ¿Cómo verificamos las cuentas?
                </a>
              )}
              <p className="mt-1 text-center text-[16px] md:text-[15px] text-[#4A5757]">
                ¿Ya tenés cuenta?{' '}
                <button type="button" onClick={irALogin} className="font-bold text-[#2D6A6A] hover:text-[#1A3D3D] transition-colors">Iniciá sesión</button>
              </p>
            </>
          )}

              </div>
            </div>
          ) : (
            <>
          {/* ── ENCABEZADO ── */}
          {view === 'login' ? (
            <div>
              <p className="text-[16px] md:text-[15px] text-[#4A5757] mb-1">Bienvenido/a a tu espacio exclusivo</p>
              <h1 className="font-['Montserrat'] font-extrabold text-[26px] md:text-[28px] text-[#1A3D3D] leading-tight">Iniciar sesión</h1>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <button type="button" onClick={handleBack} className={`self-start text-[16px] md:text-[15px] ${claseLinkTexto}`}>
                ← Volver
              </button>
              <h1 className="font-['Montserrat'] font-extrabold text-[24px] md:text-[26px] text-[#1A3D3D] leading-tight">
                {view === 'register' && !accountType && '¿Cómo querés sumarte?'}
                {view === 'register' && accountType && 'Crear mi cuenta'}
                {(view === 'forgot_password' || view === 'recovery_sent') && 'Recuperar contraseña'}
              </h1>
              {view === 'forgot_password' && (
                <p className="text-[16px] md:text-[15px] text-[#4A5757] leading-relaxed -mt-1">Ingresá tu correo y te enviaremos un enlace para restablecer tu contraseña.</p>
              )}
            </div>
          )}

          {contenidoCaja}
          {/* ── PIE DE LA CAJA ── */}
          {view === 'login' && (
            <>
              <div className="h-px bg-[#E6ECEC] my-1" aria-hidden="true" />
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <p className="text-[16px] md:text-[15px] text-[#4A5757] text-center md:text-left">¿Todavía no sos parte de la red?</p>
                <button
                  type="button"
                  data-metrica="registrarse"
                  onClick={irARegistro}
                  className="h-[52px] md:h-auto md:py-2.5 md:px-4 shrink-0 rounded-[14px] md:rounded-xl border-[1.5px] border-[#2D6A6A] font-['Montserrat'] font-bold text-[16px] md:text-[15px] text-[#2D6A6A] hover:bg-[#2D6A6A] hover:text-white transition-colors"
                >
                  Registrate
                </button>
              </div>
            </>
          )}

            </>
          )}

        </div>
      </div>
    </div>
  );
}
