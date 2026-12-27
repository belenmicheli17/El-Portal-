import React, { useEffect, useRef, useState } from 'react';
import CirculoCarga from './CirculoCarga';

// =====================================================================
// PANTALLA DE CARGA DEL PORTAL
// Primera vez del día: el logo se dibuja, sube el nombre y se entra por el portal
// (el arco crece, se engrosa y se funde; la página aparece adentro).
// El resto del día: un círculo de carga simple.
// =====================================================================

// "Central" de cargas: cuenta cuántas partes del sitio están esperando datos.
// Así la pantalla se muestra una sola vez aunque carguen varias cosas seguidas.
const central = { pedidos: 0, visible: false, oyentes: new Set() };
const avisar = () => central.oyentes.forEach((f) => f(central.pedidos));

// Tiempo mínimo a la vista (ms) según la versión, para que no se corte la entrada
const MINIMO = { completa: 1900, simple: 400 };

// Formas del logo (en una cajita de 100x100)
const PUERTA_AFUERA = 'M 18 85 V 45 A 32 32 0 0 1 50 13 A 32 32 0 0 1 82 45 V 85';
const PUERTA_ADENTRO = 'M 38 85 V 55 A 12 12 0 0 1 50 43 A 12 12 0 0 1 62 55 V 85';
// El interior del portal (abierto hacia abajo): por acá aparece la página
const PORTAL = 'M 18 160 V 45 A 32 32 0 0 1 82 45 V 160 Z';
// Brillo suave del lado de adentro del arco
const BRILLO = 'M 24 85 V 45 A 26 26 0 0 1 76 45 V 85';

// La versión completa va la primera vez del día; el resto del día, la simple
const CLAVE_DIA = 'pv-carga-dia';
// Respaldo en memoria por si el navegador bloquea localStorage y sessionStorage
let diaEnMemoria = null;
function elegirVersion() {
  let hoy = '';
  try { hoy = new Date().toLocaleDateString('sv'); } catch { hoy = String(new Date().toDateString()); }
  // Probamos guardar el día en este orden: localStorage, sessionStorage y, si ninguno anda, en memoria
  for (const lugar of ['localStorage', 'sessionStorage']) {
    try {
      const almacen = window[lugar];
      if (almacen.getItem(CLAVE_DIA) === hoy) return 'simple';
      almacen.setItem(CLAVE_DIA, hoy);
      return 'completa';
    } catch { /* este lugar está bloqueado: probamos el siguiente */ }
  }
  if (diaEnMemoria === hoy) return 'simple';
  diaEnMemoria = hoy;
  return 'completa';
}

// Mezcla dos colores hex (t de 0 a 1)
function mezcla(a, b, t) {
  const n = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * t).toString(16).padStart(2, '0')).join('');
}
const suave = (q) => 0.5 - 0.5 * Math.cos(Math.PI * q);

// ¿La pantalla de carga está tapando la página? (para no animar nada escondido atrás)
// eslint-disable-next-line react-refresh/only-export-components
export const hayCargaALaVista = () => central.visible;

// Lo que va en cada página mientras espera: un fondo liso (y avisa a la central)
export function CargaDemorada({ espera = 300 }) {
  useEffect(() => {
    let sumado = false;
    const sumar = () => { sumado = true; central.pedidos += 1; avisar(); };
    let t = null;
    // Si la pantalla ya está a la vista, se engancha al toque; si no, espera un instante
    if (central.visible) sumar(); else t = setTimeout(sumar, espera);
    return () => {
      if (t) clearTimeout(t);
      if (sumado) { central.pedidos -= 1; avisar(); }
    };
  }, [espera]);
  // z alto: tapa también el navbar y el footer mientras la página se arma
  return <div className="fixed inset-0 z-[99998] bg-[#F4F7F7]" />;
}

// Va una sola vez en App.jsx: decide cuándo mostrar la pantalla y cuándo salir
// Bienvenida: la primera vez del día se ve el portal completo aunque la página cargue rápido.
// Con "?verCarga" en la dirección se ve siempre (para probarla en cualquier dispositivo).
let bienvenida = null;
const conVerCarga = () => {
  try { return new URLSearchParams(window.location.search).has('verCarga'); } catch { return false; }
};
function hayBienvenida() {
  if (bienvenida === null) {
    bienvenida = conVerCarga() || elegirVersion() === 'completa';
  }
  return bienvenida;
}

export function CapaCarga() {
  const [fase, setFase] = useState(() => (hayBienvenida() ? 'entrando' : 'oculta')); // oculta | entrando | saliendo
  const [vuelta, setVuelta] = useState(0); // si vuelve a cargar en plena salida, arranca de nuevo
  const [version, setVersion] = useState('completa');
  const versionRef = useRef('completa');
  const faseRef = useRef(fase);
  const inicio = useRef(0);
  const salida = useRef(null);

  const cambiar = (f) => { faseRef.current = f; central.visible = f !== 'oculta'; setFase(f); };

  useEffect(() => {
    const oyente = (n) => {
      if (n > 0) {
        clearTimeout(salida.current);
        if (faseRef.current === 'oculta') {
          versionRef.current = elegirVersion();
          setVersion(versionRef.current);
          inicio.current = Date.now();
          cambiar('entrando');
        }
        else if (faseRef.current === 'saliendo') { inicio.current = Date.now(); setVuelta((v) => v + 1); cambiar('entrando'); }
      } else if (faseRef.current === 'entrando') {
        // Esperamos un toque por si enseguida arranca otra carga, y respetamos el mínimo
        const falta = Math.max(150, MINIMO[versionRef.current] - (Date.now() - inicio.current));
        clearTimeout(salida.current);
        salida.current = setTimeout(() => { if (central.pedidos === 0) cambiar('saliendo'); }, falta);
      }
    };
    central.oyentes.add(oyente);

    // Bienvenida: si arrancó mostrándose, sale apenas termina la entrada (o cuando termine de cargar)
    if (faseRef.current === 'entrando') {
      central.visible = true;
      inicio.current = Date.now();
      salida.current = setTimeout(() => { if (central.pedidos === 0) cambiar('saliendo'); }, MINIMO.completa);
    }
    return () => { central.oyentes.delete(oyente); clearTimeout(salida.current); };
  }, []);

  if (fase === 'oculta') return null;
  return <PantallaCarga key={vuelta} version={version} saliendo={fase === 'saliendo'} alTerminar={() => cambiar('oculta')} />;
}

// Lo que se ve
export default function PantallaCarga({ saliendo = false, alTerminar, version = 'completa' }) {
  const [medida, setMedida] = useState({ w: window.innerWidth, h: window.innerHeight });
  const arco = useRef(null);
  const brillo = useRef(null);
  const portal = useRef(null);
  const desenfoqueArco = useRef(null);
  const desenfoquePortal = useRef(null);
  const simple = version === 'simple';

  useEffect(() => {
    const r = () => setMedida({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);

  const s = 0.9; // tamaño del logo: 100 unidades = 90px
  const cx = medida.w / 2;
  const cy = medida.h / 2 - 40;
  const transformar = (k) => `translate(${cx} ${cy}) scale(${s * k}) translate(-50 -70)`;
  // El arco crece desde su centro (50,40)
  const Y = cy + (40 - 70) * s;
  const delArco = (k) => `translate(${cx} ${Y}) scale(${s * k}) translate(-50 -40)`;

  // Salida: el arco crece, se engrosa y se funde con el fondo; la página aparece dentro del portal
  useEffect(() => {
    if (!saliendo) return;
    // Con ?verCarga se ve la animación aunque el dispositivo tenga "reducir movimiento" (solo para probar)
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches && !conVerCarga();
    if (quieto || simple) { const t = setTimeout(() => alTerminar?.(), 350); return () => clearTimeout(t); }
    const { w, h } = medida;
    const kFin = 1.25 * Math.max(w / 2 / (32 * s), Y / (27 * s), (h - Y) / (45 * s));
    const duracion = 1700;
    const arranque = performance.now();
    const trazos = arco.current ? [...arco.current.querySelectorAll('path')] : [];
    let cuadro;
    const paso = (ahora) => {
      const u = Math.min(1, Math.max(0, (ahora - arranque) / duracion));
      const k = Math.pow(kFin, Math.pow(u, 1.15));
      const q = suave(u);
      const m = Math.min(1, q * 1.3);
      const color = m < 0.5 ? mezcla('#1A3D3D', '#7FBFB7', m / 0.5) : mezcla('#7FBFB7', '#F4F7F7', (m - 0.5) / 0.5);
      arco.current?.setAttribute('transform', delArco(k));
      arco.current?.setAttribute('opacity', Math.max(0, 1 - q * 1.05));
      desenfoqueArco.current?.setAttribute('stdDeviation', (q * 7).toFixed(2));
      trazos.forEach((t) => { t.setAttribute('stroke', color); t.setAttribute('stroke-width', (12 * (1 + q * 1.2)).toFixed(2)); });
      brillo.current?.setAttribute('transform', delArco(k));
      brillo.current?.setAttribute('opacity', (Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.2) / 0.7))) * 0.75).toFixed(3));
      const kp = Math.max(0.001, 0.9 * k * suave(Math.min(1, Math.max(0, (u - 0.28) / 0.5))));
      portal.current?.setAttribute('transform', delArco(kp));
      desenfoquePortal.current?.setAttribute('stdDeviation', (14 / (s * kp)).toFixed(2));
      if (u < 1) cuadro = requestAnimationFrame(paso);
      else alTerminar?.();
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saliendo]);

  // Versión simple (el resto del día): círculo de carga que se dibuja, gira y pasa de petróleo a esmeralda
  if (simple) {
    return (
      <div
        className={`pc-simple fixed inset-0 z-[99999] flex items-center justify-center bg-[#F4F7F7] ${saliendo ? 'pc-saliendo' : ''}`}
        style={{ pointerEvents: saliendo ? 'none' : 'auto' }}
        role="status"
        aria-busy={!saliendo}
      >
        <span className="sr-only">Cargando…</span>
        <CirculoCarga className="w-14 h-14" marca silencioso />
        <style>{`
          .pc-simple { animation: pcAparece .25s ease backwards; transition: opacity .3s ease; }
          .pc-simple.pc-saliendo { opacity: 0; }
          @keyframes pcAparece { from { opacity: 0; } }
        `}</style>
      </div>
    );
  }

  const renglones = ['Portal', 'Veterinario'];
  let n = 0;

  return (
    <div
      className={`pc-raiz fixed inset-0 z-[99999] ${saliendo ? 'pc-saliendo' : ''} ${conVerCarga() ? 'pc-forzar' : ''}`}
      style={{ pointerEvents: saliendo ? 'none' : 'auto' }}
      role="status"
      aria-busy={!saliendo}
    >
      {/* Para lectores de pantalla */}
      <span className="sr-only">Cargando…</span>

      <svg width={medida.w} height={medida.h} className="absolute inset-0" aria-hidden="true">
        <defs>
          <filter id="pc-f-arco" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur ref={desenfoqueArco} stdDeviation="0" /></filter>
          <filter id="pc-f-portal" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur ref={desenfoquePortal} stdDeviation="2" /></filter>
          <filter id="pc-f-brillo" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3" /></filter>
          <mask id="pc-mascara" maskUnits="userSpaceOnUse" x="0" y="0" width={medida.w} height={medida.h}>
            <rect width={medida.w} height={medida.h} fill="white" />
            <path ref={portal} d={PORTAL} transform={delArco(0.001)} fill="black" filter="url(#pc-f-portal)" />
          </mask>
        </defs>
        <g mask="url(#pc-mascara)">
          <rect width={medida.w} height={medida.h} fill="#F4F7F7" />
          <g transform={transformar(1)}>
            <g className="pc-logo">
              <path className="pc-base" d={PUERTA_ADENTRO} stroke="#2D6A6A" strokeWidth="12" strokeLinecap="round" fill="none" />
              <path className="pc-trazo" d={PUERTA_ADENTRO} pathLength="1" stroke="#2D6A6A" strokeWidth="12" strokeLinecap="round" fill="none" />
            </g>
          </g>
          {/* La puerta de afuera va aparte: es la que se abre y crece al salir */}
          <g ref={arco} transform={delArco(1)} filter="url(#pc-f-arco)">
            <path className="pc-base" d={PUERTA_AFUERA} stroke="#1A3D3D" strokeWidth="12" strokeLinecap="round" fill="none" />
            <path className="pc-trazo" d={PUERTA_AFUERA} pathLength="1" stroke="#1A3D3D" strokeWidth="12" strokeLinecap="round" fill="none" />
          </g>
        </g>
        <g ref={brillo} transform={delArco(1)} opacity="0" filter="url(#pc-f-brillo)">
          <path d={BRILLO} stroke="#FFFFFF" strokeWidth="7" strokeLinecap="round" fill="none" />
        </g>
      </svg>

      {/* Nombre como en el logo del menú: dos renglones, letra por letra */}
      <div
        className="pc-marca absolute left-0 right-0 grid justify-center font-['Montserrat'] font-extrabold text-[#1A3D3D] text-[22px] tracking-tighter"
        style={{ top: cy + 15 * s + 18 }}
      >
        {renglones.map((r, j) => (
          <span key={r} className="pc-renglon">
            {r.split('').map((letra) => (
              <span key={n} className="pc-letra" style={{ animationDelay: `${0.9 + (n++) * 0.03}s` }}>{letra}</span>
            ))}
            {j === 1 && (
              <span className="pc-letra text-[#2D6A6A]" style={{ animationDelay: `${0.9 + (n++) * 0.03}s` }}>
                <span className="pc-punto">.</span>
              </span>
            )}
          </span>
        ))}
      </div>

      <style>{`
        .pc-trazo { stroke-dasharray: 1; stroke-dashoffset: 1; animation: pcDibujo 1.1s cubic-bezier(.37,0,.63,1) .1s forwards; }
        .pc-base { opacity: 0; animation: pcBase .35s ease forwards; }
        .pc-logo { transform-box: fill-box; transform-origin: 50% 80%; transition: opacity .7s ease, transform .8s cubic-bezier(.4,0,.2,1); }
        .pc-renglon { display: block; overflow: hidden; line-height: .95; padding: .04em .3em .2em 0; margin: 0 -.3em -.08em 0; }
        .pc-letra { display: inline-block; transform: translateY(160%); animation: pcLetra .6s cubic-bezier(.2,.8,.2,1) forwards; }
        .pc-punto { display: inline-block; transform-origin: 50% 75%; animation: pcPunto 2.6s ease-in-out 2.4s infinite; }
        .pc-marca { transition: opacity .7s ease, transform .8s cubic-bezier(.4,0,.2,1); }
        .pc-saliendo .pc-marca { opacity: 0; transform: translateY(10px); }
        .pc-saliendo .pc-logo { opacity: 0; transform: scale(.94); }
        @keyframes pcDibujo { to { stroke-dashoffset: 0; } }
        @keyframes pcBase { to { opacity: .1; } }
        @keyframes pcLetra { to { transform: none; } }
        @keyframes pcPunto { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.25); opacity: .65; } }
        @media (prefers-reduced-motion: reduce) {
          .pc-raiz:not(.pc-forzar) :is(.pc-trazo, .pc-letra, .pc-punto, .pc-base) { animation: none !important; stroke-dashoffset: 0; transform: none; opacity: 1; }
          .pc-raiz:not(.pc-forzar) { transition: opacity .35s ease; }
          .pc-saliendo.pc-raiz:not(.pc-forzar) { opacity: 0; }
        }
      `}</style>
    </div>
  );
}
