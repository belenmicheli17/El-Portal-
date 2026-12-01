import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { Stethoscope, Hospital, MapPin, PawPrint, Siren, ChevronRight, ChevronDown, ChevronLeft, ArrowRight, Search, ShieldCheck, MessageCircle, Check, Home, Video } from 'lucide-react';
import { db } from '../firebase';
import BarraCupos from '../components/BarraCupos';
import especialidadesData from '../data/especialidades.json';
import { RenglonSugerencias } from '../components/BuzonSugerencias';

// Pantalla de inicio de Portal Veterinario ("/"). Reemplaza a la Sala de Espera.
// Los contadores en vivo (useAlVer, Contador, useNumeros) también los usa /nosotros.

// Avisa cuando el bloque entra en pantalla (una sola vez)
// eslint-disable-next-line react-refresh/only-export-components
export function useAlVer() {
  const ref = useRef(null);
  const [visto, setVisto] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisto(true); obs.disconnect(); } }, { threshold: 0.25 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return [ref, visto];
}

// Número que cuenta hasta su valor cuando aparece
export function Contador({ valor }) {
  const [ref, visto] = useAlVer();
  const [mostrado, setMostrado] = useState(0);
  useEffect(() => {
    if (!visto || !valor) return undefined;
    let cuadro;
    const inicio = performance.now();
    const duracion = 900;
    const paso = (ahora) => {
      // El primer cuadro puede llegar con una hora apenas anterior al inicio: nunca menos de 0
      const avance = Math.max(0, Math.min(1, (ahora - inicio) / duracion));
      setMostrado(Math.round(valor * (1 - Math.pow(1 - avance, 3))));
      if (avance < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [visto, valor]);
  // Mientras carga: una barrita que late (en vez de una raya)
  if (!valor) return <span ref={ref} className="inline-block w-12 h-[0.8em] rounded-md bg-[#2D6A6A]/10 animate-pulse align-middle" />;
  return <span ref={ref}>{mostrado}</span>;
}

// Números reales: perfiles visibles en la Cartilla y provincias con al menos uno
// eslint-disable-next-line react-refresh/only-export-components
export function useNumeros() {
  // Arrancamos con los últimos números guardados en este navegador, así no aparece vacío mientras carga
  const [numeros, setNumeros] = useState(() => {
    try { return JSON.parse(localStorage.getItem('numerosPortal')) || { profesionales: 0, clinicas: 0, provincias: 0, guardias: 0, especialidades: [], destacados: [] }; } catch { return { profesionales: 0, clinicas: 0, provincias: 0, guardias: 0, especialidades: [], destacados: [] }; }
  });
  useEffect(() => {
    let cancelado = false;
    (async () => {
      try {
        const [pros, clis] = await Promise.all([getDocs(collection(db, 'profesionales')), getDocs(collection(db, 'clinicas'))]);
        const visibles = (snap) => snap.docs.map((d) => d.data()).filter((p) => p.visible !== false && (p.nombre || '').trim());
        const listaPros = pros.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => p.visible !== false && (p.nombre || '').trim());
        const listaClis = visibles(clis);
        const provincias = new Set([...listaPros, ...listaClis].map((p) => (p.provincia || '').trim()).filter(Boolean));
        const guardias = listaClis.filter((c) => c.guardia24hs === true).length;
        // Especialidades más cargadas (misma lógica que la Cartilla: servicios activos de cada perfil)
        const validas = new Set(especialidadesData.flatMap((g) => g.opciones));
        const opcionesDe = (p) => {
          const sv = p.servicios;
          if (!sv) return [];
          if (Array.isArray(sv)) return sv.map((x) => x.titulo);
          return Object.values(sv).filter((x) => x && x.activo).flatMap((x) => [...(x.subOpcionesSeleccionadas || []), ...(x.serviciosPersonalizados || [])]);
        };
        const cuenta = {};
        [...listaPros, ...listaClis].forEach((p) => {
          new Set(opcionesDe(p)).forEach((o) => { if (validas.has(o)) cuenta[o] = (cuenta[o] || 0) + 1; });
        });
        const especialidades = Object.entries(cuenta).map(([nombre, cantidad]) => ({ nombre, cantidad })).sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre)).slice(0, 10);
        // Perfiles para el banner: con foto y especialidad, en orden al azar para que todos tengan su lugar
        const conFoto = listaPros.filter((p) => p.foto && (p.especialidad || '').trim()).sort(() => Math.random() - 0.5);
        // Perfil que aparece siempre, en un lugar al azar entre los primeros 4
        const fijo = conFoto.find((p) => p.slug === PERFIL_FIJO);
        const mezclados = conFoto.filter((p) => p !== fijo).slice(0, fijo ? 7 : 8);
        if (fijo) mezclados.splice(Math.floor(Math.random() * Math.min(4, mezclados.length + 1)), 0, fijo);
        const destacados = mezclados.map((p) => ({
          id: p.slug || p.id,
          nombre: `${p.nombre || ''} ${p.apellido || ''}`.trim(),
          foto: p.foto,
          especialidad: p.especialidad,
          lugar: ((p.zonas || []).map((z) => (z.nombre || '').trim()).filter(Boolean).slice(0, 2).join(' · ')) || p.provincia || '',
          domicilio: !!(p.atiendeDomicilio || p.urgenciasDomicilio),
          virtual: !!p.atiendeVirtual
        }));
        const nuevos = { profesionales: listaPros.length, clinicas: listaClis.length, provincias: provincias.size, guardias, especialidades, destacados };
        if (!cancelado) setNumeros(nuevos);
        try { localStorage.setItem('numerosPortal', JSON.stringify(nuevos)); } catch { /* sin almacenamiento */ }
      } catch (error) {
        console.warn('No se pudieron contar los perfiles:', error?.code || error);
      }
    })();
    return () => { cancelado = true; };
  }, []);
  return numeros;
}

// Slug del perfil que siempre aparece en el banner de perfiles de la red
const PERFIL_FIJO = 'mercedes-arenas';

const PASOS_USO = [
  { Icono: Search, titulo: 'Buscás', texto: 'Elegís la especialidad, tu zona o el tipo de animal.' },
  { Icono: ShieldCheck, titulo: 'Ves un perfil verificado', texto: 'Cada perfil se revisa a mano antes de publicarse.' },
  { Icono: MessageCircle, titulo: 'Escribís directo', texto: 'Le escribís por WhatsApp o mail al profesional, sin intermediarios.' }
];

// Preguntas separadas según a quién le hablan
const PREGUNTAS = [
  {
    grupo: 'Si buscás atención para tu mascota',
    items: [
      { p: '¿Tengo que registrarme para buscar?', r: 'No. Para buscar en la Cartilla no necesitás registrarte, y es gratis. Entrás, buscás y le escribís directo al profesional o a la clínica.' },
      { p: '¿Cómo sé que el profesional es real?', r: 'Porque antes de aparecer en la Cartilla revisamos cada perfil a mano: la matrícula y el título o carnet tienen que coincidir.' },
      { p: '¿Cómo me contacto con un profesional?', r: 'Entrás a su perfil y le escribís por WhatsApp o mail. No hay intermediarios: lo que coordinen queda entre ustedes.' },
      { p: '¿Hay profesionales cerca mío?', r: 'En la Cartilla podés filtrar por provincia, ciudad o barrio. Además, muchos atienden a domicilio o hacen consultas virtuales.' }
    ]
  },
  {
    grupo: 'Si sos del mundo veterinario',
    items: [
      { p: '¿Qué me suma estar en el Portal?', r: 'Un perfil verificado donde los tutores te encuentran por especialidad y zona, acceso a la Bolsa de trabajo y una cartilla de colegas para derivar casos.' },
      { p: '¿Tiene costo sumarme?', r: 'Hoy no: armar tu perfil y sumarte a la red es gratis.' },
      { p: '¿Quién ve mi teléfono y mi mail?', r: 'Lo elegís vos. Y la foto de tu título no se muestra nunca: solo la usamos para verificar tu cuenta.' }
    ]
  }
];

// Título de cada bloque (mismo estilo que /nosotros)
function TituloBloque({ etiqueta, titulo, centrado = true }) {
  return (
    <div className={`mb-8 lg:mb-10 ${centrado ? 'text-center' : ''}`}>
      <p className="text-[14px] font-bold tracking-[0.15em] uppercase text-[#2D6A6A] mb-2">{etiqueta}</p>
      <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[26px] lg:text-[34px] tracking-tight leading-[1.1]">{titulo}</h2>
      <div className={`w-10 h-[3px] bg-[#2D6A6A] rounded-full mt-3 ${centrado ? 'mx-auto' : ''}`} />
    </div>
  );
}

// Lista corta con tilde, para las cajas por rol
function ChecksCortos({ items, tilde }) {
  return (
    <ul className="relative space-y-2 mt-4 hidden md:block">
      {items.map((t) => (
        <li key={t} className="flex items-center gap-2.5 text-[16px] text-[#1A3D3D] font-medium">
          <span className={`w-5 h-5 shrink-0 rounded-full flex items-center justify-center ${tilde}`}><Check className="w-3 h-3 text-white" /></span>
          {t}
        </li>
      ))}
    </ul>
  );
}

// Banner de perfiles de la red: se desliza con el dedo (celu) o con las flechas (PC)
function Destacados({ perfiles }) {
  const pista = useRef(null);
  const posicion = useRef(0); // tarjeta centrada, contando las tres copias
  const espera = useRef(null);
  const [actual, setActual] = useState(0);
  const [pausado, setPausado] = useState(false);
  const [enVista, setEnVista] = useState(false);
  const caja = useRef(null);
  const n = perfiles.length;

  // Solo pasa solo mientras el bloque está a la vista: así arranca desde el primero cuando llegás
  useEffect(() => {
    const el = caja.current;
    if (!el) return undefined;
    const obs = new IntersectionObserver(([e]) => setEnVista(e.isIntersecting), { threshold: 0.5 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [n]);
  // Para que el deslizado sea infinito, la lista se repite tres veces y siempre volvemos a la del medio
  const copias = n > 1 ? [...perfiles, ...perfiles, ...perfiles] : perfiles;

  // Lleva la tarjeta número i al centro de la pista
  const centrar = (i, suave = true) => {
    const el = pista.current;
    const t = el?.children[i];
    if (!t) return;
    el.scrollTo({ left: t.offsetLeft - el.offsetLeft - (el.clientWidth - t.offsetWidth) / 2, behavior: suave ? 'smooth' : 'auto' });
    posicion.current = i;
  };

  // Al cargar, arranca en la copia del medio
  useEffect(() => {
    if (n > 1) requestAnimationFrame(() => centrar(n, false));
  }, [n]);

  const irA = (i) => centrar(posicion.current + (i - actual));

  // Cuál tarjeta quedó en el centro; si salió de la copia del medio, salta sin que se note
  const alDeslizar = (e) => {
    const el = e.currentTarget;
    const t = el.children;
    if (t.length < 2) return;
    const paso = t[1].offsetLeft - t[0].offsetLeft;
    const centro = el.scrollLeft + el.clientWidth / 2;
    const primero = t[0].offsetLeft - el.offsetLeft + t[0].offsetWidth / 2;
    const i = Math.max(0, Math.min(t.length - 1, Math.round((centro - primero) / paso)));
    posicion.current = i;
    setActual(i % n);
    clearTimeout(espera.current);
    espera.current = setTimeout(() => {
      if (i < n || i >= 2 * n) centrar((i % n) + n, false);
    }, 140);
  };

  // Pasa solo cada 6 segundos, salvo que la persona lo esté tocando o prefiera menos movimiento
  useEffect(() => {
    if (pausado || !enVista || n < 2) return undefined;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const t = setInterval(() => centrar(posicion.current + 1), 6000);
    return () => clearInterval(t);
  });

  if (!n) return null;
  return (
    <div ref={caja} onMouseEnter={() => setPausado(true)} onMouseLeave={() => setPausado(false)} onTouchStart={() => setPausado(true)}>
      <div className="relative">
        <div
          ref={pista}
          onScroll={alDeslizar}
          className="flex gap-3 md:gap-0 overflow-x-auto snap-x snap-mandatory -mx-6 md:mx-0 pb-3 md:pb-0 md:rounded-[28px] md:shadow-[0_20px_50px_rgba(26,61,61,0.12)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {copias.map((p, i) => (
            <article key={`${p.id}-${i}`} className="min-w-[84%] md:min-w-full snap-center rounded-[22px] md:rounded-none shadow-[0_10px_24px_rgba(26,61,61,0.15)] md:shadow-none flex md:grid md:grid-cols-[1fr_1.25fr] items-center md:items-stretch gap-4 md:gap-0 p-4 md:p-0 bg-gradient-to-br from-[#1A3D3D] to-[#2D6A6A]">
              <div className="relative shrink-0 md:h-[360px] md:flex md:items-center md:justify-center md:overflow-hidden">
                {/* En PC la foto no se estira: va cuadrada al centro y detrás la misma foto desenfocada */}
                <img src={p.foto} alt="" aria-hidden="true" loading="lazy" className="hidden md:block absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-60" />
                <img src={p.foto} alt={p.nombre} loading="lazy" className="relative w-24 h-24 md:w-[280px] md:h-[280px] rounded-2xl md:rounded-3xl object-cover object-top md:shadow-[0_16px_40px_rgba(0,0,0,0.3)] md:border-4 md:border-white/80" />
              </div>
              <div className="min-w-0 md:p-10 flex flex-col justify-center items-start">
                <span className="items-center gap-1.5 hidden md:inline-flex bg-white/15 text-white text-[14px] font-bold px-3 py-1.5 rounded-full mb-3"><ShieldCheck className="w-4 h-4" /> Perfil verificado</span>
                <h3 className="font-['Montserrat'] font-black text-white text-[19px] md:text-[36px] tracking-tight leading-[1.1] line-clamp-2">{p.nombre}</h3>
                <p className="text-[#FFB74D] font-bold text-[14px] md:text-[18px] mt-1 md:mt-2 line-clamp-1 first-letter:uppercase">{p.especialidad}</p>
                <div className="hidden md:flex flex-wrap gap-2 mt-4">
                  {p.lugar && <span className="inline-flex items-center gap-1.5 bg-white/10 text-white text-[14px] font-medium px-3 py-1.5 rounded-full"><MapPin className="w-4 h-4" /> {p.lugar}</span>}
                  {p.domicilio && <span className="inline-flex items-center gap-1.5 bg-white/10 text-white text-[14px] font-medium px-3 py-1.5 rounded-full"><Home className="w-4 h-4" /> A domicilio</span>}
                  {p.virtual && <span className="inline-flex items-center gap-1.5 bg-white/10 text-white text-[14px] font-medium px-3 py-1.5 rounded-full"><Video className="w-4 h-4" /> Consulta virtual</span>}
                </div>
                {p.lugar && <p className="md:hidden flex items-center gap-1 text-white/85 text-[14px] mt-1 truncate max-w-full"><MapPin className="w-3.5 h-3.5 shrink-0" /> {p.lugar}</p>}
                <Link to={`/profesional/${p.id}`} className="md:hidden inline-flex items-center gap-1 text-[#FFB74D] text-[14px] font-bold mt-2">Ver perfil <ArrowRight className="w-4 h-4" /></Link>
                <Link to={`/profesional/${p.id}`} className="items-center gap-2 bg-[#FFB74D] hover:bg-[#FFA726] text-[#1A3D3D] px-7 py-3.5 rounded-full text-[15px] font-bold shadow-[0_10px_24px_rgba(0,0,0,0.25)] mt-6 transition-colors hidden md:inline-flex">
                  Ver perfil <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </article>
          ))}
        </div>
        {perfiles.length > 1 && (
          <>
            <button type="button" onClick={() => irA(actual - 1)} aria-label="Anterior" className="hidden md:flex absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white shadow-lg items-center justify-center text-[#1A3D3D] hover:scale-105 transition-transform"><ChevronLeft className="w-5 h-5" /></button>
            <button type="button" onClick={() => irA(actual + 1)} aria-label="Siguiente" className="hidden md:flex absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white shadow-lg items-center justify-center text-[#1A3D3D] hover:scale-105 transition-transform"><ChevronRight className="w-5 h-5" /></button>
          </>
        )}
      </div>
      {perfiles.length > 1 && (
        <div className="flex justify-center gap-2 md:gap-2.5 mt-4 md:mt-5 flex-wrap">
          {perfiles.map((p, i) => (
            <button key={p.id} type="button" onClick={() => irA(i)} aria-label={`Ver a ${p.nombre}`} className={`w-9 h-9 md:w-11 md:h-11 rounded-full overflow-hidden border-[3px] transition-all ${i === actual ? 'border-[#FFB74D] scale-110 shadow-md' : 'border-white opacity-70 hover:opacity-100'}`}>
              <img src={p.foto} alt="" loading="lazy" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const TITULO = 'Portal Veterinario | La red profesional para medicina veterinaria';
const DESCRIPCION = 'La red profesional exclusiva para medicina veterinaria: perfiles verificados, Cartilla de colegas, Bolsa de trabajo y guardias 24 hs. Conectando talento con vocación.';

export default function Inicio() {
  const numeros = useNumeros();
  const [abierta, setAbierta] = useState('');
  const especialidades = numeros.especialidades || [];

  // Título y descripción propios para Google; al salir se devuelven los de antes
  useEffect(() => {
    const tituloAntes = document.title;
    const meta = document.querySelector('meta[name="description"]');
    const descripcionAntes = meta?.getAttribute('content');
    document.title = TITULO;
    meta?.setAttribute('content', DESCRIPCION);
    return () => {
      document.title = tituloAntes;
      if (meta && descripcionAntes !== null && descripcionAntes !== undefined) meta.setAttribute('content', descripcionAntes);
    };
  }, []);

  return (
    <div className="bg-[#F4F7F7] font-['Inter'] antialiased text-[#333333]">
      {/* HERO: frase de marca, números en vivo + urgencia (un solo grupo) e ilustración (solo PC) */}
      <div className="relative overflow-hidden">
        {/* Burbujas: en el celu quedan en esquinas opuestas para que entre ellas se vea el blanco */}
        <div className="absolute top-[-6%] left-[-28%] w-[280px] h-[280px] lg:top-[-20%] lg:left-[-12%] lg:w-[560px] lg:h-[560px] bg-[#FF9800]/30 rounded-full blur-[70px] lg:blur-[110px] pointer-events-none" />
        <div className="absolute top-[42%] right-[-32%] w-[280px] h-[280px] lg:top-[0%] lg:right-[-12%] lg:w-[680px] lg:h-[680px] bg-[#4DB6AC]/25 rounded-full blur-[70px] lg:blur-[110px] pointer-events-none" />
        <div className="max-w-6xl mx-auto px-6 pt-10 pb-9 lg:pt-16 lg:pb-14 relative grid lg:grid-cols-[1.15fr_1fr] gap-8 items-center">
          <div>
            <h1 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[32px] lg:text-[48px] tracking-tighter leading-[1.05]">
              La red profesional <span className="text-[#2D6A6A]">exclusiva para medicina veterinaria.</span>
            </h1>
            <p className="text-[#3F4F4F] text-[19px] font-medium lg:text-[20px] leading-snug mt-4">Encontrá veterinarios verificados o sumá tu perfil a la red.</p>
            <div className="mt-6 lg:mt-8 max-w-md">
              <div className="grid grid-cols-3 lg:gap-3 bg-white/80 backdrop-blur-sm border border-white shadow-[0_10px_30px_rgba(26,61,61,0.06)] rounded-2xl lg:bg-transparent lg:backdrop-blur-none lg:border-0 lg:shadow-none lg:rounded-none">
                {[
                  { valor: numeros.profesionales, texto: 'profesionales verificados', Icono: Stethoscope, ir: '/Cartilla?vista=especialistas' },
                  { valor: numeros.clinicas, texto: 'clínicas verificadas', Icono: Hospital, ir: '/Cartilla?vista=clinicas' },
                  { valor: numeros.provincias, texto: 'provincias', Icono: MapPin }
                ].map(({ valor, texto, Icono, ir }) => {
                  // Profesionales y clínicas llevan a la Cartilla con esa pestaña elegida; provincias no lleva a ningún lado
                  const Caja = ir ? Link : 'div';
                  return (
                  <Caja key={texto} {...(ir ? { to: ir } : {})} className="block px-2 py-3 text-center border-l border-[#1A3D3D]/10 first:border-l-0 lg:border-l-0 lg:text-left lg:px-4 lg:py-4 lg:bg-white/80 lg:backdrop-blur-sm lg:border lg:border-white lg:shadow-[0_10px_30px_rgba(26,61,61,0.06)] lg:rounded-2xl transition-colors hover:bg-white/60 lg:hover:bg-white">
                    <Icono className="hidden lg:block w-5 h-5 text-[#2D6A6A] mb-3" />
                    <p className="font-['Montserrat'] font-black text-[#1A3D3D] text-[24px] lg:text-[34px] leading-none"><Contador valor={valor} /></p>
                    <p className="text-[#4A5757] text-[13px] lg:text-[14px] font-medium mt-1.5 lg:mt-2 leading-snug">{texto}</p>
                  </Caja>
                  );
                })}
              </div>
              {/* Urgencia: misma tarjeta blanca que los números y pegada a ellos. Solo aparece si hay al menos una clínica con guardia 24 hs. */}
              {numeros.guardias > 0 && (
                <Link
                  to="/Cartilla?guardia24hs=true"
                  className="mt-2.5 lg:mt-3 flex items-center gap-3 bg-white/80 hover:bg-white backdrop-blur-sm border border-white shadow-[0_10px_30px_rgba(26,61,61,0.06)] rounded-2xl px-3 py-2.5 transition-colors"
                >
                  <span className="w-9 h-9 rounded-xl bg-[#FDECEC] flex items-center justify-center shrink-0"><Siren className="w-5 h-5 text-[#C0392B]" /></span>
                  <span className="flex-1 text-[15px] font-bold text-[#1A3D3D] leading-tight">Necesito atención de urgencia</span>
                  <ChevronRight className="w-5 h-5 text-[#2D6A6A] shrink-0" />
                </Link>
              )}
            </div>
          </div>
          {/* Ilustración propia de la inicio (protegida contra guardado) */}
          <div className="hidden lg:flex items-center justify-center">
            <img
              src="/inicio-hero-ilustracion.svg"
              alt=""
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className="w-full max-w-[520px] h-auto select-none pointer-events-none"
            />
          </div>
        </div>

      {/* DOS CAMINOS: siguen sobre el mismo fondo del hero, sin corte */}
      <section className="relative">
        <div className="max-w-6xl mx-auto px-6 pb-12 lg:pb-16 grid md:grid-cols-2 gap-3 lg:gap-5">
          <div className="relative overflow-hidden rounded-[22px] bg-[#E3F1EF] p-4 lg:p-7 flex flex-col">
            {/* Burbujas muy suaves adentro de la caja */}
            <div className="absolute -top-10 -right-8 w-36 h-36 rounded-full bg-[#4DB6AC]/25 blur-[40px] pointer-events-none" />
            <div className="absolute -bottom-12 -left-10 w-32 h-32 rounded-full bg-white/60 blur-[40px] pointer-events-none" />
            <div className="relative flex items-center gap-3">
              <div className="w-11 h-11 shrink-0 rounded-2xl bg-[#4DB6AC] flex items-center justify-center"><PawPrint className="w-6 h-6 text-white" /></div>
              <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[20px] lg:text-[24px] tracking-tight leading-[1.1]">Busco atención para mi mascota</h2>
            </div>
            <p className="relative text-[#3F4F4F] text-[16px] leading-snug mt-2.5">Buscá veterinarios y clínicas en nuestra Cartilla, por especialidad, zona o tipo de animal.</p>
            <ChecksCortos items={['Búsqueda por especialidad, zona y animal', 'Guardias y atención a domicilio', 'Gratis y sin registrarte']} tilde="bg-[#4DB6AC]" />
            <div className="relative flex justify-end mt-auto pt-3 md:pt-5">
              <Link to="/Cartilla" className="inline-flex items-center gap-2 bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white px-6 py-3.5 rounded-2xl text-[15px] font-semibold shadow-md transition-colors">
                Buscar un profesional <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-[22px] bg-[#FFF1DC] p-4 lg:p-7 flex flex-col">
            <div className="absolute -top-10 -right-8 w-36 h-36 rounded-full bg-[#FF9800]/25 blur-[40px] pointer-events-none" />
            <div className="absolute -bottom-12 -left-10 w-32 h-32 rounded-full bg-white/60 blur-[40px] pointer-events-none" />
            <div className="relative flex items-center gap-3">
              <div className="w-11 h-11 shrink-0 rounded-2xl bg-[#FF9800] flex items-center justify-center"><Stethoscope className="w-6 h-6 text-white" /></div>
              <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[20px] lg:text-[24px] tracking-tight leading-[1.1]">Soy parte del mundo veterinario</h2>
            </div>
            <p className="relative text-[#3F4F4F] text-[16px] leading-snug mt-2.5">Seas profesional, clínica o estudiante, armá tu perfil gratis y sumate a la red.</p>
            <ChecksCortos items={['Perfil verificado en la Cartilla', 'Bolsa de trabajo', 'Cartilla de colegas para derivar casos']} tilde="bg-[#FF9800]" />
            <div className="relative mt-4 empty:hidden">
              <BarraCupos integrada claro etiqueta="Profesionales" color="#E08600" pie={null} />
            </div>
            <div className="relative flex justify-end mt-auto pt-3 md:pt-5">
              <Link to="/nosotros?seccion=profesionales" className="inline-flex items-center gap-2 bg-[#1A3D3D] hover:bg-[#2D6A6A] text-white px-6 py-3.5 rounded-2xl text-[15px] font-semibold shadow-md transition-colors">
                Quiero sumarme <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
      </div>

      {/* CÓMO FUNCIONA (para quien busca): una sola tarjeta compacta */}
      <section className="bg-[#F4F7F7]">
        <div className="max-w-5xl mx-auto px-6 py-10 lg:py-14">
          <TituloBloque etiqueta="Cómo funciona" titulo="Encontrar atención es simple" />
          <ol className="bg-white rounded-[22px] border border-gray-100 shadow-sm p-5 lg:p-7 grid md:grid-cols-3 gap-5 md:gap-8">
            {PASOS_USO.map(({ Icono, titulo, texto }, i) => (
              <li key={titulo} className="flex gap-4 items-start">
                <div className="relative w-11 h-11 shrink-0 rounded-2xl bg-[#2D6A6A]/10 flex items-center justify-center">
                  <Icono className="w-5 h-5 text-[#2D6A6A]" />
                  <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#4DB6AC] text-white text-[13px] font-bold flex items-center justify-center">{i + 1}</span>
                </div>
                <div>
                  <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[17px] leading-tight">{titulo}</h3>
                  <p className="text-[15px] text-[#4A5757] leading-snug mt-1">{texto}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* PERFILES DE LA RED (solo si ya hay perfiles con foto) */}
      {(numeros.destacados || []).length > 0 && (
        <section className="bg-white">
          <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
            <TituloBloque etiqueta="Perfiles verificados" titulo="Conocé a profesionales de la red" />
            <Destacados perfiles={numeros.destacados} />
            <div className="text-center mt-6">
              <Link to="/Cartilla" className="inline-flex items-center gap-1.5 text-[15px] font-bold text-[#2D6A6A] hover:text-[#1A3D3D] transition-colors">Ver todos en la Cartilla <ArrowRight className="w-4 h-4" /></Link>
            </div>
          </div>
        </section>
      )}

      {/* VERIFICACIÓN: banda oscura, el punto donde el ojo descansa */}
      <section className="relative overflow-hidden bg-[#1A3D3D]">
        <div className="absolute -top-24 -left-20 w-72 h-72 rounded-full bg-[#4DB6AC] opacity-30 blur-[80px] pointer-events-none" />
        <div className="absolute -bottom-24 -right-16 w-72 h-72 rounded-full bg-[#2FBF9B] opacity-25 blur-[80px] pointer-events-none" />
        <div className="relative max-w-6xl mx-auto px-6 py-14 lg:py-20 grid lg:grid-cols-[1fr_1.1fr] gap-8 lg:gap-14 items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 bg-white/15 text-white text-[14px] font-bold px-3 py-1.5 rounded-full mb-4"><ShieldCheck className="w-4 h-4" /> Verificado</span>
            <h2 className="font-['Montserrat'] font-black text-white text-[28px] lg:text-[38px] tracking-tight leading-[1.1]">Cada perfil lo revisa <span className="text-[#7FD6CC]">una persona.</span></h2>
            <p className="text-[16px] lg:text-[16px] text-white/90 leading-relaxed mt-3">Nadie aparece en la Cartilla sin que su matrícula y su título coincidan. Los documentos que nos mandan son privados y no se muestran nunca.</p>
            <Link to="/nosotros?seccion=como-funciona" className="inline-flex items-center gap-1.5 mt-5 text-[15px] font-bold text-white underline underline-offset-4 decoration-[#4DB6AC] hover:decoration-white transition-colors">
              Ver cómo verificamos <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <ol className="space-y-2.5">
            {[
              'Cada profesional nos manda su matrícula y una foto del título o carnet.',
              'Lo revisamos a mano, en 24 a 48 horas.',
              'Recién ahí el perfil se publica con el sello de verificado.'
            ].map((t, i) => (
              <li key={t} className="flex items-center gap-3 bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl px-4 py-3.5">
                <span className="w-8 h-8 shrink-0 rounded-full bg-[#4DB6AC] text-white font-['Montserrat'] font-black text-[15px] flex items-center justify-center">{i + 1}</span>
                <span className="text-[16px] text-white font-medium leading-snug">{t}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ESPECIALIDADES MÁS BUSCADAS (solo las que ya tienen perfiles) */}
      {especialidades.length > 0 && (
        <section className="bg-white">
          <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
            <TituloBloque etiqueta="Explorá por especialidad" titulo="Especialidades con más profesionales" />
            <div className="flex flex-wrap justify-center gap-2 lg:gap-3">
              {especialidades.map(({ nombre, cantidad }) => (
                <Link
                  key={nombre}
                  to={`/Cartilla?especialidades=${encodeURIComponent(nombre)}`}
                  className="inline-flex items-center gap-2 bg-[#F4F7F7] hover:bg-[#E3F1EF] border-2 border-[#2D6A6A]/45 hover:border-[#2D6A6A] text-[#1A3D3D] rounded-full pl-4 pr-2 py-2 text-[15px] font-semibold transition-colors"
                >
                  {nombre}
                  <span className="bg-white text-[#2D6A6A] text-[14px] font-bold rounded-full min-w-[26px] h-[26px] px-2 flex items-center justify-center">{cantidad}</span>
                </Link>
              ))}
            </div>
            <div className="text-center mt-6">
              <Link to="/Cartilla" className="inline-flex items-center gap-1.5 text-[15px] font-bold text-[#2D6A6A] hover:text-[#1A3D3D] transition-colors">Ver todas en la Cartilla <ArrowRight className="w-4 h-4" /></Link>
            </div>
          </div>
        </section>
      )}

      {/* QUIÉNES SOMOS: la historia detrás del Portal, con la foto de Belén y su mamá */}
      <section className="bg-white">
        <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16 grid md:grid-cols-[0.9fr_1.1fr] gap-8 lg:gap-14 items-center">
          <div className="relative">
            <div className="absolute -top-8 -left-8 w-3/4 h-3/4 rounded-full bg-[#4DB6AC]/35 blur-[50px] pointer-events-none" />
            <div className="absolute -bottom-8 -right-6 w-1/2 h-1/2 rounded-full bg-[#FF9800]/30 blur-[50px] pointer-events-none" />
            <img src="/nosotros/belen-y-mama.webp" alt="Belén y su mamá, veterinaria, en el quirófano" width="1200" height="1000" loading="lazy" className="relative w-full aspect-[6/5] object-cover rounded-[28px] shadow-[0_20px_50px_rgba(26,61,61,0.15)]" />
          </div>
          <div>
            <p className="text-[14px] font-bold tracking-[0.15em] uppercase text-[#2D6A6A] mb-2">Quiénes somos</p>
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[26px] lg:text-[34px] tracking-tight leading-[1.1]">Portal Veterinario nació <span className="text-[#2D6A6A]">en casa.</span></h2>
            <p className="text-[16px] lg:text-[17px] text-[#4A5757] leading-relaxed mt-4">Mi mamá es veterinaria y siempre le recomendaban que se hiciera un Instagram, pero las redes sociales no iban ni con ella ni con su trabajo. Entonces le armé una página propia, y ahí pensé que esto les podía servir a muchos colegas más. Así arrancó una red pensada para conectar a un sector que necesita comunicarse mejor.</p>
            <Link to="/nosotros#foto" className="inline-flex items-center gap-2 bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white px-6 py-3.5 rounded-2xl text-[15px] font-semibold shadow-md transition-colors mt-6">
              Conocé la historia completa <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* PREGUNTAS FRECUENTES */}
      <section className="bg-[#F4F7F7]">
        <div className="max-w-3xl mx-auto px-6 py-12 lg:py-16">
          <TituloBloque etiqueta="Dudas comunes" titulo="Preguntas frecuentes" />
          <div className="space-y-6">
            {PREGUNTAS.map(({ grupo, items }) => (
              <div key={grupo}>
                <h3 className="font-['Montserrat'] font-bold text-[#2D6A6A] text-[15px] mb-2.5 px-1">{grupo}</h3>
                <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm divide-y divide-gray-100 px-5 lg:px-8">
                  {items.map(({ p, r }) => {
                    const estaAbierta = abierta === p;
                    return (
                      <div key={p}>
                        <button type="button" onClick={() => setAbierta(estaAbierta ? '' : p)} aria-expanded={estaAbierta} className="w-full flex items-center justify-between gap-4 py-5 text-left">
                          <span className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[17px]">{p}</span>
                          <ChevronDown className={`w-5 h-5 text-[#2D6A6A] shrink-0 transition-transform duration-300 ${estaAbierta ? 'rotate-180' : ''}`} />
                        </button>
                        <div className={`grid transition-all duration-300 ease-out ${estaAbierta ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                          <div className="overflow-hidden"><p className="text-[16px] text-[#4A5757] leading-relaxed pb-5">{r}</p></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <RenglonSugerencias className="mt-6" />
        </div>
      </section>

      {/* CIERRE */}
      <section className="bg-white">
        <div className="max-w-6xl mx-auto px-6 pb-14 lg:pb-20 pt-4">
          <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#E3F1EF] via-white to-[#FFF1DC] border border-white shadow-[0_20px_50px_rgba(26,61,61,0.10)] px-6 py-12 lg:px-12 lg:py-16 text-center">
            <div className="absolute -top-20 -left-16 w-64 h-64 rounded-full bg-[#4DB6AC] opacity-30 blur-[70px] pointer-events-none" />
            <div className="absolute -bottom-20 -right-16 w-72 h-72 rounded-full bg-[#FF9800] opacity-25 blur-[70px] pointer-events-none" />
            <p className="relative text-[14px] font-bold tracking-[0.2em] uppercase text-[#2D6A6A] mb-3">Portal Veterinario</p>
            <h2 className="relative font-['Montserrat'] font-black text-[#1A3D3D] text-[28px] lg:text-[40px] tracking-tight leading-[1.1]">Conectando talento <span className="text-[#2D6A6A]">con vocación.</span></h2>
            <p className="relative text-[16px] lg:text-[17px] text-[#4A5757] mt-3 max-w-md mx-auto">Si buscás atención para tu mascota, acá vas a encontrar al profesional indicado. Y si sos del mundo veterinario, sumate a la red.</p>
            <div className="relative flex flex-col sm:flex-row sm:justify-center gap-3 mt-8 max-w-sm sm:max-w-none mx-auto">
              <Link to="/Cartilla" className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#2D6A6A] to-[#1A3D3D] text-white px-8 py-4 rounded-full text-[16px] font-bold shadow-[0_12px_28px_rgba(45,106,106,0.35)] hover:-translate-y-0.5 transition-all">
                Buscar un profesional <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/Login?registro=elegir" className="inline-flex items-center justify-center gap-2 bg-white text-[#1A3D3D] border-2 border-[#1A3D3D]/15 hover:border-[#2D6A6A] px-8 py-4 rounded-full text-[16px] font-bold shadow-sm hover:-translate-y-0.5 transition-all">
                Sumate a la red
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
