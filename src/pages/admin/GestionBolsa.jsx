import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Briefcase, UserCheck, Trash2, PauseCircle, 
  PlayCircle, Clock, MapPin, Building, User, CalendarDays, Activity, Check
} from 'lucide-react';
import { db } from '../../firebase';
import { collection, getDocs, doc, updateDoc, deleteDoc, query, orderBy } from 'firebase/firestore';
import { refrescarParaHacer } from '../../utils/paraHacer';
import { tituloPuesto, estaVigente, aMilisegundos, provinciaCorta } from '../../utils/bolsa';
import { BotonImagenOferta } from '../../components/bolsa/ElementosBolsa';

import CirculoCarga from '../../components/CirculoCarga';
import { estiloRol } from '../../utils/estiloRol';
// Estudiantes: figuran como «asistente». En general no se comparten en redes, así que ya vienen como compartidos.
const esEstudiante = (item) => item?.puesto === 'asistente';
const compartidaEnRedes = (tipo, item) => !!item.compartidaEnRedes || (tipo === 'disponible' && esEstudiante(item));

export default function GestionBolsa() {
  const navigate = useNavigate();
  const [tabActiva, setTabActiva] = useState('metricas'); // abre primero en Métricas
  const [verTodasPublicaciones, setVerTodasPublicaciones] = useState(false);
  const [ofertas, setOfertas] = useState([]);
  const [profesionales, setProfesionales] = useState([]);
  const [postulaciones, setPostulaciones] = useState([]);
  const [prueba, setPrueba] = useState(new Set()); // cuentas de prueba, que no cuentan en las métricas
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [ofertasSnap, profSnap, postSnap, usuariosSnap] = await Promise.all([
          getDocs(query(collection(db, 'ofertasEmpleo'), orderBy('createdAt', 'desc'))),
          getDocs(query(collection(db, 'profesionalesDisponibles'), orderBy('createdAt', 'desc'))),
          getDocs(collection(db, 'postulaciones')).catch(() => ({ docs: [] })),
          getDocs(collection(db, 'usuarios')).catch(() => ({ docs: [] }))
        ]);
        setOfertas(ofertasSnap.docs.map(d => ({ id: d.id, ...d.data() })));
        setProfesionales(profSnap.docs.map(d => ({ id: d.id, ...d.data() })));
        setPostulaciones(postSnap.docs.map(d => ({ id: d.id, ...d.data() })));
        setPrueba(new Set(usuariosSnap.docs.filter(d => d.data().esPrueba === true).map(d => d.id)));
      } catch (error) {
        console.error("Error cargando datos:", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  const calcularDiasRestantes = (vencimientoMillis) => {
    if (!vencimientoMillis) return null;
    const diff = vencimientoMillis - Date.now();
    return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
  };

  // Marca (o desmarca) que ya se compartió en redes: sirve para el cartel de pendientes del inicio del panel
  const marcarCompartida = async (tipo, item) => {
    const coleccion = tipo === 'oferta' ? 'ofertasEmpleo' : 'profesionalesDisponibles';
    const valor = !item.compartidaEnRedes;
    try {
      await updateDoc(doc(db, coleccion, item.id), { compartidaEnRedes: valor });
      const cambiar = (lista) => lista.map((x) => (x.id === item.id ? { ...x, compartidaEnRedes: valor } : x));
      if (tipo === 'oferta') setOfertas(cambiar); else setProfesionales(cambiar);
      refrescarParaHacer(); // el numerito del menú se vuelve a contar
    } catch (error) {
      console.error('Error marcando como compartida:', error);
      alert('No se pudo guardar. Probá de nuevo.');
    }
  };

  const handleToggleEstado = async (coleccion, id, estadoActual) => {
    const nuevoEstado = estadoActual === 'activo' ? 'pausado' : 'activo';
    try {
      await updateDoc(doc(db, coleccion, id), { estado: nuevoEstado });
      if (coleccion === 'ofertasEmpleo') {
        setOfertas(prev => prev.map(o => o.id === id ? { ...o, estado: nuevoEstado } : o));
      } else {
        setProfesionales(prev => prev.map(p => p.id === id ? { ...p, estado: nuevoEstado } : p));
      }
      refrescarParaHacer();
    } catch (error) {
      console.error("Error cambiando estado:", error);
      alert("Hubo un error al cambiar el estado.");
    }
  };

  const handleEliminar = async (coleccion, id, nombre) => {
    if (!window.confirm(`¿Eliminar "${nombre}" de la base de datos? Esta acción no se puede deshacer.`)) return;
    try {
      // Primero el contacto privado, después la publicación
      await deleteDoc(doc(db, coleccion, id, 'privado', 'contacto')).catch(() => {});
      await deleteDoc(doc(db, coleccion, id));
      if (coleccion === 'ofertasEmpleo') {
        setOfertas(prev => prev.filter(o => o.id !== id));
      } else {
        setProfesionales(prev => prev.filter(p => p.id !== id));
      }
      refrescarParaHacer();
    } catch (error) {
      console.error("Error eliminando:", error);
      alert("Hubo un error al eliminar.");
    }
  };

  const CardItem = ({ item, coleccion, nombre, subtitulo }) => {
    const diasRestantes = calcularDiasRestantes(item.vencimientoMillis);
    const esPausado = item.estado === 'pausado';

    return (
      <div className={`bg-white rounded-[24px] border ${esPausado ? 'border-gray-200 bg-gray-50/50' : 'border-gray-100'} p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-sm transition-all hover:shadow-md`}>
        <div className="flex-1 flex gap-5">
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${!esPausado ? (coleccion === 'ofertasEmpleo' ? 'bg-[#2D6A6A]/10' : 'bg-[#4DB6AC]/10') : 'bg-gray-200'}`}>
            {coleccion === 'ofertasEmpleo' 
              ? <Briefcase className={`w-6 h-6 ${!esPausado ? 'text-[#2D6A6A]' : 'text-gray-400'}`} />
              : <User className={`w-6 h-6 ${!esPausado ? 'text-[#2D6A6A]' : 'text-gray-400'}`} />
            }
          </div>
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h3 className={`font-['Montserrat'] font-black text-[18px] ${!esPausado ? 'text-[#1A3D3D]' : 'text-[#666666]'}`}>
                {nombre}
              </h3>
              {coleccion === 'profesionalesDisponibles' && (
                <span className={`text-[11px] uppercase tracking-widest font-bold px-2 py-1 rounded-md ${estiloRol(esEstudiante(item) ? 'alumnx' : 'profesional').clase}`}>
                  {estiloRol(esEstudiante(item) ? 'alumnx' : 'profesional').texto}
                </span>
              )}
              {esPausado && <span className="bg-gray-200 text-[#666666] text-[11px] uppercase tracking-widest font-bold px-2 py-1 rounded-md">Pausado</span>}
            </div>
            <p className="text-[#666666] text-[14px] font-medium mb-3">{subtitulo}</p>
            <div className="flex items-center gap-4 text-[#666666] text-[12px] font-medium">
              <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> {item.provincia}</span>
            </div>
            {/* Compartir: arma la imagen para historias (de la oferta o del profesional disponible) */}
            <div className="mt-3">
              {coleccion === 'ofertasEmpleo' ? <BotonImagenOferta oferta={item} mostrarArroba /> : <BotonImagenOferta disponible={item} mostrarArroba />}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-4 w-full md:w-auto">
          {diasRestantes !== null && (
            <div className="bg-[#F4F7F7] px-4 py-3 rounded-xl border border-gray-200 flex items-center gap-3 w-full sm:w-auto">
              <Clock className={`w-5 h-5 ${diasRestantes < 5 ? 'text-red-500' : 'text-[#4DB6AC]'}`} />
              <div>
                <p className="text-[#1A3D3D] text-[11px] font-bold uppercase tracking-widest leading-none">Caduca en</p>
                <p className={`text-[15px] font-black ${diasRestantes < 5 ? 'text-red-500' : 'text-[#2D6A6A]'}`}>{diasRestantes} días</p>
              </div>
            </div>
          )}
          
          <div className="flex gap-2 w-full sm:w-auto">
            <button 
              onClick={() => handleToggleEstado(coleccion, item.id, item.estado)}
              className="flex-1 sm:flex-none p-3.5 rounded-xl border border-gray-200 text-[#666666] hover:text-[#1A3D3D] hover:bg-gray-100 transition-colors flex items-center justify-center"
              title={!esPausado ? 'Pausar' : 'Reactivar'}
            >
              {!esPausado ? <PauseCircle className="w-5 h-5" /> : <PlayCircle className="w-5 h-5" />}
            </button>
            <button 
              onClick={() => handleEliminar(coleccion, item.id, nombre)}
              className="flex-1 sm:flex-none p-3.5 rounded-xl border border-red-100 bg-red-50 text-red-500 hover:bg-red-100 transition-colors flex items-center justify-center"
              title="Eliminar"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Métricas de la Bolsa: salen de lo que hay guardado, sin cuentas de prueba
  const DIA = 24 * 60 * 60 * 1000;
  const ofertasReales = ofertas.filter(o => !prueba.has(o.creadorId));
  const ofertasActivas = ofertasReales.filter(estaVigente);
  const dispActivos = profesionales.filter(p => !prueba.has(p.creadorId || p.id)).filter(estaVigente);
  const idsOfertas = new Set(ofertasReales.map(o => o.id));
  // Solo se cuentan postulaciones de ofertas que todavía existen
  const postsReales = postulaciones.filter(p => idsOfertas.has(p.ofertaId) && !prueba.has(p.postulanteId));
  const postsPorOferta = {};
  postsReales.forEach(p => { postsPorOferta[p.ofertaId] = (postsPorOferta[p.ofertaId] || 0) + 1; });
  const sinPostulantes = ofertasActivas.filter(o => !postsPorOferta[o.id]);
  const postsUlt7 = postsReales.filter(p => Date.now() - aMilisegundos(p.creadaEn) <= 7 * DIA).length;
  // Todas las publicaciones activas (ofertas de clínicas + profesionales disponibles), de la más nueva a la más vieja
  const publicacionesActivas = [
    ...ofertasActivas.map(o => ({ tipo: 'oferta', item: o })),
    ...dispActivos.map(d => ({ tipo: 'disponible', item: d }))
  ].sort((a, b) => aMilisegundos(b.item.publicadaEn || b.item.createdAt) - aMilisegundos(a.item.publicadaEn || a.item.createdAt));

  return (
    <div className="animate-in fade-in duration-500 pb-10">
      <div className="mb-8">
        <h1 className="text-[28px] font-black font-['Montserrat'] text-[#1A3D3D] tracking-tight mb-2">
          Moderación: Bolsa de Trabajo
        </h1>
        <p className="text-[#666666] text-[15px] font-medium">
          Administrá las ofertas y los perfiles de profesionales disponibles.
        </p>
      </div>

      <div className="bg-white p-1.5 sm:p-2 rounded-[24px] border border-gray-100 shadow-sm flex w-full sm:w-auto sm:inline-flex gap-1 mb-8 max-w-full">
        <button 
          onClick={() => setTabActiva('metricas')}
          className={`flex-1 sm:flex-none min-w-0 flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-6 py-3 sm:py-3.5 rounded-[18px] text-[10px] sm:text-[13px] leading-tight text-center font-bold uppercase tracking-normal sm:tracking-widest sm:whitespace-nowrap transition-all ${tabActiva === 'metricas' ? 'bg-[#1A3D3D] text-white shadow-md' : 'text-[#666666] hover:bg-[#F4F7F7]'}`}
        >
          <Activity className="w-4 h-4 hidden sm:block shrink-0" /> Métricas
        </button>
        <button 
          onClick={() => setTabActiva('ofertas')}
          className={`flex-1 sm:flex-none min-w-0 flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-6 py-3 sm:py-3.5 rounded-[18px] text-[10px] sm:text-[13px] leading-tight text-center font-bold uppercase tracking-normal sm:tracking-widest sm:whitespace-nowrap transition-all ${tabActiva === 'ofertas' ? 'bg-[#1A3D3D] text-white shadow-md' : 'text-[#666666] hover:bg-[#F4F7F7]'}`}
        >
          <Building className="w-4 h-4 hidden sm:block shrink-0" /> Ofertas ({ofertas.length})
        </button>
        <button 
          onClick={() => setTabActiva('profesionales')}
          className={`flex-1 sm:flex-none min-w-0 flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-6 py-3 sm:py-3.5 rounded-[18px] text-[10px] sm:text-[13px] leading-tight text-center font-bold uppercase tracking-normal sm:tracking-widest sm:whitespace-nowrap transition-all ${tabActiva === 'profesionales' ? 'bg-[#1A3D3D] text-white shadow-md' : 'text-[#666666] hover:bg-[#F4F7F7]'}`}
        >
          <UserCheck className="w-4 h-4 hidden sm:block shrink-0" /> Profesionales ({profesionales.length})
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <CirculoCarga className="w-8 h-8" marca />
        </div>
      ) : (
        <div className="space-y-4">
          {tabActiva === 'metricas' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  // "irA": al tocar la tarjeta, abre esa pestaña
                  { titulo: 'Ofertas activas', valor: ofertasActivas.length, ayuda: 'Clínicas buscando personal hoy', irA: 'ofertas' },
                  { titulo: 'Disponibles', valor: dispActivos.length, ayuda: 'Profesionales buscando trabajo hoy', irA: 'profesionales' },
                  { titulo: 'Postulaciones', valor: postsReales.length, ayuda: `${postsUlt7} en los últimos 7 días` },
                  { titulo: 'Sin postulantes', valor: sinPostulantes.length, ayuda: 'Ofertas activas que nadie pidió' }
                ].map(t => {
                  const interior = (
                    <>
                      <h3 className="text-[#666666] text-[12px] font-bold uppercase tracking-widest mb-2">{t.titulo}</h3>
                      <p className="text-[#1A3D3D] text-[32px] font-black font-['Montserrat'] leading-none">{t.valor}</p>
                      <p className="text-[#666666] text-[13px] font-medium mt-2">{t.ayuda}</p>
                    </>
                  );
                  return t.irA ? (
                    <button
                      key={t.titulo}
                      type="button"
                      onClick={() => setTabActiva(t.irA)}
                      className="text-left bg-white p-6 rounded-[24px] border border-gray-100 shadow-sm transition-all hover:shadow-md hover:border-[#2D6A6A]/40"
                    >
                      {interior}
                    </button>
                  ) : (
                    <div key={t.titulo} className="bg-white p-6 rounded-[24px] border border-gray-100 shadow-sm">{interior}</div>
                  );
                })}
              </div>

              {/* Publicaciones activas: ofertas de clínicas y profesionales disponibles, para compartir en redes */}
              <div className="bg-white rounded-[24px] border border-gray-100 p-6 shadow-sm">
                <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[16px] mb-1">Publicaciones activas ({publicacionesActivas.length})</h3>
                <p className="text-[#666666] text-[13px] mb-4">Ofertas de clínicas y profesionales disponibles. Compartilas en redes para que lleguen a más gente.</p>
                {publicacionesActivas.length === 0 ? (
                  <p className="text-[14px] text-[#666666]">No hay publicaciones activas.</p>
                ) : (
                  <>
                    <div className="space-y-2">
                      {publicacionesActivas.slice(0, verTodasPublicaciones ? undefined : 5).map(({ tipo, item }) => (
                        <div
                          key={`${tipo}-${item.id}`}
                          role="link"
                          tabIndex={0}
                          // Toda la caja lleva a esa publicación en la Bolsa (en la misma pestaña, sin abrir otra)
                          onClick={() => navigate(tipo === 'oferta' ? `/bolsa-de-trabajo?oferta=${item.id}` : `/bolsa-de-trabajo?tab=disponibles&disponible=${item.id}`)}
                          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.click(); }}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#F4F7F7] rounded-2xl border border-gray-100 cursor-pointer transition-colors hover:border-[#2D6A6A]/40 hover:bg-[#E8EFEF]"
                        >
                          <div className="min-w-0">
                            <span className={`inline-block text-[11px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-md mb-1 ${tipo === 'oferta' ? 'bg-[#2D6A6A]/10 text-[#2D6A6A]' : esEstudiante(item) ? estiloRol('alumnx').clase : 'bg-[#FF9800]/15 text-[#e68900]'}`}>
                              {tipo === 'oferta' ? 'Clínica busca' : esEstudiante(item) ? 'Estudiante disponible' : 'Profesional disponible'}
                            </span>
                            <p className="text-[#1A3D3D] font-bold text-[14px] truncate">
                              {tipo === 'oferta' ? tituloPuesto(item) : item.nombre}
                            </p>
                            <p className="text-[#666666] text-[13px] truncate">
                              {tipo === 'oferta'
                                ? [item.clinicaNombre, provinciaCorta(item.provincia), `${postsPorOferta[item.id] || 0} postulantes`].filter(Boolean).join(' · ')
                                : [(item.areas || []).join(' · ') || (item.puesto === 'asistente' ? 'Asistente' : ''), provinciaCorta(item.provincia)].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                          {/* Los botones de acá no llevan a la Bolsa: frenamos el toque para que no llegue a la caja */}
                          <div className="shrink-0" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                            <div className="flex flex-wrap items-center gap-2">
                              {tipo === 'oferta' ? <BotonImagenOferta oferta={item} mostrarArroba /> : <BotonImagenOferta disponible={item} mostrarArroba />}
                              <button type="button" onClick={() => marcarCompartida(tipo, item)} disabled={tipo === 'disponible' && esEstudiante(item)}
                                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-bold border transition-colors ${compartidaEnRedes(tipo, item) ? 'border-[#2D6A6A]/30 bg-[#2D6A6A]/10 text-[#2D6A6A]' : 'border-gray-200 bg-white text-[#666666] hover:border-[#2D6A6A] hover:text-[#1A3D3D]'}`}>
                                <Check className="w-3.5 h-3.5" /> {compartidaEnRedes(tipo, item) ? 'Compartida' : 'Ya la compartí'}
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {publicacionesActivas.length > 5 && (
                      <button type="button" onClick={() => setVerTodasPublicaciones(!verTodasPublicaciones)} className="mt-4 text-[14px] font-bold text-[#2D6A6A] hover:text-[#1A3D3D]">
                        {verTodasPublicaciones ? 'Ver menos' : `Ver más (${publicacionesActivas.length - 5})`}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
          {tabActiva === 'ofertas' && (
            ofertas.length > 0 ? ofertas.map(oferta => (
              <CardItem 
                key={oferta.id}
                item={oferta}
                coleccion="ofertasEmpleo"
                nombre={tituloPuesto(oferta)}
                subtitulo={oferta.clinicaNombre}
              />
            )) : (
              <p className="text-center text-[#666666] py-10 bg-white rounded-[24px] border border-gray-100">No hay ofertas publicadas.</p>
            )
          )}
          {tabActiva === 'profesionales' && (
            profesionales.length > 0 ? profesionales.map(prof => (
              <CardItem 
                key={prof.id}
                item={prof}
                coleccion="profesionalesDisponibles"
                nombre={prof.nombre}
                subtitulo={(prof.areas || []).join(' · ') || prof.especialidad}
              />
            )) : (
              <p className="text-center text-[#666666] py-10 bg-white rounded-[24px] border border-gray-100">No hay profesionales disponibles.</p>
            )
          )}
        </div>
      )}
    </div>
  );
}