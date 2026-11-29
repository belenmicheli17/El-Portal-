import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { Stethoscope, Hospital, MapPin, PawPrint, Siren, ChevronRight, ChevronDown, ArrowRight, Search, ShieldCheck, MessageCircle, Check, Briefcase, Users } from 'lucide-react';
import { db } from '../firebase';
import BarraCupos from '../components/BarraCupos';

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
      const avance = Math.min(1, (ahora - inicio) / duracion);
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
    try { return JSON.parse(localStorage.getItem('numerosPortal')) || { profesionales: 0, clinicas: 0, provincias: 0, guardias: 0, porProvincia: [] }; } catch { return { profesionales: 0, clinicas: 0, provincias: 0, guardias: 0, porProvincia: [] }; }
  });
  useEffect(() => {
    let cancelado = false;
    (async () => {
      try {
        const [pros, clis] = await Promise.all([getDocs(collection(db, 'profesionales')), getDocs(collection(db, 'clinicas'))]);
        const visibles = (snap) => snap.docs.map((d) => d.data()).filter((p) => p.visible !== false && (p.nombre || '').trim());
        const listaPros = visibles(pros);
        const listaClis = visibles(clis);
        const provincias = new Set([...listaPros, ...listaClis].map((p) => (p.provincia || '').trim()).filter(Boolean));
        const guardias = listaClis.filter((c) => c.guardia24hs === true).length;
        const cuenta = {};
        [...listaPros, ...listaClis].forEach((p) => { const n = (p.provincia || '').trim(); if (n) cuenta[n] = (cuenta[n] || 0) + 1; });
        const porProvincia = Object.entries(cuenta).map(([nombre, cantidad]) => ({ nombre, cantidad })).sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre));
        const nuevos = { profesionales: listaPros.length, clinicas: listaClis.length, provincias: provincias.size, guardias, porProvincia };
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

const PASOS_USO = [
  { Icono: Search, titulo: 'Buscás', texto: 'Por especialidad, zona o tipo de animal.' },
  { Icono: ShieldCheck, titulo: 'Ves un perfil verificado', texto: 'Cada perfil lo revisó una persona antes de aparecer.' },
  { Icono: MessageCircle, titulo: 'Escribís directo', texto: 'Por WhatsApp o mail, sin intermediarios.' }
];

const PARA_TUTORES = [
  { t: 'Perfiles verificados', d: 'Antes de aparecer, se revisa la matrícula y el título de cada uno.' },
  { t: 'Por especialidad y animal', d: 'Desde perros y gatos hasta exóticos y animales de campo.' },
  { t: 'Guardias, domicilio y consulta virtual', d: 'Filtrás según lo que necesitás hoy.' },
  { t: 'Gratis y sin cuenta', d: 'Buscás y escribís directo al profesional o a la clínica.' }
];

const PARA_VETERINARIOS = [
  { t: 'Que te encuentren', d: 'Los tutores buscan por especialidad, zona y animal, y te escriben directo.' },
  { t: 'Bolsa de trabajo', d: 'Publicá búsquedas o postulate. El contacto se ve solo entre cuentas verificadas.' },
  { t: 'Cartilla de colegas', d: 'Encontrá especialistas para derivar casos.' },
  { t: 'Hoy es gratis', d: 'Sumarte a Portal Veterinario no tiene costo.' }
];

const PREGUNTAS = [
  { p: '¿Es gratis? ¿Tengo que registrarme?', r: 'Para buscar es gratis y no necesitás cuenta: buscás en la Cartilla y escribís directo al profesional o a la clínica. Y si querés sumarte, hoy también es gratis.' },
  { p: '¿Cómo sé que el profesional es real?', r: 'Antes de aparecer en la Cartilla, cada perfil se revisa a mano: la matrícula y el título o carnet tienen que coincidir.' },
  { p: '¿Hay guardias o atención de urgencia?', r: 'Sí. En la Cartilla filtrá por «Guardia 24hs» o «Urgencia a domicilio».' },
  { p: '¿Puedo ser parte si soy estudiante o tengo una clínica?', r: 'Sí. Podés registrarte como profesional, clínica o estudiante. Cada tipo de cuenta tiene su propio perfil.' },
  { p: '¿Quién ve mi teléfono y mi mail?', r: 'Lo elegís vos. La foto de tu título no se muestra nunca.' }
];

// Título de cada bloque (mismo estilo que /nosotros)
function TituloBloque({ etiqueta, titulo, centrado = true }) {
  return (
    <div className={`mb-8 lg:mb-10 ${centrado ? 'text-center' : ''}`}>
      <p className="text-[13px] font-bold tracking-[0.15em] uppercase text-[#2D6A6A] mb-2">{etiqueta}</p>
      <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[26px] lg:text-[34px] tracking-tight leading-[1.1]">{titulo}</h2>
      <div className={`w-10 h-[3px] bg-[#2D6A6A] rounded-full mt-3 ${centrado ? 'mx-auto' : ''}`} />
    </div>
  );
}

// Lista de beneficios con tilde, para las dos columnas
function ListaBeneficios({ items, tilde }) {
  return (
    <ul className="space-y-3.5">
      {items.map(({ t, d }) => (
        <li key={t} className="flex gap-3">
          <span className={`mt-0.5 w-6 h-6 shrink-0 rounded-full flex items-center justify-center ${tilde}`}><Check className="w-3.5 h-3.5 text-white" /></span>
          <p className="text-[15px] text-[#666666] leading-snug"><strong className="block text-[#1A3D3D] font-bold">{t}</strong>{d}</p>
        </li>
      ))}
    </ul>
  );
}

const TITULO = 'Portal Veterinario | La red profesional para medicina veterinaria';
const DESCRIPCION = 'La red profesional exclusiva para medicina veterinaria: perfiles verificados, Cartilla de colegas, Bolsa de trabajo y guardias 24 hs. Conectando talento con vocación.';

export default function Inicio() {
  const numeros = useNumeros();
  const [abierta, setAbierta] = useState(-1);
  const provincias = numeros.porProvincia || [];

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
      <header className="relative overflow-hidden">
        {/* Burbujas: en el celu quedan en esquinas opuestas para que entre ellas se vea el blanco */}
        <div className="absolute top-[-6%] left-[-28%] w-[280px] h-[280px] lg:top-[-20%] lg:left-[-12%] lg:w-[560px] lg:h-[560px] bg-[#FF9800]/40 rounded-full blur-[70px] lg:blur-[110px] pointer-events-none" />
        <div className="absolute top-[42%] right-[-32%] w-[280px] h-[280px] lg:top-[0%] lg:right-[-12%] lg:w-[680px] lg:h-[680px] bg-[#4DB6AC]/35 rounded-full blur-[70px] lg:blur-[110px] pointer-events-none" />
        <div className="max-w-6xl mx-auto px-6 pt-10 pb-14 lg:pt-16 lg:pb-20 relative grid lg:grid-cols-[1.15fr_1fr] gap-8 items-center">
          <div>
            <h1 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[30px] lg:text-[48px] tracking-tighter leading-[1.05]">
              La red profesional <span className="text-[#2D6A6A]">exclusiva para medicina veterinaria.</span>
            </h1>
            <p className="text-[#666666] text-[16px] lg:text-[18px] leading-relaxed mt-4">Conectando talento con vocación.</p>
            <div className="mt-6 lg:mt-8 max-w-md">
              <div className="grid grid-cols-3 gap-2.5 lg:gap-3">
                {[
                  { valor: numeros.profesionales, texto: 'profesionales verificados', Icono: Stethoscope },
                  { valor: numeros.clinicas, texto: 'clínicas verificadas', Icono: Hospital },
                  { valor: numeros.provincias, texto: 'provincias', Icono: MapPin }
                ].map(({ valor, texto, Icono }) => (
                  <div key={texto} className="bg-white/80 backdrop-blur-sm border border-white shadow-[0_10px_30px_rgba(26,61,61,0.06)] rounded-2xl px-3 lg:px-4 py-3.5 lg:py-4">
                    <Icono className="w-5 h-5 text-[#2D6A6A] mb-3" />
                    <p className="font-['Montserrat'] font-black text-[#1A3D3D] text-[26px] lg:text-[34px] leading-none"><Contador valor={valor} /></p>
                    <p className="text-[#666666] text-[13px] font-medium mt-2 leading-snug">{texto}</p>
                  </div>
                ))}
              </div>
              {/* Urgencia: misma tarjeta blanca que los números y pegada a ellos. Solo aparece si hay al menos una clínica con guardia 24 hs. */}
              {numeros.guardias > 0 && (
                <Link
                  to="/Cartilla?guardia24hs=true"
                  className="mt-2.5 lg:mt-3 flex items-center gap-3 bg-white/80 hover:bg-white backdrop-blur-sm border border-white shadow-[0_10px_30px_rgba(26,61,61,0.06)] rounded-2xl px-3 py-2.5 transition-colors"
                >
                  <span className="w-9 h-9 rounded-xl bg-[#FDECEC] flex items-center justify-center shrink-0"><Siren className="w-5 h-5 text-[#C0392B]" /></span>
                  <span className="flex-1 text-[14px] font-bold text-[#1A3D3D] leading-tight">Necesito atención de urgencia</span>
                  <ChevronRight className="w-5 h-5 text-[#2D6A6A] shrink-0" />
                </Link>
              )}
            </div>
          </div>
          {/* Ilustración provisional (la de la Cartilla): se cambia por una propia de la inicio */}
          <div className="hidden lg:flex items-center justify-center">
            <img
              src="/cartilla-hero-ilustracion.svg"
              alt=""
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className="w-full max-w-[460px] h-auto select-none pointer-events-none"
            />
          </div>
        </div>
      </header>

      {/* DOS CAMINOS sobre fondo blanco, para que las cajas de color resalten */}
      <section className="relative z-10 -mt-8 bg-white rounded-t-[32px] shadow-[0_-10px_30px_rgba(26,61,61,0.04)]">
        <div className="max-w-6xl mx-auto px-6 pt-6 pb-12 lg:pt-10 lg:pb-16 grid md:grid-cols-2 gap-3 lg:gap-5">
          <div className="relative overflow-hidden rounded-[22px] bg-[#E3F1EF] p-5 lg:p-7 flex flex-col">
            <div className="absolute -right-10 -top-12 w-40 h-40 rounded-full bg-[#4DB6AC] opacity-40 blur-[40px] pointer-events-none" />
            <div className="relative flex items-center gap-3">
              <div className="w-11 h-11 shrink-0 rounded-2xl bg-[#4DB6AC] flex items-center justify-center"><PawPrint className="w-6 h-6 text-white" /></div>
              <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[20px] lg:text-[24px] tracking-tight leading-[1.1]">Busco atención para mi mascota</h2>
            </div>
            <p className="relative text-[#555555] text-[15px] leading-relaxed mt-3">Especialistas y clínicas con perfiles verificados. No necesitás cuenta.</p>
            <div className="relative flex justify-end mt-auto pt-5">
              <Link to="/Cartilla" className="inline-flex items-center gap-2 bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white px-6 py-3.5 rounded-2xl text-[14px] font-semibold shadow-md transition-colors">
                Buscar un profesional <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-[22px] bg-[#FFF1DC] p-5 lg:p-7 flex flex-col">
            <div className="absolute -right-10 -top-12 w-40 h-40 rounded-full bg-[#FF9800] opacity-30 blur-[40px] pointer-events-none" />
            <div className="relative flex items-center gap-3">
              <div className="w-11 h-11 shrink-0 rounded-2xl bg-[#FF9800] flex items-center justify-center"><Stethoscope className="w-6 h-6 text-white" /></div>
              <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[20px] lg:text-[24px] tracking-tight leading-[1.1]">Soy parte del mundo veterinario</h2>
            </div>
            <p className="relative text-[#555555] text-[15px] leading-relaxed mt-3">Profesional, clínica o estudiante: armá tu perfil verificado y conectá con colegas.</p>
            <div className="relative flex flex-wrap gap-2 mt-3">
              {['Bolsa de trabajo', 'Cartilla de colegas'].map((t) => (
                <span key={t} className="bg-white/80 text-[#1A3D3D] text-[13px] font-medium px-3 py-1.5 rounded-full">{t}</span>
              ))}
            </div>
            <div className="relative flex justify-end mt-auto pt-5">
              <Link to="/Login?registro=elegir" className="inline-flex items-center gap-2 bg-[#1A3D3D] hover:bg-[#2D6A6A] text-white px-6 py-3.5 rounded-2xl text-[14px] font-semibold shadow-md transition-colors">
                Sumate <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* CÓMO FUNCIONA (para quien busca) */}
      <section className="bg-[#F4F7F7]">
        <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
          <TituloBloque etiqueta="Cómo funciona" titulo="Encontrar atención es simple" />
          <ol className="grid md:grid-cols-3 gap-3 lg:gap-5">
            {PASOS_USO.map(({ Icono, titulo, texto }, i) => (
              <li key={titulo} className="bg-white rounded-[22px] border border-gray-100 shadow-sm p-5 lg:p-6 flex md:block gap-4 items-start">
                <div className="w-11 h-11 shrink-0 rounded-2xl bg-[#2D6A6A]/10 flex items-center justify-center md:mb-4"><Icono className="w-5 h-5 text-[#2D6A6A]" /></div>
                <div>
                  <p className="text-[13px] font-bold text-[#4DB6AC]">PASO {i + 1}</p>
                  <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[17px] lg:text-[18px] mt-0.5">{titulo}</h3>
                  <p className="text-[15px] text-[#666666] leading-relaxed mt-1">{texto}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* DOS COLUMNAS: qué encuentra cada uno */}
      <section className="bg-white">
        <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
          <TituloBloque etiqueta="Un lugar para cada uno" titulo="Pensado para quien cuida y para quien atiende" />
          <div className="grid md:grid-cols-2 gap-3 lg:gap-5">
            <div className="rounded-[22px] bg-[#E3F1EF] p-5 lg:p-7 flex flex-col">
              <p className="text-[13px] font-bold tracking-[0.15em] uppercase text-[#2D6A6A] mb-1">Para tutores</p>
              <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[20px] lg:text-[22px] tracking-tight mb-4">Encontrá el cuidado que tu mascota necesita</h3>
              <ListaBeneficios items={PARA_TUTORES} tilde="bg-[#4DB6AC]" />
              <div className="flex justify-end mt-auto pt-6">
                <Link to="/Cartilla" className="inline-flex items-center gap-2 bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white px-6 py-3.5 rounded-2xl text-[14px] font-semibold shadow-md transition-colors">
                  Buscar un profesional <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
            <div className="rounded-[22px] bg-[#FFF1DC] p-5 lg:p-7 flex flex-col">
              <p className="text-[13px] font-bold tracking-[0.15em] uppercase text-[#B86E00] mb-1">Para el ámbito veterinario</p>
              <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[20px] lg:text-[22px] tracking-tight mb-4">Una red solo para el sector</h3>
              <ListaBeneficios items={PARA_VETERINARIOS} tilde="bg-[#FF9800]" />
              <div className="mt-5">
                <BarraCupos integrada claro etiqueta="Profesionales" color="#E08600" pie={null} />
              </div>
              <div className="flex justify-end mt-auto pt-2">
                <Link to="/Login?registro=elegir" className="inline-flex items-center gap-2 bg-[#1A3D3D] hover:bg-[#2D6A6A] text-white px-6 py-3.5 rounded-2xl text-[14px] font-semibold shadow-md transition-colors">
                  Sumate <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* VERIFICACIÓN */}
      <section className="bg-[#F4F7F7]">
        <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
          <div className="relative overflow-hidden rounded-[24px] bg-white border border-gray-100 shadow-sm p-6 lg:p-10 grid lg:grid-cols-[1fr_1.2fr] gap-6 lg:gap-10 items-center">
            <div className="absolute -left-10 -bottom-16 w-52 h-52 rounded-full bg-[#4DB6AC] opacity-25 blur-[50px] pointer-events-none" />
            <div className="relative">
              <span className="inline-flex items-center gap-1.5 bg-[#2D6A6A] text-white text-[13px] font-bold px-3 py-1.5 rounded-full mb-4"><ShieldCheck className="w-4 h-4" /> Verificado</span>
              <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[24px] lg:text-[30px] tracking-tight leading-[1.1]">Cada perfil lo revisa <span className="text-[#2D6A6A]">una persona.</span></h2>
              <p className="text-[15px] text-[#666666] leading-relaxed mt-3">Sin matrícula y título que coincidan, nadie aparece en la Cartilla. Tus documentos son privados y no se muestran nunca.</p>
              <Link to="/nosotros?seccion=como-funciona" className="inline-flex items-center gap-1.5 mt-4 text-[14px] font-bold text-[#2D6A6A] hover:text-[#1A3D3D] transition-colors">
                Ver cómo verificamos <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <ol className="relative space-y-2.5">
              {[
                'Pedimos matrícula y foto del título o carnet.',
                'Una persona lo revisa a mano, en 24 a 48 hs.',
                'Recién ahí el perfil aparece con el sello de verificado.'
              ].map((t, i) => (
                <li key={t} className="flex items-center gap-3 bg-[#F4F7F7] rounded-2xl px-4 py-3">
                  <span className="w-8 h-8 shrink-0 rounded-full bg-white border-2 border-[#4DB6AC] text-[#2D6A6A] font-['Montserrat'] font-black text-[14px] flex items-center justify-center">{i + 1}</span>
                  <span className="text-[15px] text-[#1A3D3D] font-medium leading-snug">{t}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* VETERINARIOS POR PROVINCIA (solo las que ya tienen perfiles) */}
      {provincias.length > 0 && (
        <section className="bg-white">
          <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
            <TituloBloque etiqueta="En todo el país" titulo="Veterinarios por provincia" />
            <div className="flex flex-wrap justify-center gap-2 lg:gap-3">
              {provincias.map(({ nombre, cantidad }) => (
                <Link
                  key={nombre}
                  to={`/Cartilla?zonas=${encodeURIComponent(nombre)}`}
                  className="inline-flex items-center gap-2 bg-[#F4F7F7] hover:bg-[#E3F1EF] border border-gray-200 hover:border-[#2D6A6A]/40 text-[#1A3D3D] rounded-full pl-4 pr-2 py-2 text-[14px] font-semibold transition-colors"
                >
                  {nombre}
                  <span className="bg-white text-[#2D6A6A] text-[13px] font-bold rounded-full min-w-[26px] h-[26px] px-2 flex items-center justify-center">{cantidad}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* PREGUNTAS FRECUENTES */}
      <section className="bg-[#F4F7F7]">
        <div className="max-w-3xl mx-auto px-6 py-12 lg:py-16">
          <TituloBloque etiqueta="Dudas comunes" titulo="Preguntas frecuentes" />
          <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm divide-y divide-gray-100 px-5 lg:px-8">
            {PREGUNTAS.map(({ p, r }, i) => {
              const estaAbierta = abierta === i;
              return (
                <div key={p}>
                  <button type="button" onClick={() => setAbierta(estaAbierta ? -1 : i)} aria-expanded={estaAbierta} className="w-full flex items-center justify-between gap-4 py-5 text-left">
                    <span className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[16px] lg:text-[17px]">{p}</span>
                    <ChevronDown className={`w-5 h-5 text-[#2D6A6A] shrink-0 transition-transform duration-300 ${estaAbierta ? 'rotate-180' : ''}`} />
                  </button>
                  <div className={`grid transition-all duration-300 ease-out ${estaAbierta ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                    <div className="overflow-hidden"><p className="text-[15px] lg:text-[16px] text-[#666666] leading-relaxed pb-5">{r}</p></div>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-center text-[14px] text-[#666666] mt-5">¿Querés saber más? <Link to="/nosotros" className="font-bold text-[#2D6A6A] hover:text-[#1A3D3D]">Conocé quiénes somos</Link></p>
        </div>
      </section>

      {/* CIERRE */}
      <section className="bg-white">
        <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
          <div className="relative overflow-hidden rounded-[28px] bg-[#F4F7F7] p-8 lg:p-12 text-center">
            <div className="absolute -top-16 -left-12 w-56 h-56 rounded-full bg-[#FF9800] opacity-25 blur-[60px] pointer-events-none" />
            <div className="absolute -bottom-16 -right-12 w-64 h-64 rounded-full bg-[#4DB6AC] opacity-30 blur-[60px] pointer-events-none" />
            <h2 className="relative font-['Montserrat'] font-black text-[#1A3D3D] text-[26px] lg:text-[34px] tracking-tight leading-[1.1]">Conectando talento <span className="text-[#2D6A6A]">con vocación.</span></h2>
            <div className="relative flex flex-col sm:flex-row sm:justify-center gap-3 mt-6">
              <Link to="/Cartilla" className="inline-flex items-center justify-center gap-2 bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white px-7 py-3.5 rounded-2xl text-[14px] font-semibold shadow-md transition-colors">
                <PawPrint className="w-4 h-4" /> Buscar un profesional
              </Link>
              <Link to="/Login?registro=elegir" className="inline-flex items-center justify-center gap-2 bg-[#1A3D3D] hover:bg-[#2D6A6A] text-white px-7 py-3.5 rounded-2xl text-[14px] font-semibold shadow-md transition-colors">
                <Stethoscope className="w-4 h-4" /> Sumate
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
