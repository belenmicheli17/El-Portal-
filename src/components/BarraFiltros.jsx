import React, { useState, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Search, MapPin, ChevronDown, Filter,
  Dog, Cat, Stethoscope, Layers,
  PawPrint, TreeDeciduous,
  Calendar, BookMarked, // <-- NUEVOS ÍCONOS PARA PAPERS
  Home, Siren // <-- NUEVOS ÍCONOS PARA MODALIDAD
} from 'lucide-react';
import { Video as IconoVideo, Ambulance as IconoAmbulancia } from 'lucide-react';
// Importamos los datos centralizados
import especialidadesData from '../data/especialidades.json';
import filtrosConfig from '../data/filtrosConfig.json';
import animalesData from '../data/animales.json';
import { coincideBusqueda } from '../utils/busquedaTolerante';
import provincias from '../data/provincias.js';

import CirculoCarga from './CirculoCarga';
// Compara textos sin tildes ni mayúsculas ("Córdoba" = "cordoba")
const normZona = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); 
// Mapeo de íconos para "Atención por Especie" (por nombre exacto de la opción real)
const iconoEspecieMap = {
  'Medicina Felina Especializada': Cat,
  'Animales Exóticos': PawPrint,
  'Grandes Animales y Medicina Rural': TreeDeciduous
};

// (Borramos el array estático de aniosDisponibles de acá arriba)

// Todas las opciones que se pueden recomendar al escribir (especialidades + animales), sin repetidas
const todasLasOpciones = [
  ...new Set([
    ...especialidadesData.flatMap(g => g.opciones),
    ...Object.values(animalesData).flatMap(g => g.opciones)
  ])
];

const BarraFiltros = ({ 
  tabs = [], 
  activeTab, 
  setActiveTab, 
  searchPlaceholder = "Buscar...",
  searchTerm,
  setSearchTerm,
  showModalidad = true,
  modo = 'default',
  aniosDisponibles = [],
  provinciasDisponibles = {},
  lugaresDisponibles = [],
  perfiles = [],
  onAbrirPerfil,
  especialidadesDisponibles = {},
  hayGuardia24hs = true,
  hayDomicilio = true,
  hayVirtual = true,
  hayUrgenciaDomicilio = true,
  onUrgencia,
  buscandoUbicacion = false
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);
  const [openSection, setOpenSection] = useState(null);
  const filtrosRef = useRef(null);
  const [showProvincia, setShowProvincia] = useState(false);
  const [busquedaZona, setBusquedaZona] = useState('');
  // Controla si el buscador está enfocado (para mostrar las recomendaciones rápidas)
  const [buscadorEnfocado, setBuscadorEnfocado] = useState(false);

  // Ancho del panel de filtros en PC: ocupa todo el ancho de la pantalla,
  // con el mismo margen a la izquierda y a la derecha
  const panelRef = useRef(null);
  const [estiloPanelPC, setEstiloPanelPC] = useState(undefined);
  useEffect(() => {
    if (!showFilters) return;
    const calcular = () => {
      const barra = panelRef.current?.parentElement;
      // En celular y tablet no se toca nada: queda como estaba
      if (!barra || window.innerWidth < 1024) { setEstiloPanelPC(undefined); return; }
      const margen = barra.getBoundingClientRect().left;
      setEstiloPanelPC({ width: document.documentElement.clientWidth - margen * 2 });
    };
    calcular();
    window.addEventListener('resize', calcular);
    return () => window.removeEventListener('resize', calcular);
  }, [showFilters]);

  // Grupo real "Atención por Especie", cargado por el veterinario en su editor de perfil
  const grupoEspecie = especialidadesData.find(g => g.id === 'atencion_por_especie');
  const opcionesEspecie = grupoEspecie ? grupoEspecie.opciones : [];

  // Saca tildes y mayúsculas para comparar lo que escribe la persona con las opciones
  const normalizarTexto = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const textoBusqueda = normalizarTexto(searchTerm);
  // Con menos de 2 letras muestra todo; con 2 o más, solo lo que coincide con la opción o con el nombre del grupo
  // Tolerante: perdona errores de ortografía y entiende sinónimos (ej: "hozonoterapia" encuentra Ozonoterapia)
  const coincideConBusqueda = (opcion, grupoNombre) =>
    textoBusqueda.length < 2 ||
    coincideBusqueda(searchTerm, opcion) ||
    coincideBusqueda(searchTerm, grupoNombre);
  

  // Funciones de lectura de URL
  const getParam = (key) => searchParams.get(key) ? searchParams.get(key).split(',') : [];

  // Recomendaciones rápidas: aparecen a partir de 3 letras (máximo 6)
  // Primero van las que empiezan con lo que escribiste, después las que solo coinciden
  const sugerencias = textoBusqueda.length >= 3
    ? todasLasOpciones
        // Primero una coincidencia simple (contiene lo que escribiste, sin tildes ni mayúsculas).
        // Si no, la búsqueda tolerante que perdona errores de ortografía.
        .filter(opcion => normalizarTexto(opcion).includes(textoBusqueda) || coincideBusqueda(searchTerm, opcion))
        .sort((a, b) => {
          const aEmpieza = normalizarTexto(a).startsWith(textoBusqueda) ? 0 : 1;
          const bEmpieza = normalizarTexto(b).startsWith(textoBusqueda) ? 0 : 1;
          return aEmpieza - bEmpieza;
        })
        .slice(0, 6)
    : [];

  // Perfiles que coinciden con el nombre escrito (desde 3 letras, máximo 4).
  // Cada palabra tiene que estar en el nombre, en cualquier orden: "arenas mercedes" también encuentra a Mercedes Arenas
  const palabrasBusqueda = textoBusqueda.split(' ').filter(Boolean);
  const perfilesSugeridos = textoBusqueda.length >= 3
    ? perfiles
        .filter(p => {
          const nombreCompleto = normalizarTexto(`${p.nombre || ''} ${p.apellido || ''}`);
          return palabrasBusqueda.every(palabra => nombreCompleto.includes(palabra));
        })
        .slice(0, 4)
    : [];

  // Abrir el perfil elegido: limpia el buscador y navega
  const abrirPerfilSugerido = (perfil) => {
    setSearchTerm('');
    setBuscadorEnfocado(false);
    if (document.activeElement) document.activeElement.blur();
    if (onAbrirPerfil) onAbrirPerfil(perfil);
  };

  // Elegir una recomendación: la agrega como filtro, limpia el buscador y cierra el teclado
  const elegirSugerencia = (opcion) => {
    if (!getParam('especialidades').includes(opcion)) toggleFiltro('especialidades', opcion);
    setSearchTerm('');
    setBuscadorEnfocado(false);
    if (document.activeElement) document.activeElement.blur();
  };

  // NUEVO: Agregamos los filtros de papers
  const filtros = {
    zonas: getParam('zonas'),
    especialidades: getParam('especialidades'),
    mascotas: getParam('mascotas'),
    domicilio: searchParams.get('domicilio') === 'true',
    virtual: searchParams.get('virtual') === 'true',
    urgenciaDomicilio: searchParams.get('urgenciaDomicilio') === 'true',
    guardia24hs: searchParams.get('guardia24hs') === 'true',
    categorias_papers: getParam('categorias_papers'),
    anios: getParam('anios')
  };

  // Funciones de escritura en URL
  const toggleFiltro = (categoria, valor) => {
    const params = new URLSearchParams(searchParams);
    let actuales = getParam(categoria);
    
    if (actuales.includes(valor)) {
      actuales = actuales.filter(v => v !== valor);
    } else {
      actuales = [...actuales, valor];
    }

    if (actuales.length > 0) params.set(categoria, actuales.join(','));
    else params.delete(categoria);
    
    setSearchParams(params);
  };



  // Cuántos filtros del panel hay aplicados (para saber si mostrar el botón de borrar)
  const hayFiltrosActivos =
    filtros.especialidades.length > 0 ||
    filtros.mascotas.length > 0 ||
    filtros.categorias_papers.length > 0 ||
    filtros.anios.length > 0 ||
    filtros.domicilio || filtros.virtual || filtros.urgenciaDomicilio || filtros.guardia24hs;

  // Borra todos los filtros del panel de una vez (no toca la provincia ni lo que escribiste en el buscador)
  const borrarFiltros = () => {
    const params = new URLSearchParams(searchParams);
    ['especialidades', 'mascotas', 'categorias_papers', 'anios', 'domicilio', 'virtual', 'urgenciaDomicilio', 'guardia24hs']
      .forEach(clave => params.delete(clave));
    setSearchParams(params);
  };

  // Manejo de scroll dinámico
  const toggleModal = () => {
    const newState = !showFilters;
    setShowFilters(newState);
    if (newState) {
      setTimeout(() => {
        filtrosRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
  };

  // Igual que toggleModal pero solo abre (no cierra si ya está abierto)
  const openModal = () => {
    if (!showFilters) {
      setShowFilters(true);
      setTimeout(() => {
        filtrosRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
  };

  return (
    <div ref={filtrosRef} className="max-w-5xl mx-auto w-full relative z-30 px-3 mt-0 font-['Inter'] scroll-mt-4 sm:scroll-mt-15">
      
      {/* OVERLAY FONDO OSCURO */}
      {showFilters && (
        <div 
          className="fixed inset-0 bg-[#1A3D3D]/10 backdrop-blur-[2px] z-20 transition-opacity" 
          onClick={() => setShowFilters(false)}
        />
      )}

                  {/* PESTAÑAS DESKTOP — arriba de la tarjeta, tipo solapa (estilo Doctoralia) */}
      {tabs.length > 0 && (
        <div className="hidden md:inline-flex gap-1 relative z-20 bg-[#F4F7F7] rounded-t-[16px] px-1.5 overflow-hidden">
          {tabs.filter(t => t.id !== 'todos').map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-6 py-2.5 rounded-t-[14px] text-[15px] md:text-[14px] font-semibold transition-all ${
                  isActive ? 'bg-white text-[#1A3D3D]' : 'bg-transparent text-[#666666] hover:text-[#1A3D3D]'
                }`}
              >
                {Icon && <Icon className="w-4 h-4" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* BARRA PRINCIPAL */}
      <div className={`bg-white rounded-[24px] md:rounded-tl-none p-2 border border-gray-100 shadow-[0_8px_30px_rgb(0,0,0,0.08)] flex md:inline-flex flex-col md:flex-row items-stretch md:items-center gap-2 relative z-30 md:-mt-px transition-all duration-300 ${showFilters ? 'rounded-b-none' : ''}`}>
        
        {/* MÓVIL: toggle doble (+ botón filtros solo si NO es modo default) */}
        {tabs.length > 0 && (
          <div className="flex md:hidden items-center gap-2 w-full">
            <div className="grid grid-cols-2 bg-[#F4F7F7] p-1.5 rounded-[20px] flex-1">
              {tabs.filter(t => t.id !== 'todos').map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl text-[15px] md:text-[13px] font-medium transition-all ${
                      activeTab === tab.id ? 'bg-white text-[#1A3D3D] shadow-sm' : 'text-[#666666] hover:text-[#1A3D3D]'
                    }`}
                  >
                    {Icon && <Icon className="w-4 h-4" />}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {modo !== 'default' && (
              <button
                onClick={toggleModal}
                className={`shrink-0 px-4 py-3.5 rounded-[18px] text-[15px] md:text-[13px] font-medium flex items-center justify-center gap-2 transition-all duration-300 ${
                  showFilters ? 'bg-[#1A3D3D] text-white shadow-md' : 'bg-[#F4F7F7] text-[#666666] hover:bg-gray-200'
                }`}
              >
                <Filter className="w-4 h-4" />
                <span>Filtros</span>
              </button>
            )}
          </div>
        )}
        
        {/* BUSCADOR + PROVINCIA/LOCALIDAD + BOTÓN BUSCAR */}
        <div className="flex flex-col md:flex-row gap-2 flex-1 w-full">
          <div className="md:w-[400px] md:flex-none w-full relative flex items-center bg-[#F4F7F7] border border-transparent focus-within:border-[#2D6A6A] rounded-[20px] md:rounded-full px-4 py-3 md:py-2.5 transition-all">
            <Search className="text-[#666666] w-4 h-4 shrink-0" />
            <input 
              type="search" 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onFocus={() => {
                setBuscadorEnfocado(true);
                // En celular NO abrimos el panel ni hacemos scroll (eso hacía saltar la pantalla).
                // En PC sigue abriéndose como antes.
                if (modo === 'default' && window.innerWidth >= 768) openModal();
              }}
              onBlur={() => setBuscadorEnfocado(false)}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent border-none pl-3 pr-2 py-0.5 text-[16px] md:text-[15px] font-medium focus:outline-none focus:ring-0 text-[#1A3D3D] placeholder:text-[#888888]" 
            />

            {/* RECOMENDACIONES RÁPIDAS: perfiles y especialidades, desde 3 letras, solo si el panel de filtros está cerrado */}
            {buscadorEnfocado && !showFilters && (perfilesSugeridos.length > 0 || sugerencias.length > 0) && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl border border-gray-100 shadow-xl z-50 py-2 overflow-hidden">
                {perfilesSugeridos.length > 0 && (
                  <>
                    <p className="px-4 pt-1 pb-1 text-[15px] md:text-[12px] font-bold text-gray-400">Perfiles</p>
                    {perfilesSugeridos.map(p => {
                      const esProfesional = p.tipo === 'profesional';
                      const nombreMostrado = esProfesional ? `${p.nombre || ''} ${p.apellido || ''}`.trim() : p.nombre;
                      return (
                        <button
                          key={`${p.tipo}-${p.id}`}
                          type="button"
                          // onMouseDown + preventDefault evita que el buscador pierda el foco antes de tocar la opción
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => abrirPerfilSugerido(p)}
                          className="w-full flex items-center gap-3 text-left px-4 py-2.5 hover:bg-[#F4F7F7] transition-colors"
                        >
                          {p.foto ? (
                            <img src={p.foto} alt="" className={`w-9 h-9 shrink-0 object-cover ${esProfesional ? 'rounded-full' : 'rounded-xl'}`} />
                          ) : (
                            <span className={`w-9 h-9 shrink-0 bg-[#FFF5EE] border border-[#FFE4D6] text-[#df803b] font-bold text-[15px] md:text-[14px] flex items-center justify-center ${esProfesional ? 'rounded-full' : 'rounded-xl'}`}>
                              {(nombreMostrado || '?').charAt(0).toUpperCase()}
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] md:text-[14px] font-bold text-[#1A3D3D]">{nombreMostrado}</span>
                            <span className="block truncate text-[15px] md:text-[12px] text-[#666666]">{esProfesional ? (p.especialidad || 'Profesional') : 'Clínica'}</span>
                          </span>
                        </button>
                      );
                    })}
                  </>
                )}
                {sugerencias.length > 0 && (
                  <>
                    {perfilesSugeridos.length > 0 && <p className="px-4 pt-2 pb-1 text-[15px] md:text-[12px] font-bold text-gray-400 border-t border-gray-100 mt-1">Especialidades</p>}
                    {sugerencias.map(opcion => (
                      <button
                        key={opcion}
                        type="button"
                        // onMouseDown + preventDefault evita que el buscador pierda el foco antes de tocar la opción
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => elegirSugerencia(opcion)}
                        className="w-full flex items-center gap-2 text-left px-4 py-2.5 text-[15px] md:text-[14px] font-medium text-[#666666] hover:bg-[#F4F7F7] hover:text-[#2D6A6A] transition-colors"
                      >
                        <Search className="w-4 h-4 text-[#2D6A6A] shrink-0" />
                        <span className="truncate">{opcion}</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>

                  {/* CAMPO ZONA: se puede escribir una provincia, ciudad o barrio */}
          {modo === 'default' && (
            <div className="relative w-full md:w-[250px] shrink-0">
              <div className="w-full flex items-center gap-2 bg-[#F4F7F7] border border-transparent focus-within:border-[#2D6A6A] rounded-[20px] md:rounded-full px-4 py-3 md:py-2.5 transition-all">
                <MapPin className="text-[#666666] w-4 h-4 shrink-0" />
                <input
                  type="text"
                  value={showProvincia ? busquedaZona : (filtros.zonas[0] || '')}
                  onChange={(e) => { setBusquedaZona(e.target.value); setShowProvincia(true); }}
                  onFocus={() => { setBusquedaZona(''); setShowProvincia(true); }}
                  placeholder="Provincia, ciudad o barrio"
                  autoComplete="off"
                  className="flex-1 min-w-0 bg-transparent outline-none truncate text-[15px] font-medium text-[#1A3D3D] placeholder:text-[#888888]"
                />
                <ChevronDown className={`w-4 h-4 text-[#666666] shrink-0 transition-transform ${showProvincia ? 'rotate-180' : ''}`} />
              </div>

              {showProvincia && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowProvincia(false)} />
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl border border-gray-100 shadow-xl z-50 max-h-64 overflow-y-auto custom-scrollbar py-2">
                    {(() => {
                      const elegir = (valor) => {
                        const params = new URLSearchParams(searchParams);
                        if (valor) params.set('zonas', valor);
                        else params.delete('zonas');
                        setSearchParams(params);
                        setBusquedaZona('');
                        setShowProvincia(false);
                      };
                      const escribiendo = busquedaZona.trim().length >= 2;
                      const ordenTipo = { Provincia: 0, Ciudad: 1, Barrio: 2 };
                      // Si no llegó la lista de lugares, usamos solo las provincias
                      const base = lugaresDisponibles.length > 0
                        ? lugaresDisponibles
                        : provincias.filter(p => provinciasDisponibles[p]).map(p => ({ valor: p, tipo: 'Provincia', etiqueta: p, detalle: '', cantidad: provinciasDisponibles[p] }));
                      // Sin escribir: las provincias de siempre. Escribiendo: lo que coincide.
                      const filas = escribiendo
                        ? base
                            .filter(l => normZona(`${l.etiqueta} ${l.detalle}`).includes(normZona(busquedaZona.trim())))
                            .sort((a, b) => (ordenTipo[a.tipo] - ordenTipo[b.tipo]) || (b.cantidad - a.cantidad))
                            .slice(0, 12)
                        : provincias.map(p => base.find(l => l.tipo === 'Provincia' && l.valor === p)).filter(Boolean);
                      return (
                        <>
                          {!escribiendo && (
                            <button
                              type="button"
                              onClick={() => elegir('')}
                              className={`w-full text-left px-4 py-2.5 text-[15px] md:text-[13px] font-medium transition-colors ${!filtros.zonas[0] ? 'text-[#2D6A6A] bg-[#F4F7F7]' : 'text-[#666666] hover:bg-[#F4F7F7]'}`}
                            >
                              Todas las zonas
                            </button>
                          )}
                          {filas.map(l => {
                            const activo = filtros.zonas[0] === l.valor;
                            return (
                              <button
                                key={`${l.tipo}-${l.valor}`}
                                type="button"
                                onClick={() => elegir(l.valor)}
                                className={`w-full text-left px-4 py-2.5 text-[15px] md:text-[13px] font-medium transition-colors flex items-center justify-between gap-2 ${activo ? 'text-[#2D6A6A] bg-[#F4F7F7]' : 'text-[#666666] hover:bg-[#F4F7F7]'}`}
                              >
                                <span className="min-w-0">
                                  <span className="block truncate">{l.etiqueta}</span>
                                  {escribiendo && (
                                     <span className="block truncate text-[15px] md:text-[12px] text-gray-400">{l.tipo}{l.detalle ? ` · ${l.detalle}` : ''}</span>
                                  )}
                                </span>
                                <span className="text-[15px] md:text-[11px] text-gray-400 font-bold shrink-0">{l.cantidad}</span>
                              </button>
                            );
                          })}
                          {escribiendo && filas.length === 0 && (
                            <p className="px-4 py-3 text-[15px] md:text-[13px] text-[#666666]">Todavía no hay perfiles en "{busquedaZona.trim()}". ¿Probamos con otra zona?</p>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </>
              )}
            </div>
          )}

          {/* BOTONES FILTROS (solo celular) + BUSCAR — modo default */}
          {modo === 'default' && (
            <div className="flex gap-2 w-full md:w-auto shrink-0">
              {/* Botón Filtros: solo se ve en celular. Abre/cierra el panel con modalidad, especie, etc. */}
              <button
                type="button"
                onClick={toggleModal}
                className={`md:hidden flex-1 px-5 py-3 rounded-[20px] text-[15px] md:text-[13px] font-semibold flex items-center justify-center gap-2 transition-all duration-300 ${
                  showFilters ? 'bg-[#1A3D3D] text-white shadow-md' : 'bg-[#F4F7F7] text-[#1A3D3D] hover:bg-gray-200'
                }`}
              >
                <Filter className="w-4 h-4" />
                <span>Filtros</span>
                {/* Globito con la cantidad de filtros aplicados */}
                {(filtros.especialidades.length + [filtros.domicilio, filtros.virtual, filtros.urgenciaDomicilio, filtros.guardia24hs].filter(Boolean).length) > 0 && (
                  <span className={`text-[15px] md:text-[11px] font-bold rounded-full px-2 py-0.5 ${showFilters ? 'bg-white/20 text-white' : 'bg-[#2D6A6A] text-white'}`}>
                    {filtros.especialidades.length + [filtros.domicilio, filtros.virtual, filtros.urgenciaDomicilio, filtros.guardia24hs].filter(Boolean).length}
                  </span>
                )}
              </button>

              {/* BOTÓN BUSCAR — cierra el panel y muestra los resultados */}
              <button
                onClick={() => setShowFilters(false)}
                className="flex-1 md:flex-none shrink-0 bg-[#2D6A6A] text-white px-7 py-3 md:py-2.5 rounded-[20px] md:rounded-full text-[15px] md:text-[14px] font-semibold flex items-center justify-center gap-2 hover:bg-[#1A3D3D] transition-colors shadow-sm"
              >
                <Search className="w-4 h-4" /> Buscar
              </button>
            </div>
          )}
        </div>
       

        {/* BOTÓN ABRIR MODAL FILTROS — desktop, solo si NO es modo default */}
        {modo !== 'default' && (
          <button 
            onClick={toggleModal} 
            className={`hidden md:flex w-auto px-6 py-3 rounded-[18px] text-[15px] md:text-[13px] font-medium items-center justify-center gap-2 transition-all duration-300 shrink-0 ${
              showFilters ? 'bg-[#1A3D3D] text-white shadow-md' : 'bg-[#F4F7F7] text-[#666666] hover:bg-gray-200'
            }`}
          >
            <Filter className="w-4 h-4" /> Filtros
          </button>
        )}

        {/* MODAL DESPLEGABLE DE FILTROS */}
        {showFilters && (
          <div ref={panelRef} style={estiloPanelPC} className="absolute top-full left-0 right-0 mt-0 bg-white rounded-t-none lg:rounded-tr-[32px] rounded-b-[32px] p-6 sm:p-8 border-x border-b border-gray-100 shadow-2xl z-40 animate-in fade-in slide-in-from-top-4 cursor-default">
            
            <div className={`grid grid-cols-1 gap-0 lg:gap-10 lg:divide-x lg:divide-gray-100 mb-6 ${modo === 'papers' ? 'lg:grid-cols-3' : 'lg:grid-cols-[minmax(0,1fr)_300px]'}`}>
              
              {modo === 'papers' ? (
                /* ======================================================== */
                /* MODO PAPERS: ESPECIALIDAD | CATEGORÍA | AÑO              */
                /* ======================================================== */
                <>
                  {/* COLUMNA 1: ESPECIALIDAD */}
                  <div className="border-b border-gray-100 lg:border-none">
                    <h3 
                      onClick={() => setOpenSection(openSection === 'especialidad' ? null : 'especialidad')}
                      className="font-['Montserrat'] font-black text-[#1A3D3D] text-[15px] md:text-[12px] lg:text-[13px] uppercase tracking-[0.08em] md:tracking-[0.2em] py-4 lg:py-0 lg:mb-4 flex items-center justify-between cursor-pointer lg:cursor-default transition-opacity hover:opacity-80 lg:hover:opacity-100 select-none"
                    >
                      <span className="flex items-center gap-2"><Stethoscope className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-[#2D6A6A]" /> Especialidad Médica
                      {openSection !== 'especialidad' && filtros.especialidades.length > 0 && (
                        <span className="text-[15px] md:text-[11px] text-gray-400 font-medium ml-0.5 lowercase truncate max-w-[150px]">
                          {filtros.especialidades.join(', ')}
                        </span>
                      )}
                      </span>
                      <ChevronDown className={`w-5 h-5 text-[#2D6A6A] lg:hidden transition-transform duration-300 ${openSection === 'especialidad' ? 'rotate-180' : ''}`} />
                    </h3>

                    <div className={`overflow-hidden transition-all duration-300 ease-in-out lg:max-h-none lg:opacity-100 ${openSection === 'especialidad' ? 'max-h-[800px] opacity-100 pb-4 lg:pb-0' : 'max-h-0 opacity-0'}`}>
                      <div className="flex flex-wrap gap-2 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                        {especialidadesData.map(e => {
                          const isActive = filtros.especialidades.includes(e.nombre_mostrar);
                          return (
                            <span 
                              key={e.id} 
                              onClick={() => toggleFiltro('especialidades', e.nombre_mostrar)}
                              className={`px-3 py-1.5 text-[15px] md:text-[13px] font-medium rounded-xl cursor-pointer transition-colors ${isActive ? 'bg-[#2D6A6A] text-white shadow-sm' : 'bg-[#F4F7F7] text-[#666666] hover:bg-gray-200'}`}
                            >
                              {e.nombre_mostrar}
                            </span>
                          )
                        })}
                      </div>
                    </div>
                  </div>

                  {/* COLUMNA 2: CATEGORÍA DEL PAPER */}
                  <div className="border-b border-gray-100 lg:border-none lg:pl-10">
                    <h3 
                      onClick={() => setOpenSection(openSection === 'categoria' ? null : 'categoria')}
                      className="font-['Montserrat'] font-black text-[#1A3D3D] text-[15px] md:text-[12px] lg:text-[13px] uppercase tracking-[0.08em] md:tracking-[0.2em] py-4 lg:py-0 lg:mb-4 flex items-center justify-between cursor-pointer lg:cursor-default transition-opacity hover:opacity-80 lg:hover:opacity-100 select-none"
                    >
                      <span className="flex items-center gap-2"><BookMarked className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-[#2D6A6A]" /> Tipo de Paper
                      {openSection !== 'categoria' && filtros.categorias_papers.length > 0 && (
                        <span className="text-[15px] md:text-[11px] text-gray-400 font-medium ml-0.5 lowercase truncate max-w-[150px]">
                          {filtros.categorias_papers.join(', ')}
                        </span>
                      )}
                      </span>
                      <ChevronDown className={`w-5 h-5 text-[#2D6A6A] lg:hidden transition-transform duration-300 ${openSection === 'categoria' ? 'rotate-180' : ''}`} />
                    </h3>

                    <div className={`overflow-hidden transition-all duration-300 ease-in-out lg:max-h-none lg:opacity-100 ${openSection === 'categoria' ? 'max-h-[800px] opacity-100 pb-4 lg:pb-0' : 'max-h-0 opacity-0'}`}>
                      <div className="flex flex-col gap-1.5 pr-2">
                        {filtrosConfig.categorias_papers?.map(cat => {
                          const isActive = filtros.categorias_papers.includes(cat);
                          return (
                            <button 
                              key={cat} 
                              onClick={() => toggleFiltro('categorias_papers', cat)} 
                              className={`text-[15px] md:text-[13px] px-3 py-2 rounded-lg text-left transition-colors font-medium ${isActive ? 'bg-[#2D6A6A] text-white' : 'hover:bg-[#F4F7F7] text-[#666666]'}`}
                            >
                              {cat}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>

                  {/* COLUMNA 3: AÑO DE PUBLICACIÓN */}
                  <div className="border-none lg:pl-10">
                    <h3 
                      onClick={() => setOpenSection(openSection === 'anio' ? null : 'anio')}
                      className="font-['Montserrat'] font-black text-[#1A3D3D] text-[15px] md:text-[12px] lg:text-[13px] uppercase tracking-[0.08em] md:tracking-[0.2em] py-4 lg:py-0 lg:mb-4 flex items-center justify-between cursor-pointer lg:cursor-default transition-opacity hover:opacity-80 lg:hover:opacity-100 select-none"
                    >
                      <span className="flex items-center gap-2"><Calendar className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-[#2D6A6A]" /> Año de Publicación</span>
                      <ChevronDown className={`w-5 h-5 text-[#2D6A6A] lg:hidden transition-transform duration-300 ${openSection === 'anio' ? 'rotate-180' : ''}`} />
                    </h3>

                    <div className={`overflow-hidden transition-all duration-300 ease-in-out lg:max-h-none lg:opacity-100 ${openSection === 'anio' ? 'max-h-[800px] opacity-100 pb-4 lg:pb-0' : 'max-h-0 opacity-0'}`}>
                      <div className="flex flex-wrap gap-2">
                        {aniosDisponibles.map(anio => {
                          const isActive = filtros.anios.includes(anio);
                          return (
                            <span 
                              key={anio} 
                              onClick={() => toggleFiltro('anios', anio)} 
                              className={`px-4 py-2 text-[15px] md:text-[13px] font-medium rounded-xl cursor-pointer transition-colors border ${isActive ? 'bg-[#2D6A6A] text-white border-[#2D6A6A] shadow-sm' : 'bg-white text-[#666666] border-gray-200 hover:border-[#2D6A6A]/50 hover:bg-gray-50'}`}
                            >
                              {anio}
                            </span>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                /* ======================================================== */
                /* MODO DEFAULT (CARTILLA): ESPECIALIDAD | MODALIDAD Y MASCOTAS */
                /* ======================================================== */
                <>
                  {/* 1. COLUMNA ESPECIALIDAD */}
                  <div className="border-b border-gray-100 lg:border-none">
                    <h3 
                      onClick={() => setOpenSection(openSection === 'especialidad' ? null : 'especialidad')}
                      className="font-['Montserrat'] font-black text-[#1A3D3D] text-[15px] md:text-[12px] lg:text-[13px] uppercase tracking-[0.08em] md:tracking-[0.2em] py-4 lg:py-0 lg:mb-4 flex items-center justify-between cursor-pointer lg:cursor-default transition-opacity hover:opacity-80 lg:hover:opacity-100 select-none"
                    >
                      <span className="flex items-center gap-2"><Stethoscope className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-[#2D6A6A]" /> Especialidad
                      {openSection !== 'especialidad' && filtros.especialidades.length > 0 && (
                        <span className="text-[15px] md:text-[11px] text-gray-400 font-medium ml-0.5 lowercase truncate max-w-[150px]">
                          {filtros.especialidades.join(', ')}
                        </span>
                      )}
                      </span>
                      <ChevronDown className={`w-5 h-5 text-[#2D6A6A] lg:hidden transition-transform duration-300 ${openSection === 'especialidad' ? 'rotate-180' : ''}`} />
                    </h3>

                    <div className={`overflow-hidden transition-all duration-300 ease-in-out lg:max-h-none lg:opacity-100 ${openSection === 'especialidad' ? 'max-h-[800px] opacity-100 pb-4 lg:pb-0' : 'max-h-0 opacity-0'}`}>
                      <div className="flex flex-col gap-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                        {/* PERFILES que coinciden con lo que escribiste en el buscador */}
                        {perfilesSugeridos.length > 0 && (
                          <div>
                            <p className="text-[15px] md:text-[11px] font-black text-[#1A3D3D] uppercase tracking-[0.15em] mb-2 opacity-50">Perfiles</p>
                            <div className="flex flex-wrap gap-2">
                              {perfilesSugeridos.map(p => {
                                const esProfesional = p.tipo === 'profesional';
                                const nombreMostrado = esProfesional ? `${p.nombre || ''} ${p.apellido || ''}`.trim() : p.nombre;
                                return (
                                  <button
                                    key={`${p.tipo}-${p.id}`}
                                    type="button"
                                    onClick={() => abrirPerfilSugerido(p)}
                                    className="flex items-center gap-2.5 bg-[#F4F7F7] hover:bg-gray-200 rounded-xl pl-2 pr-4 py-2 text-left transition-colors"
                                  >
                                    {p.foto ? (
                                      <img src={p.foto} alt="" className={`w-8 h-8 shrink-0 object-cover ${esProfesional ? 'rounded-full' : 'rounded-lg'}`} />
                                    ) : (
                                      <span className={`w-8 h-8 shrink-0 bg-[#FFF5EE] border border-[#FFE4D6] text-[#df803b] font-bold text-[15px] md:text-[13px] flex items-center justify-center ${esProfesional ? 'rounded-full' : 'rounded-lg'}`}>
                                        {(nombreMostrado || '?').charAt(0).toUpperCase()}
                                      </span>
                                    )}
                                    <span className="min-w-0">
                                      <span className="block truncate text-[15px] md:text-[13px] font-bold text-[#1A3D3D]">{nombreMostrado}</span>
                                      <span className="block truncate text-[15px] md:text-[12px] text-[#666666]">{esProfesional ? (p.especialidad || 'Profesional') : 'Clínica'}</span>
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        {especialidadesData.filter(grupo => grupo.id !== 'atencion_por_especie').map(grupo => {
                          const opcionesFiltradas = grupo.opciones.filter(
                            opcion => (Object.keys(especialidadesDisponibles).length === 0 || especialidadesDisponibles[opcion])
                              && coincideConBusqueda(opcion, grupo.grupo)
                          );
                          if (opcionesFiltradas.length === 0) return null;
                          return (
                            <div key={grupo.id}>
                              <p className="text-[15px] md:text-[11px] font-black text-[#1A3D3D] uppercase tracking-[0.15em] mb-2 opacity-50">
                                {grupo.grupo}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {opcionesFiltradas.map(opcion => {
                                  const isActive = filtros.especialidades.includes(opcion);
                                  const cantidad = especialidadesDisponibles[opcion] || 0;
                                  return (
                                    <span
                                      key={opcion}
                                      onClick={() => toggleFiltro('especialidades', opcion)}
                                      className={`px-3 py-1.5 text-[15px] md:text-[13px] font-medium rounded-xl cursor-pointer transition-colors flex items-center gap-1.5 ${isActive ? 'bg-[#2D6A6A] text-white shadow-sm' : 'bg-[#F4F7F7] text-[#666666] hover:bg-gray-200'}`}
                                    >
                                      {opcion}
                                      {cantidad > 0 && (
                                        <span className={`text-[15px] md:text-[11px] font-bold ${isActive ? 'text-white/70' : 'text-gray-400'}`}>
                                          ({cantidad})
                                        </span>
                                      )}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* 2. COLUMNA COMBINADA: MODALIDAD Y MASCOTAS */}
                  <div className="flex flex-col gap-0 lg:gap-8 lg:pl-10">
                    
                    {/* Modalidad Condicional */}
                    {showModalidad && (
                      <div className="border-b border-gray-100 lg:border-none">
                        <h3 
                          onClick={() => setOpenSection(openSection === 'modalidad' ? null : 'modalidad')}
                          className="font-['Montserrat'] font-black text-[#1A3D3D] text-[15px] md:text-[12px] lg:text-[13px] uppercase tracking-[0.08em] md:tracking-[0.2em] py-4 lg:py-0 lg:mb-4 flex items-center justify-between cursor-pointer lg:cursor-default transition-opacity hover:opacity-80 lg:hover:opacity-100 select-none"
                        >
                          <span className="flex items-center gap-2">
                            <Layers className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-[#2D6A6A]" /> Modalidad
                          </span>
                          <ChevronDown className={`w-5 h-5 text-[#2D6A6A] lg:hidden transition-transform duration-300 ${openSection === 'modalidad' ? 'rotate-180' : ''}`} />
                        </h3>

                        <div className={`overflow-hidden transition-all duration-300 ease-in-out lg:max-h-none lg:opacity-100 ${openSection === 'modalidad' ? 'max-h-[300px] opacity-100 pb-4 lg:pb-0' : 'max-h-0 opacity-0'}`}>
                          <div className="grid grid-cols-2 lg:grid-cols-1 gap-3 lg:gap-2 lg:[&>button]:p-2 lg:[&>button]:rounded-xl lg:[&>button]:border lg:[&>button>div]:w-8 lg:[&>button>div]:h-8">
                            {/* BOTÓN: ATENCIÓN A DOMICILIO (solo si alguien la ofrece) */}
                            {(hayDomicilio || filtros.domicilio) && (
                            <button
                              type="button"
                              onClick={() => {
                                const params = new URLSearchParams(searchParams);
                                if (!filtros.domicilio) params.set('domicilio', 'true');
                                else params.delete('domicilio');
                                setSearchParams(params);
                              }}
                              className={`flex items-center gap-3 p-3 rounded-2xl border-2 transition-all text-left ${
                                filtros.domicilio
                                  ? 'bg-blue-600 border-blue-600 shadow-md'
                                  : 'bg-blue-50 border-blue-100 hover:border-blue-300'
                              }`}
                            >
                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${filtros.domicilio ? 'bg-white/20 text-white' : 'bg-white text-blue-600 border border-blue-100'}`}>
                                <Home className="w-5 h-5" />
                              </div>
                              <span className={`text-[15px] md:text-[13px] font-bold leading-tight ${filtros.domicilio ? 'text-white' : 'text-blue-700'}`}>
                                Atiende a domicilio
                              </span>
                            </button>

                            )}
                            {(hayUrgenciaDomicilio || filtros.urgenciaDomicilio) && (
                            <button
                              type="button"
                              onClick={() => {
                                const params = new URLSearchParams(searchParams);
                                if (!filtros.urgenciaDomicilio) params.set('urgenciaDomicilio', 'true');
                                else params.delete('urgenciaDomicilio');
                                setSearchParams(params);
                              }}
                              className={`flex items-center gap-3 p-3 rounded-2xl border-2 transition-all text-left ${
                                filtros.urgenciaDomicilio
                                  ? 'bg-red-500 border-red-500 shadow-md'
                                  : 'bg-red-50 border-red-100 hover:border-red-300'
                              }`}
                            >
                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${filtros.urgenciaDomicilio ? 'bg-white/20 text-white' : 'bg-white text-red-600 border border-red-100'}`}>
                                <IconoAmbulancia className="w-5 h-5" />
                              </div>
                              <span className={`text-[15px] md:text-[13px] font-bold leading-tight ${filtros.urgenciaDomicilio ? 'text-white' : 'text-red-700'}`}>
                                Urgencia a domicilio
                              </span>
                            </button>

                            )}

                            {/* BOTÓN: CONSULTA VIRTUAL (solo si alguien la ofrece) */}
                            {(hayVirtual || filtros.virtual) && (
                            <button
                              type="button"
                              onClick={() => {
                                const params = new URLSearchParams(searchParams);
                                if (!filtros.virtual) params.set('virtual', 'true');
                                else params.delete('virtual');
                                setSearchParams(params);
                              }}
                              className={`flex items-center gap-3 p-3 rounded-2xl border-2 transition-all text-left ${
                                filtros.virtual
                                  ? 'bg-[#2D6A6A] border-[#2D6A6A] shadow-md'
                                  : 'bg-[#2D6A6A]/10 border-[#2D6A6A]/20 hover:border-[#2D6A6A]/50'
                              }`}
                            >
                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${filtros.virtual ? 'bg-white/20 text-white' : 'bg-white text-[#2D6A6A] border border-[#2D6A6A]/20'}`}>
                                <IconoVideo className="w-5 h-5" />
                              </div>
                              <span className={`text-[15px] md:text-[13px] font-bold leading-tight ${filtros.virtual ? 'text-white' : 'text-[#1A3D3D]'}`}>
                                Consulta virtual
                              </span>
                            </button>

                            )}

                            {hayGuardia24hs && (
                            <button
                              type="button"
                              onClick={() => {
                                const params = new URLSearchParams(searchParams);
                                if (!filtros.guardia24hs) params.set('guardia24hs', 'true');
                                else params.delete('guardia24hs');
                                setSearchParams(params);
                              }}
                              className={`relative flex items-center gap-3 p-3 rounded-2xl border-2 transition-all text-left ${
                                filtros.guardia24hs
                                  ? 'bg-red-500 border-red-500 shadow-md'
                                  : 'bg-red-50 border-red-100 hover:border-red-300'
                              }`}
                            >
                              <span className="absolute top-2.5 right-2.5 flex h-2.5 w-2.5">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${filtros.guardia24hs ? 'bg-white' : 'bg-red-500'}`}></span>
                              </span>
                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${filtros.guardia24hs ? 'bg-white/20 text-white' : 'bg-white text-red-600 border border-red-100'}`}>
                                <Siren className="w-5 h-5" />
                              </div>
                              <span className={`text-[15px] md:text-[13px] font-bold leading-tight ${filtros.guardia24hs ? 'text-white' : 'text-red-700'}`}>
                                Guardia 24hs
                              </span>
                            </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Atención por Especie (datos reales cargados por el veterinario en su editor) */}
                    <div className="border-none">
                      <h3 
                        onClick={() => setOpenSection(openSection === 'mascotas' ? null : 'mascotas')}
                        className="font-['Montserrat'] font-black text-[#1A3D3D] text-[15px] md:text-[12px] lg:text-[13px] uppercase tracking-[0.08em] md:tracking-[0.2em] py-4 lg:py-0 lg:mb-4 flex items-center justify-between cursor-pointer lg:cursor-default transition-opacity hover:opacity-80 lg:hover:opacity-100 select-none"
                      >
                        <span className="flex items-center gap-2">
                          <Dog className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-[#2D6A6A]" /> Atención por Especie
                        </span>
                        <ChevronDown className={`w-5 h-5 text-[#2D6A6A] lg:hidden transition-transform duration-300 ${openSection === 'mascotas' ? 'rotate-180' : ''}`} />
                      </h3>

                      <div className={`overflow-hidden transition-all duration-300 ease-in-out lg:max-h-none lg:opacity-100 ${openSection === 'mascotas' ? 'max-h-[400px] opacity-100 pb-4 lg:pb-0' : 'max-h-0 opacity-0'}`}>
                        <div className="flex flex-wrap gap-2">
                          {/* Animales que atiende, se despliegan al elegir la especie. Solo aparecen los que atiende alguien */}
                          {Object.values(animalesData).map(grupo => {
                            if (!filtros.especialidades.includes(grupo.padre)) return null;
                            const visibles = grupo.opciones.filter(a => especialidadesDisponibles[a] || filtros.especialidades.includes(a));
                            if (visibles.length === 0) return null;
                            return (
                              <div key={grupo.padre} className="order-last basis-full w-full flex flex-wrap items-center gap-2 pl-3 border-l-2 border-[#2D6A6A]/20">
                                <p className="w-full text-[15px] md:text-[11px] font-black text-[#1A3D3D] uppercase tracking-[0.15em] opacity-50">{grupo.padre}: ¿cuáles?</p>
                                {visibles.map(animal => {
                                  const isActive = filtros.especialidades.includes(animal);
                                  const cantidad = especialidadesDisponibles[animal] || 0;
                                  return (
                                    <span
                                      key={animal}
                                      onClick={() => toggleFiltro('especialidades', animal)}
                                      className={`px-3 py-1.5 text-[15px] md:text-[13px] font-medium rounded-xl cursor-pointer transition-colors flex items-center gap-1.5 ${isActive ? 'bg-[#2D6A6A] text-white shadow-sm' : 'bg-[#F4F7F7] text-[#666666] hover:bg-gray-200'}`}
                                    >
                                      {animal}
                                      {cantidad > 0 && <span className={`text-[15px] md:text-[11px] font-bold ${isActive ? 'text-white/70' : 'text-gray-400'}`}>({cantidad})</span>}
                                    </span>
                                  );
                                })}
                              </div>
                            );
                          })}
                          {opcionesEspecie.filter(opcion => Object.keys(especialidadesDisponibles).length === 0 || especialidadesDisponibles[opcion] || filtros.especialidades.includes(opcion)).map(opcion => {
                            const isActive = filtros.especialidades.includes(opcion);
                            const IconComponent = iconoEspecieMap[opcion] || PawPrint; 
                            return (
                              <span 
                                key={opcion} 
                                onClick={() => toggleFiltro('especialidades', opcion)}
                                className={`px-3 py-2 text-[15px] md:text-[13px] font-medium rounded-xl cursor-pointer transition-colors flex items-center gap-1.5 border ${
                                  isActive ? 'bg-[#2D6A6A] text-white border-[#2D6A6A] shadow-sm' : 'bg-white text-[#666666] border-gray-200 hover:border-[#2D6A6A]/50 hover:bg-gray-50'
                                }`}
                              >
                                <IconComponent className="w-3.5 h-3.5" />
                                {opcion}
                              </span>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* BORRAR FILTROS — al pie del panel, solo si hay filtros aplicados */}
            {hayFiltrosActivos && (
              <div className="pt-5 border-t border-gray-100 flex justify-center">
                <button
                  type="button"
                  onClick={borrarFiltros}
                  className="px-6 py-2.5 rounded-xl bg-[#F4F7F7] text-[#1A3D3D] text-[15px] md:text-[13px] font-semibold hover:bg-gray-200 transition-all duration-300 ease-in-out"
                >
                  Borrar filtros
                </button>
              </div>
            )}
            
          </div>
        )}
      </div>

      {/* EXTENSIÓN DE URGENCIA — solapa que cuelga debajo de la barra (solo PC, solo si hay clínicas con guardia 24hs y la pantalla pasó la función onUrgencia) */}
      {modo === 'default' && hayGuardia24hs && onUrgencia && (
        <div className="block relative z-20 -mt-5">
          <button aria-busy={buscandoUbicacion}
            type="button"
            onClick={onUrgencia}
            disabled={buscandoUbicacion}
            className="inline-flex items-center gap-2 pt-6.5 pb-3 px-6 bg-red-600 hover:bg-red-700 text-white rounded-b-[16px] text-[15px] md:text-[14px] font-semibold shadow-md transition-all duration-300 ease-in-out disabled:opacity-70"
          >
            {buscandoUbicacion ? (
              <>
                <CirculoCarga className="w-4 h-4" />
                <span>Buscando guardia cerca tuyo...</span>
              </>
            ) : (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
                </span>
                <span>Necesito atención de urgencia</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
};

export default BarraFiltros;