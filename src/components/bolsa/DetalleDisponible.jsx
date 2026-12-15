import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { MapPin, MessageCircle, Mail, User, FileText, Lock, Stethoscope, Clock, Award } from 'lucide-react';
import { db } from '../../firebase';
import { estiloRol } from '../../utils/estiloRol';
import { VentanaBolsa } from './ElementosBolsa';
import { linkWhatsapp, tiempoDesde, mensajeAProfesional, provinciaCorta, etiquetaAlumnx, ADMIN_UID } from '../../utils/bolsa';

import CirculoCarga from '../CirculoCarga';
import VisorCV from './VisorCV';
const claseBoton = "w-full py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors";

// Una fila de información con ícono y título
function Fila({ icono: Icono, titulo, children }) {
  return (
    <div className="flex items-start gap-3 py-3.5 border-t border-gray-100 first:border-t-0">
      <div className="w-9 h-9 shrink-0 rounded-xl bg-[#F4F7F7] text-[#2D6A6A] flex items-center justify-center"><Icono className="w-4 h-4" /></div>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] md:text-[12px] font-semibold text-[#666666]">{titulo}</p>
        <div className="text-[15px] font-semibold text-[#1A3D3D] leading-snug mt-0.5">{children}</div>
      </div>
    </div>
  );
}

// Ventana con el detalle de un profesional disponible y un botón claro para contactarlo
export default function DetalleDisponible({ disponible, abierto, onCerrar, conSesion, verificada = false, currentUser }) {
  const navigate = useNavigate();
  const [contacto, setContacto] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [verCV, setVerCV] = useState(false); // el currículum abierto adentro de la ficha
  const esMio = currentUser?.uid === disponible?.creadorId;
  // El contacto solo lo leen las cuentas verificadas y la propia persona
  const puedeVerContacto = conSesion && (verificada || esMio);
  // El currículum solo lo ve una clínica verificada, la admin o la dueña de la ficha (PV-049)
  const puedeVerCV = puedeVerContacto && (esMio || currentUser?.uid === ADMIN_UID || (verificada && currentUser?.rol === 'clinica'));

  useEffect(() => {
    if (!abierto || !puedeVerContacto || !disponible?.id) return;
    let cancelado = false;
    setCargando(true);
    getDoc(doc(db, 'profesionalesDisponibles', disponible.id, 'privado', 'contacto'))
      .then((snap) => { if (!cancelado) setContacto(snap.exists() ? snap.data() : null); })
      .catch((e) => console.error('Error leyendo el contacto:', e))
      .finally(() => { if (!cancelado) setCargando(false); });
    return () => { cancelado = true; };
  }, [abierto, puedeVerContacto, disponible?.id]);

  if (!disponible) return null;

  const tipos = contacto?.tipoContacto || [];
  // Zonas: el barrio si lo tiene (en CABA la localidad es siempre la misma), sin repetir ni repetir la provincia
  const zonas = [...new Set((disponible.zonas || []).map((z) => z.barrio || z.localidad).filter(Boolean))]
    .filter((z) => z !== disponible.provincia && z !== provinciaCorta(disponible.provincia));
  const lugar = [zonas.join(', '), provinciaCorta(disponible.provincia)].filter(Boolean).join(' · ') || 'Zona a convenir';
  const tiempos = [...(disponible.jornada || []), ...(disponible.horario || [])];
  // Mensaje ya escrito: si escribe una clínica, se presenta con su nombre
  const mensaje = mensajeAProfesional(disponible.nombre, currentUser?.rol === 'clinica' ? currentUser?.nombre : '');
  const tieneWhatsapp = tipos.includes('whatsapp') && contacto?.whatsapp;
  const tieneMail = tipos.includes('email') && contacto?.email;
  const linkMail = tieneMail ? `mailto:${contacto.email}?subject=${encodeURIComponent('Propuesta de trabajo — Portal Veterinario')}&body=${encodeURIComponent(mensaje)}` : '';

  return (
    <VentanaBolsa abierta={abierto} onCerrar={onCerrar} ancho="max-w-3xl">
      {/* Encabezado */}
      <div className="flex items-center gap-4 pr-10">
        {disponible.foto ? (
          <img src={disponible.foto} alt={disponible.nombre} className="w-20 h-20 rounded-full object-cover border border-gray-100 shrink-0" />
        ) : (
          <div className="w-20 h-20 rounded-full bg-[#F4F7F7] border border-gray-200 flex items-center justify-center text-[#1A3D3D] shrink-0"><User className="w-8 h-8" /></div>
        )}
        <div className="min-w-0">
          <p className="text-[15px] md:text-[12px] font-bold tracking-[0.12em] uppercase text-[#2D6A6A] mb-1">Disponible para trabajar</p>
          <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[15px] md:text-[11px] font-bold uppercase tracking-widest mb-1 ${estiloRol(disponible.puesto === 'asistente' ? 'alumnx' : 'profesional').clase}`}>
            {estiloRol(disponible.puesto === 'asistente' ? 'alumnx' : 'profesional').texto}
          </span>
          <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[22px] md:text-[24px] leading-tight">{disponible.nombre}</h3>
          {disponible.puesto === 'asistente' ? (
            <p className="text-[15px] md:text-[14px] font-semibold text-rose-500 mt-0.5">Asistente · {etiquetaAlumnx(disponible.tituloGenero)} de Veterinaria{disponible.universidad ? ` (${disponible.universidad})` : ''}</p>
          ) : disponible.especialidad && <p className="text-[15px] md:text-[14px] font-semibold text-[#2D6A6A] mt-0.5">{disponible.especialidad}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_260px] gap-6 md:gap-8 mt-6 md:items-start">
        {/* Información */}
        <div className="min-w-0">
          {disponible.buscando && (
            <p className="text-[15px] text-[#333333] leading-relaxed whitespace-pre-line bg-[#F4F7F7] rounded-2xl px-4 py-3 mb-3">«{disponible.buscando}»</p>
          )}
          {(disponible.areas || []).length > 0 && (
            <Fila icono={Stethoscope} titulo="Quiere trabajar en">
              {disponible.areas.join(' · ')}
              {disponible.notaAreas && <p className="text-[15px] md:text-[13px] font-normal text-[#666666] mt-1">{disponible.notaAreas}</p>}
            </Fila>
          )}
          <Fila icono={MapPin} titulo="Zona">{lugar}</Fila>
          {tiempos.length > 0 && <Fila icono={Clock} titulo="Jornada y horario">{tiempos.join(' · ')}</Fila>}
          {disponible.experiencia && <Fila icono={Award} titulo="Experiencia">{disponible.experiencia}</Fila>}
          <p className="text-[15px] md:text-[12px] text-[#666666] mt-2">Disponible desde: {tiempoDesde(disponible.publicadaEn).toLowerCase()}</p>
        </div>

        {/* Acciones: en PC quedan fijas a la vista mientras se baja por la información */}
        <div className="flex flex-col gap-2 md:sticky md:top-0">
          {!conSesion && (
            <div className="bg-[#F4F7F7] rounded-2xl p-4">
              <p className="text-[15px] md:text-[14px] font-bold text-[#1A3D3D] flex items-center gap-1.5 mb-1"><Lock className="w-4 h-4 text-[#2D6A6A]" /> Contacto solo para registrados</p>
              <p className="text-[15px] md:text-[13px] text-[#666666] mb-3">Creá tu perfil gratis para contactarlo.</p>
              <button type="button" onClick={() => navigate('/login', { state: { registro: true } })} className={`${claseBoton} bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white mb-2`}>Crear mi perfil</button>
              <button type="button" onClick={() => navigate('/login')} className={`${claseBoton} bg-white hover:bg-gray-100 text-[#1A3D3D]`}>Ya tengo cuenta</button>
            </div>
          )}

          {conSesion && cargando && <div className="flex justify-center py-3"><CirculoCarga className="w-6 h-6" marca /></div>}

          {conSesion && !puedeVerContacto && (
            <div className="bg-[#F4F7F7] rounded-2xl p-4">
              <p className="text-[15px] md:text-[14px] font-bold text-[#1A3D3D] flex items-center gap-1.5 mb-1"><Lock className="w-4 h-4 text-[#2D6A6A]" /> Contacto para cuentas verificadas</p>
              <p className="text-[15px] md:text-[13px] text-[#666666]">Vas a poder contactarlo apenas verifiquemos tu cuenta. Te avisamos por mail.</p>
            </div>
          )}

          {puedeVerContacto && !cargando && !esMio && (
            <>
              <p className="text-[15px] md:text-[14px] font-bold text-[#1A3D3D] font-['Montserrat'] mb-1">Contactarlo para charlar la propuesta</p>
              {tieneWhatsapp && (
                <a href={linkWhatsapp(contacto.whatsapp, mensaje)} target="_blank" rel="noopener noreferrer" className={`${claseBoton} bg-[#25D366] hover:bg-[#20b858] text-white`}>
                  <MessageCircle className="w-5 h-5" /> Escribirle por WhatsApp
                </a>
              )}
              {tieneMail && (
                <a href={linkMail} className={`${claseBoton} ${tieneWhatsapp ? 'bg-[#F4F7F7] hover:bg-gray-200 text-[#1A3D3D]' : 'bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white'}`}>
                  <Mail className="w-5 h-5" /> Escribirle por mail
                </a>
              )}
              {!tieneWhatsapp && !tieneMail && (
                <p className="text-[15px] md:text-[13px] text-[#666666] bg-[#F4F7F7] rounded-2xl p-3">Todavía no cargó un WhatsApp o mail. Podés ver sus datos de contacto en su perfil.</p>
              )}
            </>
          )}

          {esMio && <p className="text-[15px] md:text-[13px] text-[#666666] bg-[#F4F7F7] rounded-2xl p-3">Es tu publicación. La editás o la extendés desde «Mis publicaciones».</p>}

          {(disponible.slug || (puedeVerCV && contacto?.cvUrl)) && <div className="h-px bg-gray-100 my-2" />}
          {disponible.slug && (
            <button type="button" onClick={() => navigate(`/${disponible.puesto === 'asistente' ? 'alumno' : 'profesional'}/${disponible.slug}`)} className={`${claseBoton} bg-white border border-gray-200 text-[#1A3D3D] hover:border-[#2D6A6A]`}>
              <User className="w-4 h-4" /> Ver su perfil
            </button>
          )}
          {puedeVerCV && !cargando && contacto?.cvUrl && (
            <button type="button" aria-expanded={verCV} onClick={() => setVerCV((v) => !v)} className={`${claseBoton} bg-white border border-gray-200 text-[#1A3D3D] hover:border-[#2D6A6A]`}>
              <FileText className="w-4 h-4" /> {verCV ? 'Ocultar currículum' : 'Ver su currículum'}
            </button>
          )}
          {/* El currículum se ve acá mismo, sin abrir otra pestaña */}
          {verCV && puedeVerCV && contacto?.cvUrl && (
            <div className="mt-1">
              <VisorCV link={contacto.cvUrl} />
            </div>
          )}
        </div>
      </div>
    </VentanaBolsa>
  );
}
