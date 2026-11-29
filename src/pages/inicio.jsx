import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { Stethoscope, Hospital, MapPin, PawPrint, Siren, ChevronRight, ArrowRight } from 'lucide-react';
import { db } from '../firebase';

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
    try { return JSON.parse(localStorage.getItem('numerosPortal')) || { profesionales: 0, clinicas: 0, provincias: 0, guardias: 0 }; } catch { return { profesionales: 0, clinicas: 0, provincias: 0, guardias: 0 }; }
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
        const nuevos = { profesionales: listaPros.length, clinicas: listaClis.length, provincias: provincias.size, guardias };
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

const TITULO = 'Portal Veterinario | La red profesional para medicina veterinaria';
const DESCRIPCION = 'La red profesional exclusiva para medicina veterinaria: perfiles verificados, Cartilla de colegas, Bolsa de trabajo y guardias 24 hs. Conectando talento con vocación.';

export default function Inicio() {
  const numeros = useNumeros();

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
      {/* HERO: frase de marca, números en vivo e ilustración (solo PC) */}
      <header className="relative overflow-hidden">
        <div className="absolute top-[-20%] left-[-15%] w-[320px] lg:w-[600px] h-[320px] lg:h-[600px] bg-[#FF9800]/20 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute top-[0%] right-[-15%] w-[360px] lg:w-[700px] h-[360px] lg:h-[700px] bg-[#4DB6AC]/30 rounded-full blur-[120px] pointer-events-none" />
        <div className="max-w-6xl mx-auto px-6 pt-10 pb-8 lg:pt-16 lg:pb-16 relative grid lg:grid-cols-[1.15fr_1fr] gap-8 items-center">
          <div>
            <h1 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[30px] lg:text-[48px] tracking-tighter leading-[1.05]">
              La red profesional <span className="text-[#2D6A6A]">exclusiva para medicina veterinaria.</span>
            </h1>
            <p className="text-[#666666] text-[16px] lg:text-[18px] leading-relaxed mt-4">Conectando talento con vocación.</p>
            <div className="grid grid-cols-3 gap-2.5 lg:gap-4 mt-6 lg:mt-8 max-w-md">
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
          </div>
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

      {/* URGENCIA: solo aparece si hay al menos una clínica con guardia 24 hs. En PC cuelga del borde del hero. */}
      {numeros.guardias > 0 && (
        <div className="max-w-6xl mx-auto px-6 relative z-10 lg:flex lg:justify-center lg:-mt-7">
          <Link
            to="/Cartilla?guardia24hs=true"
            className="flex items-center gap-3 bg-[#FDECEC] hover:bg-[#FBDCDC] border border-[#F09595] text-[#791F1F] rounded-2xl px-5 py-3.5 shadow-[0_8px_24px_rgba(163,45,45,0.12)] transition-colors"
          >
            <Siren className="w-5 h-5 text-[#A32D2D] shrink-0" />
            <span className="flex-1">
              <span className="block text-[14px] font-bold leading-tight">Necesito atención de urgencia</span>
              <span className="block text-[13px]">Guardias 24 hs cerca tuyo</span>
            </span>
            <ChevronRight className="w-5 h-5 shrink-0" />
          </Link>
        </div>
      )}

      {/* DOS CAMINOS: tutores y mundo veterinario */}
      <section className="max-w-6xl mx-auto px-6 pt-5 pb-12 lg:pt-8 lg:pb-16 grid md:grid-cols-2 gap-4 lg:gap-5">
        <div className="relative overflow-hidden rounded-[24px] bg-[#E3F1EF] p-6 lg:p-8">
          <div className="absolute -right-10 -top-12 w-44 h-44 rounded-full bg-[#4DB6AC] opacity-40 blur-[40px] pointer-events-none" />
          <div className="relative w-11 h-11 rounded-2xl bg-[#4DB6AC] flex items-center justify-center mb-4"><PawPrint className="w-6 h-6 text-white" /></div>
          <h2 className="relative font-['Montserrat'] font-black text-[#1A3D3D] text-[22px] lg:text-[26px] tracking-tight leading-[1.1]">Busco atención para mi mascota</h2>
          <p className="relative text-[#555555] text-[15px] leading-relaxed mt-2 mb-5">Especialistas y clínicas con perfiles verificados. No necesitás cuenta.</p>
          <Link to="/Cartilla" className="relative inline-flex items-center gap-2 bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white px-6 py-3.5 rounded-2xl text-[14px] font-semibold shadow-md transition-colors">
            Buscar un profesional <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="relative overflow-hidden rounded-[24px] bg-[#FFF1DC] p-6 lg:p-8">
          <div className="absolute -right-10 -top-12 w-44 h-44 rounded-full bg-[#FF9800] opacity-30 blur-[40px] pointer-events-none" />
          <div className="relative w-11 h-11 rounded-2xl bg-[#FF9800] flex items-center justify-center mb-4"><Stethoscope className="w-6 h-6 text-white" /></div>
          <h2 className="relative font-['Montserrat'] font-black text-[#1A3D3D] text-[22px] lg:text-[26px] tracking-tight leading-[1.1]">Soy parte del mundo veterinario</h2>
          <p className="relative text-[#555555] text-[15px] leading-relaxed mt-2 mb-4">Profesional, clínica o estudiante: armá tu perfil verificado y conectá con colegas.</p>
          <div className="relative flex flex-wrap gap-2 mb-5">
            {['Perfil verificado', 'Bolsa de trabajo', 'Cartilla de colegas'].map((t) => (
              <span key={t} className="bg-white/80 text-[#1A3D3D] text-[13px] font-medium px-3 py-1.5 rounded-full">{t}</span>
            ))}
          </div>
          <Link to="/Login?registro=elegir" className="relative inline-flex items-center gap-2 bg-[#1A3D3D] hover:bg-[#2D6A6A] text-white px-6 py-3.5 rounded-2xl text-[14px] font-semibold shadow-md transition-colors">
            Sumate <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
