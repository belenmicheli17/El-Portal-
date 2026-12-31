import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { LinkSugerencias } from './BuzonSugerencias';
import { Mail, Facebook, Instagram, Linkedin, Heart, ShieldCheck, Lightbulb } from 'lucide-react';

// Datos de contacto por defecto (si en el panel, Configuración, no se cargó otro)
const EMAIL_SOPORTE_DEFAULT = 'portalveterinario.ar@gmail.com';
const INSTAGRAM_DEFAULT = 'https://www.instagram.com/portalveterinario.ar/';

// Se lee una sola vez por visita, aunque el pie se dibuje varias veces
let contactoGuardado = null;
const leerContacto = () => {
  if (!contactoGuardado) {
    contactoGuardado = getDoc(doc(db, 'settings', 'globales'))
      .then((snap) => (snap.exists() ? snap.data() : {}))
      .catch(() => ({}));
  }
  return contactoGuardado;
};

export default function Footer() {
  const navigate = useNavigate();
  const location = useLocation();
  // Mail de soporte e Instagram: los carga la admin en Configuración
  const [contacto, setContacto] = useState({ email: EMAIL_SOPORTE_DEFAULT, instagram: INSTAGRAM_DEFAULT });

  useEffect(() => {
    let vivo = true;
    leerContacto().then((datos) => {
      if (!vivo) return;
      const email = String(datos.emailSoporte || '').trim();
      const instagram = String(datos.instagramUrl || '').trim();
      setContacto({
        email: email || EMAIL_SOPORTE_DEFAULT,
        // Solo direcciones web completas; si no, queda la de siempre
        instagram: /^https?:\/\//i.test(instagram) ? instagram : INSTAGRAM_DEFAULT
      });
    });
    return () => { vivo = false; };
  }, []);

  // Función auxiliar para unificar la navegación y subir el scroll
  const handleNavClick = (path) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    navigate(path);
  };

  return (
    <footer className="w-full bg-gradient-to-br from-[#1A3D3D] to-[#2D6A6A] relative overflow-hidden pt-12 md:pt-10 pb-8 text-left print:hidden mt-0 font-['Inter']">
      <div className="absolute top-0 left-0 w-full h-px bg-white/10"></div>
      
      <div className="max-w-[1100px] mx-auto px-8 md:px-10 relative z-10 text-left">
        
        {/* BLOQUE DE CONTENIDO SUPERIOR */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-x-8 gap-y-8 mb-8 text-left">
          
          {/* COLUMNA 1: Branding */}
          <div className="md:col-span-1 text-left">
            <button data-metrica="inicio" onClick={() => handleNavClick('/')} className="text-white font-['Montserrat'] font-bold text-2xl mb-4 text-left leading-none cursor-pointer block hover:opacity-80 transition-opacity">
              Portal Veterinario<span className="text-white/40">.</span>
            </button>
            <p className="text-white/50 text-[15px] md:text-[13px] leading-relaxed font-medium text-left">
              La red profesional exclusiva para medicina veterinaria. Conectando talento con vocación.
            </p>
          </div>

          {/* AGRUPACIÓN DE COLUMNA 2 Y 3 (Para que en móvil estén lado a lado) */}
          <div className="grid grid-cols-2 gap-4 md:col-span-2 md:grid-cols-2 md:gap-8">
            
            {/* COLUMNA 2: Repertorio */}
            <div>
              <h4 className="text-white font-bold text-[15px] md:text-[11px] uppercase tracking-[0.08em] md:tracking-[0.3em] mb-4 font-['Montserrat']">Ecosistema</h4>
              <ul className="space-y-2 text-white/40 text-[15px] md:text-sm">
                
                <li><button data-metrica="proveedores" onClick={() => handleNavClick('/cartilla-proveedores')} className="hover:text-white transition-colors">Proveedores</button></li>
                <li><button data-metrica="bolsa" onClick={() => handleNavClick('/bolsa-de-trabajo')} className="hover:text-white transition-colors">Bolsa de Trabajo</button></li>
                <li><button data-metrica="buscar" onClick={() => handleNavClick('/Cartilla')} className="hover:text-white transition-colors">Cartilla veterinaria</button></li>
              </ul>
            </div>

            {/* COLUMNA 3: Comunidad */}
            <div>
              <h4 className="text-white font-bold text-[15px] md:text-[11px] uppercase tracking-[0.08em] md:tracking-[0.3em] mb-4 font-['Montserrat']">Comunidad</h4>
              <ul className="space-y-2 text-white/40 text-[15px] md:text-sm">
                <li><button data-metrica="buscar" onClick={() => handleNavClick('/Cartilla?vista=especialistas')} className="hover:text-white transition-colors">Profesionales</button></li>
                <li><button data-metrica="buscar" onClick={() => handleNavClick('/Cartilla?vista=clinicas')} className="hover:text-white transition-colors">Clínicas</button></li>
                <li><button data-metrica="quienes_somos" onClick={() => handleNavClick('/nosotras')} className="hover:text-white transition-colors">Quiénes somos</button></li>
                <li><button data-metrica="como_funciona" onClick={() => handleNavClick('/nosotras?seccion=como-funciona')} className="hover:text-white transition-colors">Cómo funciona</button></li>
              </ul>
            </div>

          </div>

          {/* COLUMNA 4: Contacto */}
          <div className="md:col-span-1">
            <h4 className="text-white font-bold text-[15px] md:text-[11px] uppercase tracking-[0.08em] md:tracking-[0.3em] mb-4 font-['Montserrat']">Soporte</h4>
            <ul className="space-y-3 text-white/40 text-[15px] md:text-sm leading-none">
              <li>
                <a data-metrica="escribir" href={`mailto:${contacto.email}`} className="flex items-start gap-3 hover:text-white transition-colors">
                  <Mail className="w-4 h-4 shrink-0 mt-0.5" /> 
                  <span className="break-all leading-snug text-[15px] md:text-[13px]">{contacto.email}</span>
                </a>
              </li>
            </ul>
            {/* Mismo botón naranja de sugerencias del inicio, en versión compacta para el pie */}
            <LinkSugerencias className="mt-4 w-full md:w-auto flex items-center gap-2.5 bg-[#FFF8EC] hover:bg-[#FFF1DC] border border-[#FF9800]/25 rounded-2xl px-3 py-2.5 text-left transition-colors">
              <span className="w-8 h-8 shrink-0 rounded-xl bg-[#FF9800] flex items-center justify-center"><Lightbulb className="w-4 h-4 text-white" /></span>
              <span className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[15px] md:text-[12px] leading-tight">Mandanos tu sugerencia</span>
            </LinkSugerencias>
          </div>
        </div>

        {/* FILA DE CRÉDITOS UNIFICADA - COMPACTADA */}
        <div className="flex flex-col md:flex-row items-center justify-center gap-y-3 md:gap-x-8 mb-10 pt-4">
          
          {/* Iconos Redes compactados */}
          <div className="flex gap-2.5">
            <a 
              data-metrica="instagram"
              href={contacto.instagram}
              target="_blank" 
              rel="noopener noreferrer" 
              aria-label="Instagram" 
              className="w-7 h-7 bg-white/5 rounded-lg flex items-center justify-center text-white/70 hover:bg-white hover:text-[#1A3D3D] transition-all"
            >
              <Instagram className="w-3.5 h-3.5" />
            </a>
          </div>
          
          {/* Copyright */}
          <div className="text-white/40 text-[15px] md:text-xs font-medium leading-relaxed text-center">
            <p>&copy; {new Date().getFullYear()} Portal Veterinario. Todos los derechos reservados.</p>
            {location.pathname.toLowerCase() === '/cartilla' && (
              <p className="text-white/25 text-[15px] md:text-[11px] mt-1">
                Ilustración de <a href="https://www.freepik.com" target="_blank" rel="noopener noreferrer" className="underline hover:text-white/40">Magnific</a>
              </p>
            )}
          </div>

          {/* Legales */}
          <div className="text-white/40 text-[15px] md:text-xs font-medium flex items-center justify-center gap-2">
            <button onClick={() => handleNavClick('/terminos-y-condiciones')} className="underline hover:text-white transition-colors">Términos</button>
            <span className="opacity-20">•</span>
            <button onClick={() => handleNavClick('/politica-de-privacidad')} className="underline hover:text-white transition-colors">Privacidad</button>
          </div>
        </div>

        {/* BARRA INFERIOR FINAL - REDISEÑADA Y COMPACTADA */}
        <div className="pt-6 border-t border-white/5 flex flex-col items-center gap-y-1.5 text-center md:flex-row md:justify-between md:gap-x-4 md:text-left">
          
          {/* Las tres frases llevan a Quiénes somos */}
          <button data-metrica="quienes_somos" type="button" onClick={() => handleNavClick('/nosotras')} className="text-white font-bold text-[15px] md:text-[11px] uppercase tracking-[0.1em] font-['Montserrat'] md:leading-none hover:opacity-80 transition-opacity">creado por Belén M. Arenas</button>
          
          <button data-metrica="quienes_somos" type="button" onClick={() => handleNavClick('/nosotras')} className="text-white text-[15px] md:text-[11px] uppercase tracking-[0.1em] font-bold flex items-center justify-center md:justify-start gap-1.5 group font-['Montserrat'] hover:opacity-80 transition-opacity">
            <span>Hecho con</span>
            <Heart className="w-3 h-3 text-red-400/80 group-hover:text-red-400 group-hover:scale-110 transition-all duration-300 fill-current" aria-hidden="true" />
            <span>en Argentina.</span>
          </button>
          
          <button data-metrica="quienes_somos" type="button" onClick={() => handleNavClick('/nosotras')} className="flex items-center justify-center md:justify-start gap-2 text-white hover:opacity-80 transition-opacity">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="text-[15px] md:text-[11px] font-bold uppercase tracking-[0.1em] leading-tight md:leading-none font-['Montserrat']">Única plataforma veterinaria</span>
          </button>
          
        </div>
      </div>
      
    </footer>
  );
}