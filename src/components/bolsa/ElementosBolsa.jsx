import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { X, Check, Lock, Search, ChevronDown, AlertTriangle, Info, Share2, Copy } from 'lucide-react';
import { GRUPOS_AREAS } from '../../data/bolsaOpciones';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { generarImagenOferta, generarImagenDisponible, textoParaCompartir, linkDisponibles, marcarVieneDeBolsa, PARAM_DESPUES_BOLSA, rutaCuestionario } from '../../utils/bolsa';
import { usuarioDeInstagram } from '../editor/EditorComponents';



import CirculoCarga from '../CirculoCarga';
import AvisoCampo from '../AvisoCampo';
import { irAlCampo } from '../../utils/irAlCampo';
import { coincideBusqueda } from '../../utils/busquedaTolerante';
// Pills para elegir una o varias opciones
export function SelectorPills({ opciones, seleccion, onCambio, multiple = true, maximo = null, deshabilitado = false }) {
  const lista = opciones.map((o) => (typeof o === 'string' ? { id: o, label: o } : o));
  const elegidas = multiple ? (seleccion || []) : [seleccion];

  const tocar = (id) => {
    if (deshabilitado) return;
    if (!multiple) { onCambio(id); return; }
    if (elegidas.includes(id)) { onCambio(elegidas.filter((x) => x !== id)); return; }
    if (maximo && elegidas.length >= maximo) return;
    onCambio([...elegidas, id]);
  };

  return (
    <div className="flex flex-wrap gap-2 pt-1">
      {lista.map((o) => {
        const activa = elegidas.includes(o.id);
        const bloqueada = deshabilitado || (multiple && maximo && !activa && elegidas.length >= maximo);
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => tocar(o.id)}
            aria-pressed={activa}
            disabled={bloqueada}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[15px] md:text-[13px] font-semibold border shadow-sm transition-all duration-300 ease-in-out ${
              activa
                ? 'bg-[#2D6A6A]/10 border-[#2D6A6A] text-[#1A3D3D]'
                : bloqueada
                  ? 'bg-white border-gray-100 text-gray-300 cursor-not-allowed shadow-none'
                  : 'bg-white border-gray-200 text-[#1A3D3D] hover:border-[#2D6A6A]/60 hover:-translate-y-0.5'
            }`}
          >
            {activa && <Check className="w-3.5 h-3.5 text-[#2D6A6A]" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// Título de cada bloque de los formularios. "campo" sirve para que, si falta completarlo, la página baje hasta acá.
export function CampoBolsa({ titulo, requerido, ayuda, error, campo, children }) {
  return (
    <div className="mb-8 scroll-mt-28" data-campo={campo || undefined}>
      <p className="text-[16px] md:text-[17px] font-bold text-[#1A3D3D] mb-1 font-['Montserrat']">
        {titulo} {requerido && <span className="text-red-500">*</span>}
      </p>
      {ayuda && <p className="text-[15px] md:text-[14px] text-[#666666] mb-3 leading-relaxed">{ayuda}</p>}
      {!ayuda && <div className="mb-3" />}
      {children}
      <AvisoCampo mensaje={error} className="mt-3" />
    </div>
  );
}

// Baja la página hasta el primer campo con error (los campos se marcan con "campo" en CampoBolsa)
export const irAlPrimerError = (orden, errores) => {
  const primero = orden.find((c) => errores[c]);
  // Mismo comportamiento que en los onboardings: desliza, marca el campo y le pone el foco
  requestAnimationFrame(() => irAlCampo(primero ? `[data-campo="${primero}"]` : ''));
};

// Fondo oscuro con la ventana encima. Se dibuja directo en <body> para que nada (menú, footer) le pase por arriba,
// y mientras está abierta la página de atrás no se mueve.
export function VentanaBolsa({ abierta, onCerrar, children, ancho = 'max-w-lg' }) {
  useEffect(() => {
    if (!abierta) return undefined;
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const conEscape = (e) => { if (e.key === 'Escape') onCerrar?.(); };
    window.addEventListener('keydown', conEscape);
    return () => {
      document.body.style.overflow = antes;
      window.removeEventListener('keydown', conEscape);
    };
  }, [abierta, onCerrar]);

  if (!abierta) return null;
  return createPortal(
    <div className="fixed inset-0 z-[300] bg-[#1A3D3D]/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-6 animate-in fade-in duration-200" onClick={onCerrar}>
      <div
        className={`bg-white w-full ${ancho} rounded-t-[28px] sm:rounded-[28px] p-6 md:p-8 shadow-2xl relative max-h-[90vh] overflow-y-auto overscroll-contain font-['Inter']`}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#F4F7F7] text-[#666666] hover:text-[#1A3D3D] hover:bg-gray-200 flex items-center justify-center transition-colors">
          <X className="w-4 h-4" />
        </button>
        {children}
      </div>
    </div>,
    document.body
  );
}

// Cartel de confirmación con el diseño del Portal (reemplaza al cartel gris del navegador)
export function VentanaConfirmar({ abierta, titulo, texto, textoBoton = 'Confirmar', peligro = false, trabajando = false, error = '', onConfirmar, onCerrar }) {
  return (
    <VentanaBolsa abierta={abierta} onCerrar={trabajando ? () => {} : onCerrar} ancho="max-w-md">
      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${peligro ? 'bg-red-50 text-red-600' : 'bg-[#2D6A6A]/10 text-[#2D6A6A]'}`}>
        <AlertTriangle className="w-6 h-6" />
      </div>
      <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[20px] leading-tight mb-2 pr-10">{titulo}</h3>
      {texto && <p className="text-[15px] md:text-[14px] text-[#666666] leading-relaxed mb-6">{texto}</p>}
      {error && <p className="text-[15px] md:text-[13px] font-semibold text-red-600 mb-4">{error}</p>}
      <div className="flex flex-col-reverse sm:flex-row gap-2">
        <button type="button" onClick={onCerrar} disabled={trabajando} className="flex-1 bg-[#F4F7F7] hover:bg-gray-200 text-[#1A3D3D] py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold transition-colors">
          Cancelar
        </button>
        <button aria-busy={trabajando} type="button" onClick={onConfirmar} disabled={trabajando} className={`flex-1 py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold text-white flex items-center justify-center gap-2 transition-colors disabled:opacity-70 ${peligro ? 'bg-red-600 hover:bg-red-700' : 'bg-[#2D6A6A] hover:bg-[#1A3D3D]'}`}>
          {trabajando && <CirculoCarga className="w-4 h-4" />} {textoBoton}
        </button>
      </div>
    </VentanaBolsa>
  );
}

const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Elegir especialidades sin un scroll eterno: buscador + sugeridas (las del perfil) + grupos desplegables
export function SelectorAreas({ seleccion = [], onCambio, maximo = null, sugeridas = [], deshabilitado = false, textoDeshabilitado = '' }) {
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(null);
  const lleno = !!maximo && seleccion.length >= maximo;

  const tocar = (area) => {
    if (deshabilitado) return;
    if (seleccion.includes(area)) { onCambio(seleccion.filter((a) => a !== area)); return; }
    if (lleno) return;
    onCambio([...seleccion, area]);
  };

  const resultados = useMemo(() => {
    const q = normalizar(texto);
    if (!q) return [];
    return GRUPOS_AREAS.flatMap((g) => g.opciones.filter((o) => coincideBusqueda(q, o) || coincideBusqueda(q, g.grupo)));
  }, [texto]);

  if (deshabilitado) {
    return <p className="bg-[#F4F7F7] rounded-2xl px-4 py-3 text-[15px] md:text-[14px] text-[#666666]">{textoDeshabilitado || 'Para este puesto no hace falta elegir especialidades.'}</p>;
  }

  const pill = (area) => {
    const activa = seleccion.includes(area);
    const bloqueada = !activa && lleno;
    return (
      <button
        key={area}
        type="button"
        onClick={() => tocar(area)}
        disabled={bloqueada}
        aria-pressed={activa}
        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[15px] md:text-[13px] font-semibold border shadow-sm transition-all duration-300 ease-in-out ${
          activa ? 'bg-[#2D6A6A]/10 border-[#2D6A6A] text-[#1A3D3D]'
            : bloqueada ? 'bg-white border-gray-100 text-gray-300 cursor-not-allowed shadow-none'
              : 'bg-white border-gray-200 text-[#1A3D3D] hover:border-[#2D6A6A]/60 hover:-translate-y-0.5'
        }`}
      >
        {activa && <Check className="w-3.5 h-3.5 text-[#2D6A6A]" />}
        {area}
      </button>
    );
  };

  const sugeridasLimpias = [...new Set(sugeridas)].filter(Boolean);

  return (
    <div className="flex flex-col gap-4">
      {/* Las elegidas, arriba y a la vista */}
      {seleccion.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {seleccion.map((a) => (
            <span key={a} className="inline-flex items-center gap-1.5 bg-[#2D6A6A] text-white rounded-full pl-4 pr-2 py-2 text-[15px] md:text-[13px] font-semibold">
              {a}
              <button type="button" onClick={() => tocar(a)} aria-label={`Quitar ${a}`} className="w-5 h-5 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center"><X className="w-3 h-3" /></button>
            </span>
          ))}
        </div>
      )}
   
      {sugeridasLimpias.length > 0 && (
        <div>
          <p className="text-[15px] md:text-[13px] font-bold text-[#666666] mb-2">De tu perfil</p>
          <div className="flex flex-wrap gap-2 pt-1">{sugeridasLimpias.map(pill)}</div>
        </div>
      )}

      {/* Buscador */}
      <div className="relative flex items-center bg-[#F4F7F7] border border-transparent focus-within:border-[#2D6A6A] rounded-2xl px-4 py-3 transition-all">
        <Search className="w-4 h-4 text-[#666666] shrink-0" />
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Buscá una especialidad. Ej: ecografía, felinos, cirugía"
          className="w-full bg-transparent pl-3 text-[15px] text-[#1A3D3D] focus:outline-none placeholder:text-gray-400"
        />
        {texto && <button type="button" onClick={() => setTexto('')} aria-label="Borrar búsqueda"><X className="w-4 h-4 text-gray-400" /></button>}
      </div>

      {/* Aviso: aparece pegado al buscador cuando ya elegiste el máximo */}
      {lleno && (
        <div className="flex items-start gap-2.5 bg-[#2D6A6A]/10 text-[#1A3D3D] rounded-2xl px-4 py-3">
          <Info className="w-4 h-4 text-[#2D6A6A] shrink-0 mt-0.5" />
          <p className="text-[15px] md:text-[13px] leading-relaxed">
            Llegaste al máximo de {maximo} especialidades. Las que están en gris no se pueden sumar: sacá una de las elegidas (tocando la X) para elegir otra.
          </p>
        </div>
      )}

      {texto.trim() ? (
        resultados.length > 0
          ? <div className="flex flex-wrap gap-2 pt-1">{resultados.map(pill)}</div>
          : <p className="text-[15px] md:text-[14px] text-[#666666]">No encontramos «{texto.trim()}». Probá con otra palabra o buscala en la lista.</p>
      ) : (
        /* Grupos desplegables: se abre uno a la vez */
        <div className="border border-gray-100 rounded-2xl divide-y divide-gray-100 overflow-hidden">
          {GRUPOS_AREAS.map((g) => {
            const elegidasGrupo = seleccion.filter((a) => g.opciones.includes(a)).length;
            const estaAbierto = abierto === g.id;
            return (
              <div key={g.id}>
                <button type="button" onClick={() => setAbierto(estaAbierto ? null : g.id)} className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors ${estaAbierto ? 'bg-[#F4F7F7]' : 'bg-white hover:bg-[#F4F7F7]/60'}`}>
                  <span className="text-[15px] md:text-[14px] font-semibold text-[#1A3D3D]">
                    {g.grupo}
                    {elegidasGrupo > 0 && <span className="ml-2 bg-[#2D6A6A] text-white text-[15px] md:text-[11px] font-bold px-2 py-0.5 rounded-full">{elegidasGrupo}</span>}
                  </span>
                  <ChevronDown className={`w-4 h-4 text-[#666666] shrink-0 transition-transform ${estaAbierto ? 'rotate-180' : ''}`} />
                </button>
                {estaAbierto && <div className="flex flex-wrap gap-2 px-4 pb-4 pt-2 bg-[#F4F7F7]">{g.opciones.map(pill)}</div>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Cartel para quien no inició sesión (o no puede hacer esa acción)
export function CartelRegistro({ abierto, onCerrar, motivo = 'publicar' }) {
  const navigate = useNavigate();
  const textos = {
    publicar: 'Para publicar en la Bolsa de Trabajo tenés que tener tu perfil en el Portal.',
    contacto: 'El contacto de cada publicación lo ven solo los profesionales, estudiantes y clínicas registrados.',
    postular: 'Para postularte necesitás tu perfil en el Portal. Lo usás también como currículum.'
  };
  // Si vino a publicar, lo recordamos: al terminar el registro (o al iniciar sesión) vuelve a la Bolsa
  const irALogin = (registro) => {
    const vieneAPublicar = motivo === 'publicar';
    if (vieneAPublicar) marcarVieneDeBolsa();
    navigate(vieneAPublicar ? `/login?${PARAM_DESPUES_BOLSA}` : '/login', registro ? { state: { registro: true } } : undefined);
  };
  return (
    <VentanaBolsa abierta={abierto} onCerrar={onCerrar} ancho="max-w-md">
      <div className="w-12 h-12 rounded-2xl bg-[#2D6A6A]/10 text-[#2D6A6A] flex items-center justify-center mb-4">
        <Lock className="w-6 h-6" />
      </div>
      <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[22px] leading-tight mb-2">Creá tu perfil en 5 minutos</h3>
      <p className="text-[15px] md:text-[14px] text-[#666666] leading-relaxed mb-6">{textos[motivo] || textos.publicar} Es gratis.</p>
      <button data-metrica="registrarse" type="button" onClick={() => irALogin(true)} className="w-full bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold transition-colors mb-2">
        Crear mi perfil
      </button>
      <button data-metrica="ingresar" type="button" onClick={() => irALogin(false)} className="w-full bg-[#F4F7F7] hover:bg-gray-200 text-[#1A3D3D] py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold transition-colors">
        Ya tengo cuenta
      </button>
    </VentanaBolsa>
  );
}

// Cartel para cuentas registradas que todavía no están verificadas
export function CartelVerificacion({ abierto, onCerrar }) {
  const navigate = useNavigate();
  return (
    <VentanaBolsa abierta={abierto} onCerrar={onCerrar} ancho="max-w-md">
      <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[22px] leading-tight mb-2 pr-10">Tu cuenta está en revisión</h3>
      <p className="text-[15px] md:text-[14px] text-[#666666] leading-relaxed mb-6">
        Publicar en la Bolsa de Trabajo ya podés: tu publicación queda en espera y sale sola apenas verifiquemos tu cuenta (la matrícula, o el comprobante de cursada si sos estudiante). Lo que sí espera la verificación es postularte a las ofertas. Mientras tanto podés seguir armando tu perfil.
      </p>
      <button type="button" onClick={() => navigate('/ecosistema')} className="w-full bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold transition-colors">
        Ir a mi cuenta
      </button>
    </VentanaBolsa>
  );
}
// Cartel para quien tiene sesión pero todavía no terminó su cuestionario de alta.
// El botón lo lleva al cuestionario (retoma donde quedó) y, al terminar, vuelve a la Bolsa.
export function CartelTerminarPerfil({ abierto, onCerrar, rol }) {
  const navigate = useNavigate();
  const irAlCuestionario = () => {
    marcarVieneDeBolsa();
    navigate(`${rutaCuestionario(rol)}?${PARAM_DESPUES_BOLSA}`);
  };
  return (
    <VentanaBolsa abierta={abierto} onCerrar={onCerrar} ancho="max-w-md">
      <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[22px] leading-tight mb-2 pr-10">Primero terminá tu perfil</h3>
      <p className="text-[15px] md:text-[14px] text-[#666666] leading-relaxed mb-6">
        Con eso verificamos tu cuenta y tu publicación sale sola. Seguís desde donde quedaste.
      </p>
      <button type="button" onClick={irAlCuestionario} className="w-full bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold transition-colors">
        Terminar mi perfil
      </button>
    </VentanaBolsa>
  );
}

// Botón «Compartir» de una oferta: arma la imagen y abre el menú de compartir.
// Si el navegador no lo permite, muestra la imagen con botones para copiarla.
// Con "disponible" (en vez de "oferta") arma la imagen de un profesional disponible.
// Con "mostrarArroba" (panel admin) aparece siempre, al lado, el botón para copiar el @ de Instagram.
export function BotonImagenOferta({ oferta, disponible = null, mostrarArroba = false }) {
  const generar = (opciones) => (disponible ? generarImagenDisponible(disponible, opciones) : generarImagenOferta(oferta, opciones));
  const linkParaCopiar = () => (disponible ? linkDisponibles() : textoParaCompartir(oferta));
  const [trabajando, setTrabajando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [vista, setVista] = useState(null); // { url, blob }
  const [copiado, setCopiado] = useState('');
  const [instagram, setInstagram] = useState(''); // usuario de Instagram de la clínica o del profesional (para etiquetarlo)
  // En el panel admin buscamos el @ apenas aparece el botón: 'buscando' | 'listo'
  const [estadoArroba, setEstadoArroba] = useState(mostrarArroba ? 'buscando' : 'listo');

  // Busca el Instagram en el perfil de quien publicó (clínica, profesional o estudiante)
  const buscarInstagram = async () => {
    const uid = disponible ? disponible.creadorId : oferta?.creadorId;
    if (!uid) return '';
    const coleccion = !disponible ? 'clinicas' : (disponible.puesto === 'asistente' ? 'alumnos' : 'profesionales');
    try {
      const snap = await getDoc(doc(db, coleccion, uid));
      const datos = snap.exists() ? snap.data() : {};
      return usuarioDeInstagram(datos?.redes?.instagram || datos?.instagram || '');
    } catch {
      return '';
    }
  };

  // Panel admin: buscamos el Instagram de entrada, así "Copiar @" está a mano sin tener que compartir antes
  const uidCreador = disponible ? disponible.creadorId : oferta?.creadorId;
  useEffect(() => {
    if (!mostrarArroba) return undefined;
    let cancelado = false;
    buscarInstagram().then((usuario) => {
      if (cancelado) return;
      setInstagram(usuario);
      setEstadoArroba('listo');
    });
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mostrarArroba, uidCreador]);

  const avisar = (texto) => {
    setMensaje(texto);
    setTimeout(() => setMensaje(''), 4000);
  };

  const compartir = async () => {
    setTrabajando(true);
    setMensaje('');
    const texto = linkParaCopiar();
    let textoCopiado = false;
    try { await navigator.clipboard.writeText(texto); textoCopiado = true; } catch { textoCopiado = false; }
    try {
      const usuarioIG = await buscarInstagram();
      setInstagram(usuarioIG);
      const blob = await generar({ instagram: usuarioIG });
      const archivo = new File([blob], disponible ? 'disponible.png' : 'oferta.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
        try {
          await navigator.share({ files: [archivo] });
          avisar(textoCopiado ? 'Listo. El link quedó copiado' : 'Listo');
          return;
        } catch (e) {
          if (e?.name === 'AbortError') return; // cerró el menú de compartir
        }
      }
      setVista({ url: URL.createObjectURL(blob), blob });
    } catch (e) {
      console.error('Error generando la imagen:', e);
      avisar('No pudimos generar la imagen');
    } finally {
      setTrabajando(false);
    }
  };

  const cerrarVista = () => {
    if (vista?.url) URL.revokeObjectURL(vista.url);
    setVista(null);
    setCopiado('');
  };

  const copiarImagen = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': vista.blob })]);
      setCopiado('imagen');
    } catch (e) {
      console.error('No se pudo copiar la imagen:', e);
      setCopiado('error');
    }
  };

  const copiarInstagram = async () => {
    try {
      await navigator.clipboard.writeText(`@${instagram}`);
      setCopiado('instagram');
    } catch (e) {
      console.error('No se pudo copiar el Instagram:', e);
      setCopiado('error');
    }
  };

  const copiarTexto = async () => {
    try {
      await navigator.clipboard.writeText(linkParaCopiar());
      setCopiado('texto');
    } catch (e) {
      console.error('No se pudo copiar el texto:', e);
      setCopiado('error');
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button data-metrica="compartir" aria-busy={trabajando} type="button" onClick={compartir} disabled={trabajando} className="inline-flex items-center gap-1.5 bg-[#F4F7F7] hover:bg-gray-200 text-[#1A3D3D] rounded-xl px-3.5 py-2 text-[15px] md:text-[13px] font-semibold transition-colors disabled:opacity-60">
        {trabajando ? <CirculoCarga className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5 text-[#2D6A6A]" />} Compartir
      </button>
      {mensaje && <span className="text-[15px] md:text-[12px] font-semibold text-[#2D6A6A]">{mensaje}</span>}
      {/* En el celu la ventana no se abre: dejamos a mano el botón para copiar el @ de la clínica */}
      {instagram && (mostrarArroba || !vista) && (
        <button type="button" onClick={copiarInstagram} className="inline-flex items-center gap-1.5 bg-[#F4F7F7] hover:bg-gray-200 text-[#1A3D3D] rounded-xl px-3.5 py-2 text-[15px] md:text-[13px] font-semibold transition-colors">
          {copiado === 'instagram' ? <Check className="w-3.5 h-3.5 text-[#2D6A6A]" /> : <Copy className="w-3.5 h-3.5 text-[#2D6A6A]" />} {copiado === 'instagram' ? 'Copiado' : `Copiar @${instagram}`}
        </button>
      )}
      {/* Panel admin: si no cargó Instagram, lo decimos en vez de esconder el botón */}
      {mostrarArroba && !instagram && (
        <span className="inline-flex items-center gap-1.5 bg-[#F4F7F7] text-gray-400 rounded-xl px-3.5 py-2 text-[15px] md:text-[13px] font-semibold">
          {estadoArroba === 'buscando' ? <CirculoCarga className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {estadoArroba === 'buscando' ? 'Buscando @' : 'Sin Instagram'}
        </span>
      )}

      <VentanaBolsa abierta={!!vista} onCerrar={cerrarVista} ancho="max-w-md">
        <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[20px] leading-tight mb-4 pr-10">Imagen para compartir</h3>
        {vista && <img src={vista.url} alt="Imagen de la oferta" className="w-full rounded-2xl border border-gray-100 mb-4" />}
        <div className="flex flex-col gap-2">
          <button type="button" onClick={copiarImagen} className="w-full inline-flex items-center justify-center gap-2 bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold transition-colors">
            <Copy className="w-4 h-4" /> Copiar imagen
          </button>
          <button type="button" onClick={copiarTexto} className="w-full inline-flex items-center justify-center gap-2 bg-[#F4F7F7] hover:bg-gray-200 text-[#1A3D3D] py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold transition-colors">
            <Copy className="w-4 h-4" /> Copiar link
          </button>
          {instagram && (
            <button type="button" onClick={copiarInstagram} className="w-full inline-flex items-center justify-center gap-2 bg-[#F4F7F7] hover:bg-gray-200 text-[#1A3D3D] py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold transition-colors">
              <Copy className="w-4 h-4" /> Copiar @{instagram}
            </button>
          )}
        </div>
        <p className="text-[15px] md:text-[13px] text-[#666666] mt-3 leading-relaxed">
          {copiado === 'imagen' && 'Imagen copiada: pegala en la historia. Después copiá el link.'}
          {copiado === 'texto' && 'Link copiado: pegalo como sticker en la historia.'}
          {copiado === 'instagram' && 'Usuario copiado: pegalo en la historia para etiquetar a la clínica.'}
          {copiado === 'error' && 'No pudimos copiar. Probá con otro navegador.'}
          {!copiado && 'Copiá la imagen y pegala en la historia; después copiá el link y pegalo como sticker.'}
        </p>
      </VentanaBolsa>
    </div>
  );
}