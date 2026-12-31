import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { Lightbulb, Send, CheckCircle2, X, ArrowRight, ChevronDown } from 'lucide-react';
import { db, auth } from '../firebase';

import CirculoCarga from './CirculoCarga';
import { anunciar } from '../utils/anunciar';
// Buzón de sugerencias: la gente cuenta qué le sumaría al Portal.
// Se guarda en la colección 'reportes' con lugar 'sugerencia', así aparece en el panel de admin
// (Avisos de problemas). No manda mails.

const MAXIMO = 300; // mismo límite que aceptan las reglas de Firestore
const ESPERA_MAXIMA_MS = 8000;

// Formulario compartido por las dos versiones (caja y ventanita)
function Formulario({ alTerminar }) {
  const location = useLocation();
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState('listo'); // listo | enviando | enviado | fallo
  const caja = useRef(null);

  // La caja de texto crece a medida que se escribe, así se puede releer todo sin scrollear adentro
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [texto]);

  const enviar = async (e) => {
    e.preventDefault();
    if (!texto.trim() || estado === 'enviando') return;
    setEstado('enviando');
    try {
      const usuario = auth.currentUser;
      const guardado = addDoc(collection(db, 'reportes'), {
        lugar: 'sugerencia',
        detalle: texto.trim().slice(0, MAXIMO),
        ruta: `${location.pathname}${location.search}`.slice(0, 200),
        // Si tiene sesión, en el panel se ve quién la mandó
        uid: usuario?.uid || '',
        email: usuario?.email || '',
        navegador: (navigator.userAgent || '').slice(0, 200),
        fecha: serverTimestamp(),
        estado: 'nuevo'
      });
      const limite = new Promise((_, rechazar) => setTimeout(() => rechazar(new Error('sin respuesta')), ESPERA_MAXIMA_MS));
      await Promise.race([guardado, limite]);
      setEstado('enviado');
      anunciar('¡Gracias! Ya nos llegó.');
      setTexto('');
    } catch (error) {
      console.error('No se pudo mandar la sugerencia:', error);
      setEstado('fallo');
    }
  };

  if (estado === 'enviado') {
    return (
      <div className="text-center py-4" role="status">
        <CheckCircle2 className="w-8 h-8 text-[#2D6A6A] mx-auto mb-2" />
        <p className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[16px]">¡Gracias! Ya nos llegó.</p>
        <p className="text-[15px] md:text-[14px] text-[#4A5757] mt-1">Leemos cada sugerencia.</p>
        {alTerminar && <button type="button" onClick={alTerminar} className="mt-4 text-[15px] md:text-[14px] font-bold text-[#2D6A6A]">Cerrar</button>}
      </div>
    );
  }

  return (
    <form onSubmit={enviar}>
      <textarea
        ref={caja}
        value={texto}
        onChange={(e) => setTexto(e.target.value.slice(0, MAXIMO))}
        rows={3}
        placeholder="Una función, algo que te falta, algo que mejorarías…"
        className="w-full rounded-xl border border-gray-200 focus:border-[#2D6A6A] outline-none px-4 py-3 text-[15px] text-[#1A3D3D] resize-none overflow-hidden bg-white min-h-[160px]"
      />
      <div className="flex items-center justify-between gap-3 mt-2">
        <span className="text-[15px] md:text-[13px] text-[#888888]">{texto.length}/{MAXIMO}</span>
        <button aria-busy={estado === 'enviando'} type="submit" disabled={!texto.trim() || estado === 'enviando'} className="inline-flex items-center gap-2 bg-[#2D6A6A] hover:bg-[#1A3D3D] disabled:opacity-40 text-white px-5 py-2.5 rounded-xl text-[15px] md:text-[14px] font-bold transition-colors">
          {estado === 'enviando' ? <CirculoCarga className="w-4 h-4" /> : <Send className="w-4 h-4" />} Enviar
        </button>
      </div>
      {estado === 'fallo' && <p className="text-[15px] md:text-[13px] text-[#C0392B] font-semibold mt-2">No se pudo enviar. Revisá tu conexión y probá de nuevo.</p>}
    </form>
  );
}

// Caja completa, para poner dentro de una página (ej. Ecosistema)
// Desplegable: cerrado es un renglón; al tocarlo se abre el formulario
export function CajaSugerencias({ className = '' }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <section className={`bg-[#FFF8EC] border border-[#FF9800]/20 rounded-[24px] ${className}`}>
      <button data-metrica={abierta ? undefined : 'sugerencia'} type="button" onClick={() => setAbierta(!abierta)} aria-expanded={abierta} className="w-full flex items-center gap-3 p-4 md:p-5 text-left">
        <span className="w-10 h-10 shrink-0 rounded-xl bg-[#FF9800] flex items-center justify-center"><Lightbulb className="w-5 h-5 text-white" /></span>
        <span className="flex-1 min-w-0">
          <span className="block font-['Montserrat'] font-black text-[#1A3D3D] text-[16px] md:text-[18px] leading-tight">¿Qué le sumarías al Portal?</span>
          <span className="block text-[15px] md:text-[14px] text-[#4A5757] mt-0.5">Es una red pensada para ustedes: cualquier mejora o necesidad nos sirve.</span>
        </span>
        <ChevronDown className={`w-5 h-5 text-[#E08600] shrink-0 transition-transform ${abierta ? 'rotate-180' : ''}`} />
      </button>
      {abierta && <div className="px-4 pb-4 md:px-5 md:pb-5"><Formulario /></div>}
    </section>
  );
}

// Renglón llamativo (inicio y Nosotros): toda la tarjeta abre la ventanita
export function RenglonSugerencias({ className = '' }) {
  return (
    <LinkSugerencias className={`w-full flex items-center gap-3 bg-[#FFF8EC] hover:bg-[#FFF1DC] border border-[#FF9800]/25 rounded-2xl px-4 py-3.5 text-left transition-colors ${className}`}>
      <span className="w-10 h-10 shrink-0 rounded-xl bg-[#FF9800] flex items-center justify-center"><Lightbulb className="w-5 h-5 text-white" /></span>
      <span className="flex-1 min-w-0">
        <span className="block font-['Montserrat'] font-bold text-[#1A3D3D] text-[15px] leading-tight">¿Se te ocurre algo para sumar al Portal?</span>
        <span className="block text-[15px] md:text-[14px] text-[#4A5757] mt-0.5">Mandanos tu sugerencia</span>
      </span>
      <ArrowRight className="w-5 h-5 text-[#E08600] shrink-0" />
    </LinkSugerencias>
  );
}

// Link que abre una ventanita con el formulario (footer, preguntas frecuentes)
export function LinkSugerencias({ className = '', texto = 'Mandanos tu sugerencia', children }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button data-metrica="sugerencia" type="button" onClick={() => setAbierto(true)} className={className}>{children || texto}</button>
      {abierto && (
        <div className="fixed inset-0 z-[600] bg-[#1A3D3D]/40 backdrop-blur-md flex items-center justify-center p-4" onClick={() => setAbierto(false)}>
          <div className="relative bg-white rounded-[28px] w-full max-w-xl p-6 md:p-9 shadow-2xl text-left" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar" className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#F4F7F7] flex items-center justify-center"><X className="w-4 h-4 text-[#1A3D3D]" /></button>
            <div className="flex items-center gap-2 mb-1 pr-10">
              <Lightbulb className="w-5 h-5 text-[#FF9800]" />
              <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[20px] md:text-[24px]">¿Qué le sumarías al Portal?</h2>
            </div>
            <p className="text-[15px] md:text-[14px] text-[#4A5757] mb-4">Es una red pensada para ustedes: cualquier mejora o necesidad nos sirve.</p>
            <Formulario alTerminar={() => setAbierto(false)} />
          </div>
        </div>
      )}
    </>
  );
}
