// "Para hacer": lo primero que ve la admin al entrar al panel.
// Junta todo lo que está esperando que ella haga algo, con un número y un acceso directo.
// Si no hay nada pendiente, no se muestra.
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { FileCheck, BellRing, Share2, BookOpen, Image as ImagenIcono, ChevronRight } from 'lucide-react';
import { db } from '../../firebase';

const DIA = 24 * 60 * 60 * 1000;

// Lee una consulta y, si falla (por ejemplo, reglas sin pegar), devuelve vacío sin romper el panel
const leer = (consulta) => getDocs(consulta).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() }))).catch(() => []);

export default function CajaPendientes({ validaciones = 0 }) {
  const [datos, setDatos] = useState(null);

  useEffect(() => {
    let cancelado = false;
    (async () => {
      const [usuarios, avisos, ofertas, disponibles, cursos, redes] = await Promise.all([
        leer(query(collection(db, 'usuarios'), where('esPrueba', '==', true))),
        leer(query(collection(db, 'reportes'), where('estado', '==', 'nuevo'))),
        leer(query(collection(db, 'ofertasEmpleo'), where('estado', '==', 'activo'))),
        leer(query(collection(db, 'profesionalesDisponibles'), where('estado', '==', 'activo'))),
        leer(query(collection(db, 'capacitaciones'), where('estado', '==', 'pendiente'))),
        leer(collection(db, 'redes'))
      ]);
      const prueba = new Set(usuarios.map((u) => u.id));
      const ahora = Date.now();
      const vigente = (x) => !x.vencimientoMillis || x.vencimientoMillis > ahora;
      const sinCompartir =
        ofertas.filter((o) => vigente(o) && !o.compartidaEnRedes && !prueba.has(o.creadorId)).length +
        disponibles.filter((d) => vigente(d) && !d.compartidaEnRedes && !prueba.has(d.id)).length;
      // Historias de hoy que todavía no marcaste como compartidas (desde 10 minutos antes del horario)
      const finDeHoy = new Date(); finDeHoy.setHours(23, 59, 59, 999);
      const redesHoy = redes.filter((r) => {
        const hora = r.fechaHora?.toMillis?.() || 0;
        return !r.compartida && hora <= finDeHoy.getTime() && hora + DIA > ahora;
      }).length;
      if (!cancelado) setDatos({ avisos: avisos.filter((a) => a.lugar !== 'lista-espera-proveedores').length, sinCompartir, cursos: cursos.length, redesHoy });
    })();
    return () => { cancelado = true; };
  }, []);

  const items = [
    { cantidad: validaciones, icono: FileCheck, texto: (n) => `${n} ${n === 1 ? 'cuenta para validar' : 'cuentas para validar'}`, link: '/admin/validaciones' },
    { cantidad: datos?.redesHoy || 0, icono: ImagenIcono, texto: (n) => `${n} ${n === 1 ? 'historia para compartir hoy' : 'historias para compartir hoy'}`, link: '/admin/redes' },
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
