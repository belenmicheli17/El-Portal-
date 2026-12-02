import React, { useEffect, useRef, useState } from 'react';

// =====================================================================
// PANTALLA DE CARGA DEL PORTAL
// 1. Las dos puertas del logo se dibujan desde abajo, las dos patas a la vez.
// 2. La puerta de adentro se "enciende" en turquesa y late suave mientras espera.
// 3. Aparece "Portal Veterinario." letra por letra y el punto salta al final.
// 4. Cuando la página está lista, entrás a través de la puerta: la cámara se mete
//    por el hueco turquesa y la página aparece del otro lado.
// =====================================================================

// "Central" de cargas: cuenta cuántas partes del sitio están esperando datos.
// Así la pantalla se muestra una sola vez aunque carguen varias cosas seguidas.
const central = { pedidos: 0, visible: false, oyentes: new Set() };
const avisar = () => central.oyentes.forEach((f) => f(central.pedidos));

// Tiempo mínimo a la vista (ms): para que la animación de entrada no quede cortada
const MINIMO = 1500;

// Formas del logo (en una cajita de 100x100). Cada puerta va en dos mitades
// que arrancan abajo y se juntan arriba en el medio.
const PUERTA_AFUERA = ['M 18 85 V 45 A 32 32 0 0 1 50 13', 'M 82 85 V 45 A 32 32 0 0 0 50 13'];
const PUERTA_ADENTRO = ['M 38 85 V 55 A 12 12 0 0 1 50 43', 'M 62 85 V 55 A 12 12 0 0 0 50 43'];
// El hueco de la puerta de adentro: se ilumina y después es "por donde entrás"
const HUECO = 'M 44 85 V 55 A 6 6 0 0 1 56 55 V 85 Z';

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
export function CapaCarga() {
  const [fase, setFase] = useState('oculta'); // oculta | entrando | saliendo
  const [vuelta, setVuelta] = useState(0); // si vuelve a cargar en plena salida, arranca de nuevo
  const faseRef = useRef('oculta');
  const inicio = useRef(0);
  const salida = useRef(null);

  const cambiar = (f) => { faseRef.current = f; central.visible = f !== 'oculta'; setFase(f); };

  useEffect(() => {
    const oyente = (n) => {
      if (n > 0) {
        clearTimeout(salida.current);
        if (faseRef.current === 'oculta') { inicio.current = Date.now(); cambiar('entrando'); }
        else if (faseRef.current === 'saliendo') { inicio.current = Date.now(); setVuelta((v) => v + 1); cambiar('entrando'); }
      } else if (faseRef.current === 'entrando') {
        // Esperamos un toque por si enseguida arranca otra carga, y respetamos el mínimo
        const falta = Math.max(150, MINIMO - (Date.now() - inicio.current));
        clearTimeout(salida.current);
        salida.current = setTimeout(() => { if (central.pedidos === 0) cambiar('saliendo'); }, falta);
      }
    };
    central.oyentes.add(oyente);
    return () => { central.oyentes.delete(oyente); clearTimeout(salida.current); };
  }, []);

  if (fase === 'oculta') return null;
  return <PantallaCarga key={vuelta} saliendo={fase === 'saliendo'} alTerminar={() => cambiar('oculta')} />;
}

// Lo que se ve
export default function PantallaCarga({ saliendo = false, alTerminar }) {
  const [medida, setMedida] = useState({ w: window.innerWidth, h: window.innerHeight });
  const logo = useRef(null);
  const hueco = useRef(null);
  const raiz = useRef(null);

  useEffect(() => {
    const r = () => setMedida({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);

  const s = 0.9; // tamaño del logo: 100 unidades = 90px
  const cx = medida.w / 2;
  const cy = medida.h / 2 - 24; // centro del hueco turquesa
  // Pone el centro del hueco (50,70) en el centro de la pantalla, con zoom k
  const transformar = (k) => `translate(${cx} ${cy}) scale(${s * k}) translate(-50 -70)`;

  // Salida: la cámara se mete por la puerta. El zoom es "exponencial" para que se sienta parejo.
  useEffect(() => {
    if (!saliendo) return;
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (quieto) { const t = setTimeout(() => alTerminar?.(), 350); return () => clearTimeout(t); }
    const duracion = 950;
    const kFinal = (Math.max(medida.w, medida.h) / (10 * s)) * 1.5;
    const arranque = performance.now() + 120; // primero se apaga la luz y se van las letras
    let cuadro;
    const paso = (ahora) => {
      const p = Math.min(1, Math.max(0, (ahora - arranque) / duracion));
      // Arranca lento, acelera y frena al final
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      const t = transformar(Math.pow(kFinal, e));
      logo.current?.setAttribute('transform', t);
      hueco.current?.setAttribute('transform', t);
      if (p < 1) cuadro = requestAnimationFrame(paso);
      else alTerminar?.();
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saliendo]);

  const marca = 'Portal Veterinario';
  const arribaMarca = cy + 15 * s + 30; // debajo del logo

  return (
    <div
      ref={raiz}
      className={`pc-raiz fixed inset-0 z-[99999] ${saliendo ? 'pc-saliendo' : ''}`}
      style={{ pointerEvents: saliendo ? 'none' : 'auto' }}
      aria-busy="true"
      aria-label="Cargando"
    >
      <svg width={medida.w} height={medida.h} className="absolute inset-0" aria-hidden="true">
        <defs>
          {/* La máscara: todo se ve, menos el hueco de la puerta cuando salimos */}
          <mask id="pc-mascara" maskUnits="userSpaceOnUse" x="0" y="0" width={medida.w} height={medida.h}>
            <rect width={medida.w} height={medida.h} fill="white" />
            <path ref={hueco} d={HUECO} transform={transformar(1)} fill={saliendo ? 'black' : 'white'} />
          </mask>
        </defs>
        <g mask="url(#pc-mascara)">
          <rect width={medida.w} height={medida.h} fill="#F4F7F7" />
          <g ref={logo} transform={transformar(1)}>
            <path className="pc-luz" d={HUECO} fill="#4DB6AC" />
            {PUERTA_AFUERA.map((d) => (
              <path key={d} className="pc-trazo pc-afuera" d={d} pathLength="1" stroke="#1A3D3D" strokeWidth="12" strokeLinecap="round" fill="none" />
            ))}
            {PUERTA_ADENTRO.map((d) => (
              <path key={d} className="pc-trazo pc-adentro" d={d} pathLength="1" stroke="#2D6A6A" strokeWidth="12" strokeLinecap="round" fill="none" />
            ))}
          </g>
        </g>
      </svg>

      {/* Nombre: letra por letra, y el punto turquesa salta al final */}
      <p
        className="pc-marca absolute left-0 right-0 text-center font-['Montserrat'] font-black text-[#1A3D3D] text-[19px] tracking-tight"
        style={{ top: arribaMarca }}
      >
        {marca.split('').map((letra, i) => (
          <span key={i} className="pc-letra" style={{ animationDelay: `${0.95 + i * 0.025}s` }}>
            {letra === ' ' ? ' ' : letra}
          </span>
        ))}
        <span className="pc-punto text-[#4DB6AC]" style={{ animationDelay: `${0.95 + marca.length * 0.025 + 0.08}s` }}>.</span>
      </p>

      <style>{`
        .pc-trazo { stroke-dasharray: 1; stroke-dashoffset: 1; animation: pcDibujo .9s cubic-bezier(.65,0,.35,1) forwards; }
        .pc-afuera { animation-delay: .05s; }
        .pc-adentro { animation-delay: .35s; animation-duration: .75s; }
        .pc-luz { opacity: 0; transform-box: fill-box; transform-origin: 50% 100%;
          animation: pcLuz .55s cubic-bezier(.2,.8,.2,1) 1s forwards, pcLatido 1.8s ease-in-out 1.6s infinite; }
        .pc-letra { display: inline-block; opacity: 0; transform: translateY(10px); animation: pcLetra .5s cubic-bezier(.2,.8,.2,1) forwards; }
        .pc-punto { display: inline-block; opacity: 0; transform: scale(0); animation: pcPunto .55s cubic-bezier(.34,1.9,.64,1) forwards; }
        .pc-marca { transition: opacity .2s ease, transform .3s ease; }
        .pc-saliendo .pc-marca { opacity: 0; transform: translateY(8px); }
        .pc-saliendo .pc-luz { animation: none; opacity: 0; transition: opacity .12s ease; }
        @keyframes pcDibujo { to { stroke-dashoffset: 0; } }
        @keyframes pcLuz { from { opacity: 0; transform: scaleY(.1); } to { opacity: 1; transform: scaleY(1); } }
        @keyframes pcLatido { 0%, 100% { opacity: 1; } 50% { opacity: .55; } }
        @keyframes pcLetra { to { opacity: 1; transform: none; } }
        @keyframes pcPunto { to { opacity: 1; transform: scale(1); } }
        @media (prefers-reduced-motion: reduce) {
          .pc-trazo, .pc-luz, .pc-letra, .pc-punto { animation: none !important; stroke-dashoffset: 0; opacity: 1; transform: none; }
          .pc-raiz { transition: opacity .35s ease; }
          .pc-saliendo.pc-raiz { opacity: 0; }
        }
      `}</style>
    </div>
  );
}
