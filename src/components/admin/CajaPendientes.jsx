// "Para hacer": lo primero que ve la admin al entrar al panel.
// Junta todo lo que está esperando que ella haga algo, con un número y un acceso directo.
// Si no hay nada pendiente, no se muestra.
import React from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { FileCheck, BellRing, Share2, BookOpen, Image as ImagenIcono, MessageCircle, MapPin, ChevronRight } from 'lucide-react';

// Los números los cuenta una sola vez el panel (AdminLayout.jsx, con utils/paraHacer.js) y los comparte acá
// Validaciones: la misma cuenta que el numerito del menú (solicitudes pendientes en Validaciones)
export default function CajaPendientes() {
  const { paraHacer, avisosNuevos = 0 } = useOutletContext() || {};
  const validaciones = paraHacer?.validaciones || 0;
  const datos = paraHacer ? { ...paraHacer, avisos: avisosNuevos } : null;

  const items = [
    { cantidad: validaciones, icono: FileCheck, texto: (n) => `${n} ${n === 1 ? 'cuenta para validar' : 'cuentas para validar'}`, link: '/admin/validaciones' },
    { cantidad: datos?.redesHoy || 0, icono: ImagenIcono, texto: (n) => `${n} ${n === 1 ? 'historia para compartir hoy' : 'historias para compartir hoy'}`, link: '/admin/redes' },
    { cantidad: datos?.contactosHoy || 0, icono: MessageCircle, texto: (n) => `${n} ${n === 1 ? 'veterinaria para contactar hoy' : 'veterinarias para contactar hoy'}`, link: '/admin/contactos' },
    { cantidad: datos?.googlePendientes || 0, icono: MapPin, texto: (n) => `${n} ${n === 1 ? 'clínica' : 'clínicas'} para proponer su sitio en Google`, link: '/admin/google' },
    { cantidad: datos?.sinCompartir || 0, icono: Share2, texto: (n) => `${n} ${n === 1 ? 'publicación de la Bolsa' : 'publicaciones de la Bolsa'} sin compartir en redes`, link: '/admin/bolsa' },
    { cantidad: datos?.avisos || 0, icono: BellRing, texto: (n) => `${n} ${n === 1 ? 'aviso de problema' : 'avisos de problemas'} sin revisar`, link: '/admin/avisos' },
    { cantidad: datos?.cursos || 0, icono: BookOpen, texto: (n) => `${n} ${n === 1 ? 'curso esperando' : 'cursos esperando'} tu aprobación`, link: '/admin/capacitaciones' }
  ].filter((i) => i.cantidad > 0);

  if (items.length === 0) return null;

  return (
    <section aria-label="Para hacer" className="bg-white rounded-[24px] border-2 border-[#FF9800]/40 shadow-sm p-5 md:p-6 mb-8">
      <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[18px] mb-3">Para hacer</h2>
      <ul className="divide-y divide-gray-100">
        {items.map(({ cantidad, icono: Icono, texto, link }) => (
          <li key={link}>
            <Link to={link} className="flex items-center gap-3 py-3 group">
              <span className="w-9 h-9 rounded-xl bg-[#FF9800]/15 text-[#e68900] flex items-center justify-center shrink-0"><Icono className="w-5 h-5" /></span>
              <span className="flex-1 text-[14px] font-semibold text-[#1A3D3D]">{texto(cantidad)}</span>
              <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-[#2D6A6A] transition-colors" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
