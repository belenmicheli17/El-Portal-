import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { armarLinkWhatsapp } from '../../utils/whatsapp';
import { opcionesConAnimales } from '../../utils/animales';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { useMedirContactos, useContarApertura } from '../../utils/medicion';
import { CartelSensible, FotoGrandeSensible } from '../../components/FotoSensible';
import { BLUR_SENSIBLE, CLASE_VELO } from '../../utils/fotoSensible';
import CompartirPerfil, { BotonCompartirPerfil, BotonCompartirLink, armarLinkPerfil } from '../../components/CompartirPerfil';
import { ServicioExplicable, AvisoPresionar } from '../../components/editor/EditorComponents';
import {
  ChevronLeft, ChevronRight, ChevronDown, MapPin, Phone, Mail, Globe,
  Clock, Star, AlertTriangle, Building2, Instagram, Facebook, Users,
  Award, X, MessageCircle, Home, Linkedin
} from 'lucide-react';

import CirculoCarga from '../../components/CirculoCarga';
// Pasos de urgencia que se muestran si la clínica activó la guardia pero no personalizó los suyos
const URGENCIAS_FALLBACK = [
  { id: 1, paso: '01', titulo: 'Mantené la calma', desc: 'Asegurá a tu mascota y evitá movimientos bruscos.' },
  { id: 2, paso: '02', titulo: 'Llamá o escribí', desc: 'Avisanos que estás en camino para preparar la sala.' },
  { id: 3, paso: '03', titulo: 'Transporte seguro', desc: 'Usá una transportadora o manta rígida si hay fracturas.' },
  { id: 4, paso: '04', titulo: 'Traé historial', desc: 'Si toma medicación o tiene estudios previos, traelos con vos.' }
];

// Estilos de las etiquetas de arriba (guardia, fundadora)
const ETIQUETA = 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[15px] md:text-[11px] font-extrabold uppercase tracking-[0.08em]';

// Carrusel horizontal reutilizable (galería, equipo, casos)
const CARRUSEL = 'flex gap-3 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1 lg:mx-0 lg:px-0 snap-x snap-mandatory scroll-px-5 lg:scroll-px-0';

// ==========================================
// CARRUSEL CON FLECHITAS (las flechas aparecen en PC solo si hay más para ver)
// ==========================================
function Carrusel({ children }) {
  const ref = useRef(null);
  const [hayIzquierda, setHayIzquierda] = useState(false);
  const [hayDerecha, setHayDerecha] = useState(false);

  // Mide si queda contenido a cada lado para mostrar o esconder cada flecha
  const medir = () => {
    const el = ref.current;
    if (!el) return;
    setHayIzquierda(el.scrollLeft > 4);
    setHayDerecha(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  });

  const mover = (direccion) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: direccion * el.clientWidth * 0.9, behavior: 'smooth' });
  };

  const claseFlecha = 'hidden lg:flex absolute top-1/2 -translate-y-1/2 z-10 w-11 h-11 bg-white border border-gray-200 rounded-full shadow-md items-center justify-center text-[#1A3D3D] hover:border-[#4DB6AC] hover:text-[#4DB6AC] transition-all';

  return (
    <div className="relative">
      {hayIzquierda && (
        <button type="button" onClick={() => mover(-1)} aria-label="Ver anteriores" className={`${claseFlecha} -left-5`}>
          <ChevronLeft className="w-5 h-5" />
        </button>
      )}
      <div ref={ref} onScroll={medir} className={CARRUSEL}>
        {children}
      </div>
      {hayDerecha && (
        <button type="button" onClick={() => mover(1)} aria-label="Ver siguientes" className={`${claseFlecha} -right-5`}>
          <ChevronRight className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}

// ==========================================
// VISOR DE FOTOS A PANTALLA COMPLETA
// ==========================================
function VisorFotos({ visor, setVisor }) {
  if (!visor) return null;
  const { fotos, indice } = visor;
  const hayVarias = fotos.length > 1;

  const mover = (paso) => {
    setVisor({ ...visor, indice: (indice + paso + fotos.length) % fotos.length });
  };

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[500] flex items-center justify-center p-4"
      onClick={() => setVisor(null)}
    >
      <div className="relative max-w-3xl w-full" onClick={(e) => e.stopPropagation()}>
        <button
          onClick={() => setVisor(null)}
          aria-label="Cerrar"
          className="absolute -top-3 -right-3 w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-lg z-10"
        >
          <X className="w-5 h-5 text-[#1A3D3D]" />
        </button>
        <FotoGrandeSensible
          key={indice}
          src={fotos[indice]}
          alt=""
          sensible={visor.sensibles?.[indice]}
          yaRevelada={visor.revelada === indice}
          className="w-full max-h-[80vh] object-contain rounded-2xl"
        />
        {hayVarias && (
          <>
            <button onClick={() => mover(-1)} aria-label="Anterior" className="absolute left-2 top-1/2 -translate-y-1/2 w-11 h-11 bg-white/90 rounded-full flex items-center justify-center shadow-md">
              <ChevronLeft className="w-5 h-5 text-[#1A3D3D]" />
            </button>
            <button onClick={() => mover(1)} aria-label="Siguiente" className="absolute right-2 top-1/2 -translate-y-1/2 w-11 h-11 bg-white/90 rounded-full flex items-center justify-center shadow-md">
              <ChevronRight className="w-5 h-5 text-[#1A3D3D]" />
            </button>
            <p className="text-center text-white/80 text-[15px] md:text-xs font-bold mt-3">{indice + 1} / {fotos.length}</p>
          </>
        )}
      </div>
    </div>
  );
}

// ==========================================
// FOTO CON DESENFOQUE SI ES SENSIBLE
// ==========================================
function FotoSensible({ src, sensible, alt, className, onAbrir }) {
  const [revelada, setRevelada] = useState(false);
  const oculta = sensible && !revelada;

  return (
    <button
      type="button"
      onClick={() => (oculta ? setRevelada(true) : onAbrir())}
      className={`relative block overflow-hidden ${className}`}
    >
      <img src={src} alt={alt} className={`w-full h-full object-cover transition-all duration-300 ${oculta ? BLUR_SENSIBLE : ''}`} />
      {oculta && (
        <span className={CLASE_VELO}>
          <CartelSensible />
        </span>
      )}
    </button>
  );
}

function CasoModal({ caso, casos, onCambiar, onCerrar }) {
  const [fotoIdx, setFotoIdx] = useState(0);
  const [revelada, setRevelada] = useState(false);

  // Al cambiar de caso volvemos a la primera foto y la foto sensible vuelve a taparse
  useEffect(() => {
    setFotoIdx(0);
    setRevelada(false);
  }, [caso]);

  // Descargamos todas las fotos del caso apenas se abre, así al pasar de una a otra ya están listas
  useEffect(() => {
    if (!caso || !Array.isArray(caso.fotos)) return;
    caso.fotos.forEach((url) => {
      const img = new Image();
      img.src = url;
    });
  }, [caso]);

  if (!caso) return null;

  const fotos = Array.isArray(caso.fotos) ? caso.fotos : [];
  const hayFotos = fotos.length > 0;
  const oculta = caso.esSensible && !revelada;
  const casoIdx = Math.max(0, casos.indexOf(caso));
  const irACaso = (paso) => onCambiar(casos[(casoIdx + paso + casos.length) % casos.length]);
  const pasarFoto = (paso) => setFotoIdx((fotoIdx + paso + fotos.length) % fotos.length);

  return (
    <div
      className="fixed inset-0 z-[9999] bg-[#1A3D3D]/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-8"
      onClick={onCerrar}
    >
      <div
        className="relative bg-white w-full max-w-5xl max-h-[90vh] md:h-[85vh] rounded-[32px] md:rounded-[40px] overflow-hidden shadow-2xl flex flex-col md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {/* FOTOS: arriba en celular, a la izquierda en PC */}
        {hayFotos && (
          <div className="relative h-[42vh] md:h-auto md:w-1/2 shrink-0 bg-black overflow-hidden">
            <img
              src={fotos[fotoIdx] || fotos[0]}
              alt={caso.patologia || caso.nombre || 'Caso clínico'}
              className={`w-full h-full object-cover transition-all duration-300 ${oculta ? BLUR_SENSIBLE : ''}`}
            />

            {oculta && (
              <button
                type="button"
                onClick={() => setRevelada(true)}
                className={CLASE_VELO}
              >
                <CartelSensible grande />
              </button>
            )}

            {fotos.length > 1 && !oculta && (
              <>
                <button type="button" onClick={() => pasarFoto(-1)} aria-label="Foto anterior" className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/85 rounded-full flex items-center justify-center shadow-md hover:bg-white transition-all">
                  <ChevronLeft className="w-5 h-5 text-[#1A3D3D]" />
                </button>
                <button type="button" onClick={() => pasarFoto(1)} aria-label="Foto siguiente" className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/85 rounded-full flex items-center justify-center shadow-md hover:bg-white transition-all">
                  <ChevronRight className="w-5 h-5 text-[#1A3D3D]" />
                </button>
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
                  {fotos.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setFotoIdx(i)}
                      aria-label={`Ir a la foto ${i + 1}`}
                      className={`rounded-full transition-all ${i === fotoIdx ? 'w-4 h-2 bg-white' : 'w-2 h-2 bg-white/50'}`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* TEXTO: abajo en celular, a la derecha en PC */}
        <div className={`${hayFotos ? 'md:w-1/2' : 'w-full'} flex-1 min-h-0 bg-[#F4F7F7] overflow-y-auto p-6 md:p-10`}>
          {caso.patologia && (
            <span className="inline-block bg-[#2D6A6A]/10 text-[#2D6A6A] text-[15px] md:text-[11px] font-bold px-3 py-1.5 rounded-full uppercase tracking-[0.08em] md:tracking-widest">{caso.patologia}</span>
          )}
          {caso.nombre && (
            <h3 className="text-[22px] md:text-[26px] font-black font-['Montserrat'] text-[#1A3D3D] mt-3 mb-2 leading-tight uppercase pr-10">{caso.nombre}</h3>
          )}
          <div className="w-10 h-[2px] bg-[#2D6A6A] rounded-full mb-4"></div>
          {caso.desc && (
            <>
              <h4 className="text-[15px] md:text-[11px] font-bold text-gray-400 uppercase tracking-[0.08em] md:tracking-widest mb-2">Relato del caso</h4>
              <p className="text-[15px] text-[#666666] leading-relaxed font-medium whitespace-pre-wrap">{caso.desc}</p>
            </>
          )}

          {casos.length > 1 && (
            <div className="flex items-center justify-between mt-8 pt-4 border-t border-gray-200">
              <button type="button" onClick={() => irACaso(-1)} className="flex items-center gap-1.5 text-[15px] md:text-[11px] font-bold text-gray-400 uppercase tracking-[0.08em] md:tracking-widest hover:text-[#2D6A6A] transition-colors">
                <ChevronLeft className="w-4 h-4" /> Anterior
              </button>
              <span className="text-[15px] md:text-[11px] font-bold text-gray-400">{casoIdx + 1} / {casos.length}</span>
              <button type="button" onClick={() => irACaso(1)} className="flex items-center gap-1.5 text-[15px] md:text-[11px] font-bold text-gray-400 uppercase tracking-[0.08em] md:tracking-widest hover:text-[#2D6A6A] transition-colors">
                Siguiente <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Botón cerrar, siempre arriba a la derecha */}
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          className="absolute top-4 right-4 w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-lg border border-gray-100 z-10"
        >
          <X className="w-5 h-5 text-[#666666]" />
        </button>
      </div>
    </div>
  );
}

// ==========================================
// PÁGINA
// ==========================================
export default function PerfilClinica() {
  // Si llega desde el mail "tu perfil ya está listo" (link con ?compartir=1), abrimos la ventana de compartir,
  // que tiene el botón para copiar el link de la página
  const [compartirDesdeMail, setCompartirDesdeMail] = useState(() => new URLSearchParams(window.location.search).get('compartir') === '1');
  const cerrarCompartirDesdeMail = () => {
    setCompartirDesdeMail(false);
    const parametros = new URLSearchParams(window.location.search);
    parametros.delete('compartir');
    const busqueda = parametros.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${busqueda ? `?${busqueda}` : ''}`);
  };
  const navigate = useNavigate();
  const { slug } = useParams();
  const { currentUser } = useAuth();

  const [data, setData] = useState(null);

  // Medición anónima: cuenta los toques en WhatsApp, mail, teléfono, mapa y redes de esta clínica

  useMedirContactos(data?._id, 'clinica');
  useContarApertura(data?._id, 'clinica');
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState(null);
  const [visor, setVisor] = useState(null);
  // Caso clínico abierto en pantalla (null = ninguno)
  const [casoAbierto, setCasoAbierto] = useState(null);
  const [urgenciaAbierta, setUrgenciaAbierta] = useState(false);
  const [presentacionAbierta, setPresentacionAbierta] = useState(false);
  const [presentacionRecortada, setPresentacionRecortada] = useState(false);
  const presentacionRef = useRef(null);

  // Mide si el texto de "Sobre nosotros" realmente quedó cortado en pantalla
  useEffect(() => {
    const medir = () => {
      const el = presentacionRef.current;
      if (!el || presentacionAbierta) return;
      setPresentacionRecortada(el.scrollHeight > el.clientHeight + 1);
    };
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [data, presentacionAbierta]);
  const [bioEquipoAbierta, setBioEquipoAbierta] = useState({});
  const [highlightContacto, setHighlightContacto] = useState(false);
  const scrollRef = useRef(null);

  // Trae la clínica: se busca por el campo "slug" y, si no aparece, por el formato viejo (id = slug)
  useEffect(() => {
    const fetchClinicaInfo = async () => {
      try {
        if (!slug) return;
        const consulta = await getDocs(query(collection(db, 'clinicas'), where('slug', '==', slug)));
        const docSnap = consulta.docs[0] || await getDoc(doc(db, 'clinicas', slug));

        if (docSnap.exists()) {
          const firebaseData = docSnap.data();
          // El plan vive en el propio documento de la clínica (público). No leemos "usuarios" porque es privado.
          const planFinal = firebaseData.socioVitalicio === true || firebaseData.planActual === 'pro' ? 'pro' : 'gratis';
          setData({
            ...firebaseData,
            _id: docSnap.id, // para la medición de contactos
            planActual: planFinal,
            urgencias: (firebaseData.urgencias && firebaseData.urgencias.length > 0) ? firebaseData.urgencias : URGENCIAS_FALLBACK
          });
        } else {
          setData(null);
        }
      } catch (error) {
        console.error('Error obteniendo el perfil:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchClinicaInfo();
  }, [slug]);

  // Tipografías, estilos sueltos y el aviso para resaltar el contacto
  useEffect(() => {
    const link = document.createElement('link');
    link.href = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@600;700;800;900&family=Inter:wght@300;400;500;600;700&display=swap';
    link.rel = 'stylesheet';
    document.head.appendChild(link);

    const style = document.createElement('style');
    style.innerHTML = `
      #contacto { scroll-margin-top: 100px; }
      .highlight-animation { transition: all 0.7s cubic-bezier(0.34, 1.56, 0.64, 1); }
      .no-scrollbar::-webkit-scrollbar { display: none; }
      .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
    `;
    document.head.appendChild(style);

    const handleHighlightEvent = () => {
      setHighlightContacto(true);
      setTimeout(() => setHighlightContacto(false), 2500);
    };
    window.addEventListener('trigger-highlight-contacto', handleHighlightEvent);

    return () => {
      if (document.head.contains(link)) document.head.removeChild(link);
      if (document.head.contains(style)) document.head.removeChild(style);
      window.removeEventListener('trigger-highlight-contacto', handleHighlightEvent);
    };
  }, []);

  // SEO dinámico: título y descripción propios para cada clínica.
  // Es lo que Google muestra en los resultados de búsqueda.
  useEffect(() => {
    if (!data) return;

    // Guardamos los valores anteriores para devolverlos al salir del perfil
    const tituloAnterior = document.title;
    let meta = document.querySelector('meta[name="description"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'description';
      document.head.appendChild(meta);
    }
    const descripcionAnterior = meta.content;

    // Zona: "Castelar, Buenos Aires" (sin repetir "Provincia de")
    const provincia = (data.provincia || '').replace(/^Provincia de\s+/i, '').trim();
    const zonaClinica = data.barrio || data.localidad || '';
    const ubicacionSeo = [zonaClinica, provincia].filter(Boolean).join(', ');
    const enUbicacion = ubicacionSeo ? ` en ${ubicacionSeo}` : '';

    // Si el nombre ya dice "veterinaria", no se lo repetimos
    const nombreClinica = (data.nombre || '').trim();
    const yaDiceVeterinaria = /veterinari/i.test(nombreClinica);
    const nombreConTipo = yaDiceVeterinaria ? nombreClinica : `Veterinaria ${nombreClinica}`;

    // La ubicación queda solo en la descripción, que tiene más lugar
    document.title = `${nombreConTipo} | Cartilla Veterinaria`;

    // Descripción: nombre + zona + guardia 24 hs (si tiene) + el comienzo de la presentación
    const guardiaTexto = data.guardia24hs ? ' Con guardia las 24 horas.' : '';
    const textoBase = (data.historia || data.descripcion || '').replace(/\s+/g, ' ').trim();
    let descripcion = `${nombreConTipo}${enUbicacion}.${guardiaTexto} ${textoBase}`.trim();
    if (descripcion.length > 155) descripcion = descripcion.slice(0, 152).trim() + '...';
    meta.content = descripcion;

    // Al salir del perfil, devolvemos el título y la descripción de antes
    return () => {
      document.title = tituloAnterior;
      meta.content = descripcionAnterior;
    };
  }, [data]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F7F7] flex flex-col items-center justify-center">
        <CirculoCarga className="w-12 h-12 mb-4" marca />
        <p className="text-[#1A3D3D] font-bold">Cargando perfil...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F4F7F7] flex items-center justify-center px-6">
        <div className="text-center">
          <Building2 className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <p className="text-[#666666] font-bold text-lg">Esta clínica aún no configuró su perfil.</p>
          <p className="text-gray-400 text-[15px] md:text-sm mt-2">Guardá datos en el Editor para verlos aquí.</p>
        </div>
      </div>
    );
  }

  // ==========================================
  // DATOS ARMADOS PARA MOSTRAR
  // ==========================================
  const esPro = data.planActual === 'pro' || (currentUser?.rol === 'admin' && data.visible === false);

  // Etiqueta de fundadora (si no tiene número guardado, se muestra sin número)
  const esFundadora = data.socioVitalicio === true;
  const textoFundadora = data.numeroFundador ? `Clínica fundadora n° ${data.numeroFundador}` : 'Clínica fundadora';

  // Fotos: la galería también aporta la portada de arriba
  const galeria = Array.isArray(data.galeria) ? data.galeria.filter((g) => g && g.url) : [];
  const portada = data.portada || galeria.find((g) => !g.esSensible)?.url || null;

  // Servicios: "Atendemos" (especies) va aparte y el resto se junta en una sola caja
  const servicios = data.servicios && typeof data.servicios === 'object' ? data.servicios : {};
  const listaDe = (serv) => [...(serv?.subOpcionesSeleccionadas || []), ...(serv?.serviciosPersonalizados || [])].filter(Boolean);
  // Si eligieron animales específicos, el texto queda "Animales Exóticos: Aves, Reptiles"
  const atendemos = servicios.atencion_por_especie?.activo
    ? opcionesConAnimales(listaDe(servicios.atencion_por_especie), servicios.atencion_por_especie)
    : [];
  const todosLosServicios = Object.entries(servicios)
    .filter(([clave, serv]) => serv && serv.activo && clave !== 'atencion_por_especie')
    .flatMap(([, serv]) => listaDe(serv));

  const staff = Array.isArray(data.staff) ? data.staff.filter((m) => m.nombre && m.nombre.trim()) : [];
  const casos = Array.isArray(data.casos) ? data.casos.filter((c) => c && (c.patologia || c.nombre || c.desc || (c.fotos && c.fotos.length))) : [];
  const faqsActivas = Array.isArray(data.faqs) ? data.faqs.filter((f) => f.respuesta && f.respuesta.trim() !== '') : [];

  // Horarios (solo se muestran si están completos, así no aparece "09 – undefined hs")
  const h = data.horarios || {};
  const tramoTarde = h.semanaDesde2 && h.semanaHasta2 ? ` y ${h.semanaDesde2} – ${h.semanaHasta2}` : '';
  const horarioSemana = h.semanaDesde && h.semanaHasta ? `${h.semanaDesde} – ${h.semanaHasta}${tramoTarde} hs` : null;
  const horarioSabado = h.sabadoDesde && h.sabadoHasta ? `${h.sabadoDesde} – ${h.sabadoHasta} hs` : null;

  // Zona y provincia sin repetir: "Castelar, Buenos Aires" (si barrio y localidad son iguales, se muestra una sola vez)
  const provinciaCorta = (data.provincia || '').replace(/^Provincia de\s+/i, '').replace(/^Ciudad Aut[oó]noma de Buenos Aires$/i, 'CABA').trim();
  const zona = data.barrio || data.localidad || '';
  const ubicacionCorta = [zona, provinciaCorta].filter(Boolean).join(', ');
  // La dirección de Google viene larga ("Calle 123, B1712KSK Castelar, Provincia de ..."): nos quedamos solo con la calle y el número
  const calleYNumero = (data.direccion || '').split(',')[0].trim();

  const textoPresentacion = data.historia || data.descripcion || '';
  const presentacionLarga = textoPresentacion.length > 260;

  const linkUrgencia = armarLinkWhatsapp(data.telefonoGuardia || data.whatsapp, 'Hola, necesito atención de urgencia para mi mascota. Los encontré en Portal Veterinario.');
  const linkWhatsapp = armarLinkWhatsapp(data.whatsapp, 'Hola, los encontré en Portal Veterinario y quería hacerles una consulta.');
  // Sin número cargado (ej. clínicas viejas) no se muestran los botones de WhatsApp
  const hayWhatsapp = linkWhatsapp !== '#';
  const linkMapa = data.direccion
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.direccion)}${data.placeId ? `&query_place_id=${data.placeId}` : ''}`
    : null;
  const mapaIncrustado = data.direccion
    ? `https://maps.google.com/maps?q=${encodeURIComponent(data.direccion)}&t=&z=15&ie=UTF8&iwloc=&output=embed`
    : null;

  // Otras sedes: cada una con su dirección y su link a Google Maps
  const otrasSedes = Array.isArray(data.sedes) ? data.sedes.filter((s) => s.direccion) : [];
  const linkDeSede = (s) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.direccion)}${s.placeId ? `&query_place_id=${s.placeId}` : ''}`;

  // Barrios de todas las sedes (sin repetir) y lista completa de ubicaciones
  const zonaDe = (s) => s.barrio || s.localidad || '';
  const todasLasSedes = [{ id: 'principal', direccion: data.direccion, placeId: data.placeId, barrio: data.barrio, localidad: data.localidad, provincia: data.provincia }, ...otrasSedes];
  // Una línea por barrio, con su provincia: "Castelar · Buenos Aires", "Recoleta · CABA"
  const provCorta = (p) => (p || '').replace(/^Provincia de\s+/i, '').replace(/^Ciudad Aut[oó]noma de Buenos Aires$/i, 'CABA').trim();
  const lineasUbicacion = [];
  todasLasSedes.forEach((s) => {
    const texto = [zonaDe(s), provCorta(s.provincia)].filter(Boolean).join(' · ');
    if (texto && !lineasUbicacion.some((l) => l.texto === texto)) lineasUbicacion.push({ clave: texto, texto });
  });

  // WhatsApp sin el +54 y con guiones: 11-3480-1709
  const whatsappLindo = (numero) => {
    const d = String(numero || '').replace(/\D/g, '').replace(/^54(9)?/, '');
    if (d.length !== 10) return d;
    return d.startsWith('11') ? `${d.slice(0, 2)}-${d.slice(2, 6)}-${d.slice(6)}` : `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  };

  const irAContacto = (e) => {
    e.preventDefault();
    document.getElementById('contacto')?.scrollIntoView({ behavior: 'smooth' });
  };

  // Botón de compartir: la dueña del perfil ve el cartel completo; quien visita, un botón simple
  const esPerfilPropio = currentUser?.slug === slug;
  const slugCompartir = data.slug || slug;
  const botonCompartirClinica = esPerfilPropio ? (
    <BotonCompartirPerfil
      tipo="clinica"
      slug={slugCompartir}
      nombre={data.nombre || ''}
      subtitulo={ubicacionCorta}
      foto={data.foto || ''}
      variante="secundario"
      texto="Compartir página"
      className="w-full"
    />
  ) : (
    <BotonCompartirLink
      titulo={data.nombre || ''}
      texto={`Mirá el perfil de ${data.nombre || 'esta clínica'} en la Cartilla Veterinaria 🐾`}
      url={armarLinkPerfil('clinica', slugCompartir)}
      variante="secundario"
      etiqueta="Compartir"
      className="w-full"
    />
  );

  return (
    <div className="font-['Inter'] bg-white min-h-screen pb-28 lg:pb-0 text-[#333]">

      <VisorFotos visor={visor} setVisor={setVisor} />
      <CompartirPerfil
        abierto={compartirDesdeMail}
        onCerrar={cerrarCompartirDesdeMail}
        tipo="clinica"
        slug={slugCompartir}
        nombre={data.nombre || ''}
        subtitulo={ubicacionCorta}
        foto={data.foto || ''}
      />
      <CasoModal caso={casoAbierto} casos={casos} onCambiar={setCasoAbierto} onCerrar={() => setCasoAbierto(null)} />

      {/* ============ PORTADA ============ */}
    <header className={`relative ${portada ? 'h-[220px] lg:h-[320px]' : 'h-[120px] lg:h-[170px]'} bg-[#1A3D3D] overflow-hidden`}>
        {portada ? (
          <img src={portada} alt="" className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#1A3D3D] via-[#2D6A6A] to-[#4DB6AC]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#1A3D3D]/60 via-transparent to-[#1A3D3D]/30" />
        <button
          onClick={() => navigate(-1)}
          className="absolute left-5 top-5 lg:left-10 lg:top-8 flex items-center gap-1.5 text-white/90 hover:text-white text-[15px] md:text-[11px] font-bold uppercase tracking-[0.08em] md:tracking-[0.2em] z-10"
        >
          <ChevronLeft className="w-4 h-4" /> Volver
        </button>
      </header>

      {/* ============ TARJETA DE CABECERA ============ */}
      <div className="max-w-[1000px] mx-auto px-4 lg:px-8 -mt-16 lg:-mt-24 relative z-10">
        <div className="bg-white rounded-[28px] lg:rounded-[32px] shadow-[0_18px_44px_rgba(26,61,61,0.15)] p-5 lg:p-8 lg:flex lg:items-center lg:gap-8">
          <div className="w-[84px] h-[84px] lg:w-[132px] lg:h-[132px] -mt-14 lg:mt-0 mb-3 lg:mb-0 rounded-[24px] lg:rounded-[32px] bg-white border border-gray-100 shadow-lg lg:shadow-none overflow-hidden flex items-center justify-center shrink-0">
            {data.foto ? (
              <button type="button" onClick={() => setVisor({ fotos: [data.foto], indice: 0 })} aria-label="Ampliar logo" className="w-full h-full cursor-zoom-in">
                <img src={data.foto} alt={data.nombre} className="w-full h-full object-cover" />
              </button>
            ) : (
              <Building2 className="w-9 h-9 text-[#2D6A6A]/50" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            {(data.guardia24hs || esFundadora || data.atiendeDomicilio) && (
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {data.guardia24hs && (
                  <span className={`${ETIQUETA} bg-red-50 text-red-600`}>
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-red-500"></span>
                    </span>
                    Guardia 24 hs
                  </span>
                )}
                {data.atiendeDomicilio && (
                  <span className={`${ETIQUETA} bg-blue-50 text-blue-600`}>
                    <Home className="w-3 h-3" /> Atiende a domicilio
                  </span>
                )}
                {esFundadora && (
                  <span className={`${ETIQUETA} bg-[#FFF6DD] text-[#8a6200]`}>
                    <Star className="w-3 h-3 fill-current" /> {textoFundadora}
                  </span>
                )}
              </div>
            )}
            <h1 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[28px] lg:text-[44px] leading-[1.1] tracking-tight break-words">
              {data.nombre}
            </h1>
            {otrasSedes.length > 0 ? (
              <div className="mt-2 flex flex-col gap-1">
                {lineasUbicacion.map((l) => (
                  <a key={l.clave} href="#contacto" data-metrica="contactar" onClick={irAContacto} className="inline-flex items-start gap-1.5 text-[#2D6A6A] hover:text-[#1A3D3D] text-[15px] md:text-[13px] lg:text-sm font-semibold underline-offset-4 hover:underline transition-colors">
                    <MapPin className="w-4 h-4 shrink-0 mt-px" />
                    <span>{l.texto}</span>
                  </a>
                ))}
              </div>
            ) : calleYNumero && (
              linkMapa ? (
                <a
                  href={linkMapa}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-start gap-1.5 text-[#2D6A6A] hover:text-[#1A3D3D] text-[15px] md:text-[13px] lg:text-sm font-semibold underline-offset-4 hover:underline transition-colors"
                >
                  <MapPin className="w-4 h-4 shrink-0 mt-px" />
                  <span>{calleYNumero}{zona ? ` · ${zona}` : ''}</span>
                </a>
              ) : (
                <p className="mt-2 text-[#2D6A6A] text-[15px] md:text-[13px] lg:text-sm font-semibold">{calleYNumero}{zona ? ` · ${zona}` : ''}</p>
              )
            )}
          </div>

          {/* Compartir (celular) */}
          <div className="lg:hidden mt-4">{botonCompartirClinica}</div>

          {/* Botones de la tarjeta: solo en PC (en el celular van en la barra fija de abajo) */}
          <div className="hidden lg:flex flex-col gap-2.5 w-[240px] shrink-0">
            {hayWhatsapp && (
              <a href={linkWhatsapp} target="_blank" rel="noreferrer" className="flex items-center justify-center min-h-[48px] rounded-[14px] bg-[#25D366] text-white text-[15px] md:text-xs font-extrabold uppercase tracking-[0.1em] hover:brightness-95 transition">
                Escribir por WhatsApp
              </a>
            )}
            <a href="#contacto" data-metrica="contactar" onClick={irAContacto} className="flex items-center justify-center min-h-[48px] rounded-[14px] bg-[#1A3D3D] text-white text-[15px] md:text-xs font-extrabold uppercase tracking-[0.1em] hover:bg-[#2D6A6A] transition">
              Cómo llegar
            </a>
            {botonCompartirClinica}
          </div>
        </div>

        {/* ============ DATOS RÁPIDOS ============ */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-4 mt-4">
          <div className="bg-[#F4F7F7] border border-gray-100 rounded-[20px] p-3.5 lg:p-5">
            <p className="text-[15px] md:text-[11px] font-bold uppercase tracking-[0.08em] md:tracking-[0.2em] text-gray-400 flex items-center gap-1.5"><Clock className="w-3 h-3" /> Horarios</p>
            <p className="font-bold text-[#1A3D3D] text-[15px] md:text-[13px] lg:text-sm mt-1.5 leading-snug">
              {data.guardia24hs ? 'Atención las 24 hs' : horarioSemana ? `Lun a vie · ${horarioSemana}` : 'A confirmar'}
            </p>
            {!data.guardia24hs && horarioSabado && <p className="text-[15px] md:text-xs text-[#666666] mt-0.5">Sáb · {horarioSabado}</p>}
          </div>
          <div className="bg-[#F4F7F7] border border-gray-100 rounded-[20px] p-3.5 lg:p-5">
            <p className="text-[15px] md:text-[11px] font-bold uppercase tracking-[0.08em] md:tracking-[0.2em] text-gray-400 flex items-center gap-1.5"><MapPin className="w-3 h-3" /> {otrasSedes.length > 0 ? 'Ubicaciones' : 'Ubicación'}</p>
            <p className="font-bold text-[#1A3D3D] text-[15px] md:text-[13px] lg:text-sm mt-1.5 leading-snug">{otrasSedes.length > 0 ? '' : (ubicacionCorta || data.provincia || 'A confirmar')}</p>
            {otrasSedes.length > 0 && (
              <ul className="mt-2 flex flex-col gap-2">
                {todasLasSedes.map((s) => (
                  <li key={s.id}>
                    <a href={linkDeSede(s)} target="_blank" rel="noreferrer" className="group flex items-start gap-2 font-bold text-[#1A3D3D] text-[15px] md:text-[13px] lg:text-sm leading-snug hover:text-[#2D6A6A] transition-colors">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#2D6A6A] shrink-0 mt-[7px]" />
                      <span className="flex-1 min-w-0 group-hover:underline underline-offset-4">{(s.direccion || '').split(',')[0].trim()}{zonaDe(s) ? ` · ${zonaDe(s)}` : ''}</span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0 mt-[3px] text-[#2D6A6A] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"><path d="M7 7h10v10" /><path d="M7 17 17 7" /></svg>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {data.añosExperiencia ? (
            <div className="bg-[#F4F7F7] border border-gray-100 rounded-[20px] p-3.5 lg:p-5">
              <p className="text-[15px] md:text-[11px] font-bold uppercase tracking-[0.08em] md:tracking-[0.2em] text-gray-400 flex items-center gap-1.5"><Award className="w-3 h-3" /> Trayectoria</p>
              <p className="font-bold text-[#1A3D3D] text-[15px] md:text-[13px] lg:text-sm mt-1.5">+{data.añosExperiencia} años</p>
            </div>
          ) : null}
          {staff.length > 0 && (
            <div
              role={esPro ? 'button' : undefined}
              tabIndex={esPro ? 0 : undefined}
              onClick={esPro ? () => document.getElementById('equipo')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) : undefined}
              className={`bg-[#F4F7F7] border border-gray-100 rounded-[20px] p-3.5 lg:p-5 ${esPro ? 'cursor-pointer hover:bg-white hover:border-[#2D6A6A]/40 transition-all duration-300 ease-in-out' : ''}`}
            >
              <p className="text-[15px] md:text-[11px] font-bold uppercase tracking-[0.08em] md:tracking-[0.2em] text-gray-400 flex items-center gap-1.5"><Users className="w-3 h-3" /> Equipo</p>
              <p className="font-bold text-[#1A3D3D] text-[15px] md:text-[13px] lg:text-sm mt-1.5">{staff.length} profesional{staff.length !== 1 ? 'es' : ''}</p>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-[1000px] mx-auto px-5 lg:px-8">

        {/* ============ ATENDEMOS ============ */}
        {atendemos.length > 0 && (
          <section className="pt-7">
            <p className="text-[15px] md:text-[11px] font-bold uppercase tracking-[0.22em] text-[#2D6A6A]">Atendemos</p>
            <div className="flex flex-wrap gap-2.5 mt-3">
              {atendemos.map((a, i) => {
                // "Animales Exóticos: Aves, Reptiles" se separa en título y detalle
                const [titulo, ...resto] = a.split(': ');
                const detalle = resto.join(': ');
                return (
                  <ServicioExplicable key={i} nombre={a} className="px-4 py-2.5 rounded-2xl bg-[#E8EFEF] border border-transparent">
                    <span className="block text-[15px] font-bold text-[#1A3D3D]">{titulo}</span>
                    {detalle && <span className="block text-[15px] md:text-[14px] font-medium text-[#666666] mt-0.5">{detalle}</span>}
                  </ServicioExplicable>
                );
              })}
            </div>
          </section>
        )}

        {/* ============ PRESENTACIÓN ============ */}
        {textoPresentacion && (
          <section className="pt-9">
            <p className="text-[15px] md:text-[11px] font-bold uppercase tracking-[0.22em] text-[#2D6A6A]">Quiénes somos</p>
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[22px] lg:text-3xl tracking-tight mt-2 mb-3">Sobre nosotros</h2>
            <p
              ref={presentacionRef}
              className="text-base lg:text-[17px] leading-relaxed text-[#666666] font-medium whitespace-pre-line"
              style={presentacionLarga && !presentacionAbierta ? { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 5, overflow: 'hidden' } : {}}
            >
              {textoPresentacion}
            </p>
            {(presentacionRecortada || presentacionAbierta) && (
              <button
                onClick={() => setPresentacionAbierta(!presentacionAbierta)}
                className="mt-2 text-[#2D6A6A] text-[15px] md:text-xs font-bold flex items-center gap-1"
              >
                {presentacionAbierta ? 'Ver menos' : 'Ver más'}
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${presentacionAbierta ? 'rotate-180' : ''}`} />
              </button>
            )}
          </section>
        )}

        {/* ============ SERVICIOS (todos en una sola caja) ============ */}
        {esPro && todosLosServicios.length > 0 && (
          <section className="pt-9">
            <p className="text-[15px] md:text-[11px] font-bold uppercase tracking-[0.22em] text-[#2D6A6A]">Qué ofrecemos</p>
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-2xl lg:text-3xl tracking-tight mt-2 mb-2">Servicios</h2>
            <AvisoPresionar className="mb-3" />
            <div className="bg-[#F4F7F7] border border-gray-100 rounded-3xl p-5 flex flex-wrap gap-1.5">
              {todosLosServicios.map((s, i) => (
                <ServicioExplicable key={i} nombre={s} className="px-3.5 py-2 rounded-[10px] bg-white border border-gray-100 text-[15px] md:text-[13px] lg:text-sm font-semibold text-[#666666]">{s}</ServicioExplicable>
              ))}
            </div>
          </section>
        )}

        {/* ============ GALERÍA ============ */}
        {galeria.length > 0 && (
          <section className="pt-9">
            <p className="text-[15px] md:text-[11px] font-bold uppercase tracking-[0.22em] text-[#2D6A6A]">Galería</p>
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-2xl lg:text-3xl tracking-tight mt-2 mb-3.5">Conocé el lugar</h2>
            <Carrusel>
              {galeria.map((g, i) => (
                <div key={g.id || i} className="shrink-0 snap-start w-[260px] lg:w-[calc((100%-1.5rem)/3)]">
                  <FotoSensible
                    src={g.url}
                    sensible={g.esSensible}
                    alt={g.epigrafe || `Foto ${i + 1} de ${data.nombre}`}
                    className="w-full h-[180px] lg:h-[220px] rounded-[20px]"
                    onAbrir={() => setVisor({ fotos: galeria.map((x) => x.url), sensibles: galeria.map((x) => x.esSensible), indice: i, revelada: i })}
                  />
                  {g.epigrafe && <p className="text-[15px] md:text-xs text-[#666666] font-medium mt-1.5 px-1">{g.epigrafe}</p>}
                </div>
              ))}
            </Carrusel>
          </section>
        )}

        {/* ============ PREGUNTAS FRECUENTES ============ */}
        {esPro && faqsActivas.length > 0 && (
          <section className="pt-9">
            <p className="text-[15px] md:text-[11px] font-bold uppercase tracking-[0.22em] text-[#2D6A6A]">Dudas</p>
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-2xl lg:text-3xl tracking-tight mt-2 mb-3.5">Preguntas frecuentes</h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 items-start">
              {faqsActivas.map((faq) => (
                <div key={faq.id} className="border border-gray-100 rounded-2xl overflow-hidden bg-white">
                  <button
                    onClick={() => setOpenFaq(openFaq === faq.id ? null : faq.id)}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left"
                  >
                    <span className="font-bold text-[#1A3D3D] text-[15px] md:text-sm leading-snug">{faq.pregunta}</span>
                    <ChevronDown className={`w-4 h-4 shrink-0 text-[#2D6A6A] transition-transform ${openFaq === faq.id ? 'rotate-180' : ''}`} />
                  </button>
                  {openFaq === faq.id && (
                    <p className="px-4 pb-4 text-[15px] md:text-sm text-[#666666] font-medium leading-relaxed border-t border-gray-50 pt-3">{faq.respuesta}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ============ URGENCIAS ============ */}
        {data.guardia24hs && (
          <section className="pt-9">
            <div className="bg-red-50 border border-red-100 rounded-3xl p-5 lg:p-8">
              <button
                onClick={() => setUrgenciaAbierta(!urgenciaAbierta)}
                className="w-full flex items-center justify-between gap-3 text-left lg:cursor-default"
              >
                <div>
                  <p className="text-red-600 text-[15px] md:text-[11px] font-extrabold uppercase tracking-[0.14em] flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span> Guardia 24 hs
                  </p>
                  <h2 className="font-['Montserrat'] font-black text-red-700 text-lg lg:text-3xl leading-tight mt-1.5">¿Qué hacer ante una urgencia?</h2>
                </div>
                <ChevronDown className={`w-5 h-5 text-red-700 shrink-0 transition-transform lg:hidden ${urgenciaAbierta ? 'rotate-180' : ''}`} />
              </button>

              <div className={`${urgenciaAbierta ? 'grid' : 'hidden'} lg:grid grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-4 mt-4`}>
                {data.urgencias.map((u, i) => (
                  <div key={i} className="bg-white border border-red-100 rounded-2xl p-3.5 lg:p-5">
                    <span className="inline-flex w-8 h-8 rounded-xl bg-red-50 text-red-500 font-black font-['Montserrat'] text-[15px] md:text-sm items-center justify-center border border-red-100 mb-2">{u.paso}</span>
                    <h3 className="font-bold text-red-600 font-['Montserrat'] text-[15px] md:text-sm leading-snug mb-1">{u.titulo}</h3>
                    <p className="text-red-900/70 text-[15px] md:text-xs lg:text-sm leading-relaxed font-medium">{u.desc}</p>
                  </div>
                ))}
              </div>

              {linkUrgencia !== '#' && (
                <a
                  href={linkUrgencia}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 flex items-center justify-center gap-2 min-h-[48px] rounded-[14px] bg-red-500 hover:bg-red-600 text-white text-[15px] md:text-xs font-extrabold uppercase tracking-[0.1em] transition lg:inline-flex lg:px-8"
                >
                  <AlertTriangle className="w-4 h-4" /> Avisar que voy en camino
                </a>
              )}
            </div>
          </section>
        )}

        {/* ============ EQUIPO ============ */}
        {esPro && staff.length > 0 && (
          <section id="equipo" className="pt-9 scroll-mt-24">
            <p className="text-[15px] md:text-[11px] font-bold uppercase tracking-[0.22em] text-[#2D6A6A]">Nuestro equipo</p>
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-2xl lg:text-3xl tracking-tight mt-2 mb-3.5">Profesionales</h2>
            <Carrusel>
              {staff.map((m, idx) => (
                <div key={m.id || idx} className="shrink-0 snap-start w-[230px] lg:w-[250px] bg-[#F4F7F7] border border-gray-100 rounded-3xl p-5 text-center">
                  {m.foto ? (
                    <button type="button" onClick={() => setVisor({ fotos: [m.foto], indice: 0 })} className="block mx-auto w-20 h-20 rounded-full overflow-hidden mb-3 cursor-zoom-in">
                      <img src={m.foto} alt={m.nombre} className="w-full h-full object-cover" />
                    </button>
                  ) : (
                    <div className="mx-auto w-20 h-20 rounded-full bg-[#2D6A6A]/10 flex items-center justify-center text-[#2D6A6A] mb-3"><Users className="w-7 h-7" /></div>
                  )}
                  <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[15px] leading-tight">{m.nombre}</h3>
                  {m.especialidad && <p className="text-[#2D6A6A] text-[15px] md:text-xs font-bold mt-1">{m.especialidad}</p>}
                  {m.matricula && <p className="text-gray-400 text-[15px] md:text-[11px] mt-1">Matrícula {m.tipoMatricula ? `${m.tipoMatricula} ` : ''}{m.matricula}</p>}
                  {m.bio && (() => {
                    const clave = m.id || idx;
                    const abierta = !!bioEquipoAbierta[clave];
                    const larga = m.bio.length > 110;
                    return (
                      <>
                        <p className={`text-[#666666] text-[15px] md:text-xs leading-relaxed mt-2 ${larga && !abierta ? 'line-clamp-4' : ''}`}>{m.bio}</p>
                        {larga && (
                          <button
                            type="button"
                            onClick={() => setBioEquipoAbierta((prev) => ({ ...prev, [clave]: !abierta }))}
                            className="mt-1.5 text-[#2D6A6A] text-[15px] md:text-xs font-bold hover:text-[#1A3D3D] transition-colors"
                          >
                            {abierta ? 'Ver menos' : 'Ver más'}
                          </button>
                        )}
                      </>
                    );
                  })()}
                </div>
              ))}
            </Carrusel>
          </section>
        )}

        {/* ============ CASOS CLÍNICOS ============ */}
        {casos.length > 0 && (
          <section className="pt-9">
            <p className="text-[15px] md:text-[11px] font-bold uppercase tracking-[0.22em] text-[#2D6A6A]">Casos clínicos</p>
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-2xl lg:text-3xl tracking-tight mt-2 mb-3.5">Lo que hacemos</h2>
            <Carrusel>
              {casos.map((c, idx) => (
                <article key={c.id || idx} className="shrink-0 snap-start w-[270px] lg:w-[300px] bg-[#F4F7F7] border border-gray-100 rounded-3xl overflow-hidden">
                  {c.fotos && c.fotos.length > 0 ? (
                    <div className="relative">
                      <FotoSensible
                        src={c.fotos[0]}
                        sensible={c.esSensible}
                        alt={c.patologia || c.nombre || 'Caso clínico'}
                        className="w-full h-[150px]"
                        onAbrir={() => setCasoAbierto(c)}
                      />
                      {c.fotos.length > 1 && (
                        <span className="absolute bottom-2 right-2 bg-black/60 text-white text-[15px] md:text-[11px] font-bold px-2 py-1 rounded-full pointer-events-none">{c.fotos.length} fotos</span>
                      )}
                    </div>
                  ) : null}
                  <div className="p-4 cursor-pointer" onClick={() => setCasoAbierto(c)}>
                    {c.patologia && <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[15px] md:text-sm leading-snug">{c.patologia}</h3>}
                    {c.nombre && <p className="text-[#2D6A6A] text-[15px] md:text-xs font-bold mt-1">{c.nombre}</p>}
                    {c.desc && <p className="text-[#666666] text-[15px] md:text-xs leading-relaxed mt-1.5 line-clamp-4">{c.desc}</p>}
                    <p className="text-[#2D6A6A] text-[15px] md:text-[11px] font-bold uppercase tracking-wider mt-2.5">Ver caso completo →</p>
                  </div>
                </article>
              ))}
            </Carrusel>
          </section>
        )}

        {/* ============ CONTACTO ============ */}
        <section id="contacto" className="pt-9 pb-12" ref={scrollRef}>
          <div
            className={`highlight-animation bg-[#E8EFEF] rounded-[28px] lg:rounded-[36px] p-5 lg:p-9 lg:flex lg:gap-9
              ${highlightContacto ? 'scale-[1.02] shadow-[0_0_80px_rgba(45,106,106,0.3)] ring-4 ring-[#4DB6AC]/50' : ''}`}
          >
            <div className="lg:flex-1">
              <p className="text-[15px] md:text-[11px] font-bold uppercase tracking-[0.22em] text-[#2D6A6A]">Contacto</p>
              <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[22px] lg:text-3xl leading-tight tracking-tight mt-2 mb-4">Estamos cerca tuyo</h2>

              {otrasSedes.length > 0 && (
                <div className="flex flex-col gap-2 mb-4">
                  {todasLasSedes.map((s) => (
                    <a key={s.id} href={linkDeSede(s)} target="_blank" rel="noreferrer" className="flex items-center gap-3 bg-white rounded-2xl p-3.5  transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md ">
                      <MapPin className="w-5 h-5 text-[#2D6A6A] shrink-0" />
                      <span className="min-w-0">
                        {s.nombre && <span className="block text-[15px] md:text-[11px] font-bold uppercase text-gray-400">{s.nombre}</span>}
                        <span className="block text-[15px] md:text-sm font-black text-[#1A3D3D]">{(s.direccion || '').split(',')[0].trim()}{zonaDe(s) ? ` · ${zonaDe(s)}` : ''}</span>
                      </span>
                    </a>
                  ))}
                </div>
              )}

              {mapaIncrustado && (
                <div className="h-[150px] lg:hidden rounded-[18px] overflow-hidden mb-3.5 bg-white">
                  <iframe title="Ubicación en el mapa" width="100%" height="100%" style={{ border: 0 }} loading="lazy" src={mapaIncrustado}></iframe>
                </div>
              )}

              <div className="flex flex-col gap-2">
                {hayWhatsapp && (
                  <a href={linkWhatsapp} target="_blank" rel="noreferrer" className="flex items-center gap-3 bg-white rounded-2xl p-3.5  transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md ">
                    <span className="w-9 h-9 rounded-xl bg-[#25D366]/10 text-[#25D366] flex items-center justify-center shrink-0"><Phone className="w-4 h-4" /></span>
                    <span className="min-w-0"><span className="block text-[15px] md:text-[11px] font-bold uppercase text-gray-400">WhatsApp</span><span className="block text-[15px] md:text-sm font-black text-[#1A3D3D] truncate">{whatsappLindo(data.whatsapp)}</span></span>
                  </a>
                )}
                {data.email && (
                  <a href={`mailto:${data.email}`} className="flex items-center gap-3 bg-white rounded-2xl p-3.5  transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md ">
                    <span className="w-9 h-9 rounded-xl bg-[#2D6A6A]/10 text-[#2D6A6A] flex items-center justify-center shrink-0"><Mail className="w-4 h-4" /></span>
                    <span className="min-w-0"><span className="block text-[15px] md:text-[11px] font-bold uppercase text-gray-400">Email</span><span className="block text-[15px] md:text-sm font-black text-[#1A3D3D] truncate">{data.email}</span></span>
                  </a>
                )}
                {data.telefono && (
                  <a href={`tel:${data.telefono}`} className="flex items-center gap-3 bg-white rounded-2xl p-3.5  transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md ">
                    <span className="w-9 h-9 rounded-xl bg-[#2D6A6A]/10 text-[#2D6A6A] flex items-center justify-center shrink-0"><Phone className="w-4 h-4" /></span>
                    <span className="min-w-0"><span className="block text-[15px] md:text-[11px] font-bold uppercase text-gray-400">Teléfono fijo</span><span className="block text-[15px] md:text-sm font-black text-[#1A3D3D] truncate">{data.telefono}</span></span>
                  </a>
                )}
                {data.sitioWeb && (
                  <a href={data.sitioWeb} target="_blank" rel="noreferrer" className="flex items-center gap-3 bg-white rounded-2xl p-3.5  transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md ">
                    <span className="w-9 h-9 rounded-xl bg-[#2D6A6A]/10 text-[#2D6A6A] flex items-center justify-center shrink-0"><Globe className="w-4 h-4" /></span>
                    <span className="min-w-0"><span className="block text-[15px] md:text-[11px] font-bold uppercase text-gray-400">Sitio web</span><span className="block text-[15px] md:text-sm font-black text-[#1A3D3D] truncate">{data.sitioWeb.replace(/^https?:\/\//, '')}</span></span>
                  </a>
                )}
                {data.redes?.instagram && (
                  <a
                    href={String(data.redes.instagram).startsWith('http') ? data.redes.instagram : `https://instagram.com/${String(data.redes.instagram).replace(/^@/, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-3 bg-white rounded-2xl p-3.5  transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md "
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#E4405F]/10 text-[#E4405F] flex items-center justify-center shrink-0"><Instagram className="w-4 h-4" /></span>
                    <span className="min-w-0">
                      <span className="block text-[15px] md:text-[11px] font-bold uppercase text-gray-400">Instagram</span>
                      <span className="block text-[15px] md:text-sm font-black text-[#1A3D3D] truncate">@{String(data.redes.instagram).replace(/\/+$/, '').split('?')[0].split('/').pop().replace(/^@/, '')}</span>
                    </span>
                  </a>
                )}
                {data.redes && (data.redes.facebook || data.redes.tiktok || data.redes.linkedin) && (
                  <div className="grid grid-cols-2 gap-2">
                    {data.redes.facebook && (
                      <a href={data.redes.facebook} target="_blank" rel="noreferrer" className="flex-1 flex items-center justify-center gap-2 bg-white rounded-2xl p-3.5  transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md text-[#1877F2] text-[15px] md:text-sm font-bold">
                        <Facebook className="w-4 h-4" /> Facebook
                      </a>
                    )}
                    {data.redes.tiktok && (
                      <a href={data.redes.tiktok} target="_blank" rel="noreferrer" className="flex-1 flex items-center justify-center gap-2 bg-white rounded-2xl p-3.5  transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md text-[#1A3D3D] text-[15px] md:text-sm font-bold">
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg> TikTok
                      </a>
                    )}
                    {data.redes.linkedin && (
                      <a href={data.redes.linkedin} target="_blank" rel="noreferrer" className="flex-1 flex items-center justify-center gap-2 bg-white rounded-2xl p-3.5  transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md text-[#0A66C2] text-[15px] md:text-sm font-bold">
                        <Linkedin className="w-4 h-4" /> LinkedIn
                      </a>
                    )}
                   
                  </div>
                )}
              </div>
            </div>

            {mapaIncrustado && (
              <div className="hidden lg:block lg:flex-1 min-h-[340px] rounded-[28px] overflow-hidden bg-white">
                <iframe title="Ubicación en el mapa" width="100%" height="100%" style={{ border: 0, minHeight: 340 }} loading="lazy" src={mapaIncrustado}></iframe>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* ============ WHATSAPP FLOTANTE (solo PC) ============ */}
      {hayWhatsapp && (
        <a
          href={linkWhatsapp}
          target="_blank"
          rel="noreferrer"
          aria-label="Escribir por WhatsApp"
          className="hidden lg:flex fixed bottom-6 right-6 z-[110] w-16 h-16 bg-[#25D366] rounded-full items-center justify-center shadow-2xl hover:scale-110 active:scale-95 transition-all"
        >
          <MessageCircle className="w-7 h-7 text-white" />
        </a>
      )}

      {/* ============ BARRA FIJA (celular): WhatsApp | Cómo llegar ============ */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-[110] px-4 pt-3 pb-4 bg-white/95 backdrop-blur-md border-t border-gray-100 shadow-[0_-10px_30px_rgba(26,61,61,0.08)]">
        <div className="flex rounded-2xl overflow-hidden shadow-lg">
          {hayWhatsapp && (
            <a href={linkWhatsapp} target="_blank" rel="noreferrer" className="flex-1 min-h-[52px] bg-[#25D366] text-white flex items-center justify-center text-[15px] md:text-xs font-extrabold uppercase tracking-[0.1em]">
              WhatsApp
            </a>
          )}
          <a href="#contacto" data-metrica="contactar" onClick={irAContacto} className={`flex-1 min-h-[52px] bg-[#1A3D3D] text-white flex items-center justify-center text-[15px] md:text-xs font-extrabold uppercase tracking-[0.1em] ${hayWhatsapp ? 'border-l border-white/25' : ''}`}>
            Cómo llegar
          </a>
        </div>
      </div>
    </div>
  );
}