import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

// IMPORTS DE FIREBASE (Siempre arriba de todo)
import { db, auth } from '../firebase.js'; 
import { collection, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';


import { 
  Search, Filter, MapPin, Phone, Mail, Globe, Star, ShieldCheck, 
  Truck, Package, ChevronLeft, ChevronRight, CheckCircle2, Heart, 
  Plus, Building2, Wrench, Clock, UploadCloud, X
} from 'lucide-react';

import CirculoCarga from '../components/CirculoCarga';
import { anunciar } from '../utils/anunciar';
import { coincideBusqueda } from '../utils/busquedaTolerante';
const CATEGORIAS_PROVEEDORES = [
  "Equipamiento Quirúrgico", 
  "Insumos Descartables", 
  "Farmacéutica", 
  "Diagnóstico por Imágenes", 
  "Software y Gestión",
  "Nutrición Clínica"
];

// Mientras la cartilla de proveedores no esté abierta, se ve el "Próximamente" con la lista de espera
const PROXIMAMENTE = true;

// Rubros de la lista de espera: productos (mayoristas) y servicios para veterinarias
const RUBROS_GRUPOS = [
  ['Productos (mayoristas)', [
    'Laboratorio o farmacéutica',
    'Distribuidora mayorista de insumos',
    'Equipamiento médico',
    'Alimento y nutrición clínica',
    'Software de gestión veterinaria'
  ]],
  ['Servicios para veterinarias', [
    'Banco de sangre',
    'Crematorio y servicios funerarios',
    'Residuos patogénicos',
    'Traslados y ambulancias',
    'Service técnico de equipos'
  ]]
];

// Deja el contacto siempre con el mismo formato, para poder escribirles a todos juntos
const limpiarWhatsapp = (texto) => {
  let n = texto.replace(/\D/g, '');
  if (n.startsWith('54')) n = n.slice(2);
  if (n.startsWith('9')) n = n.slice(1);
  if (n.startsWith('0')) n = n.slice(1);
  // Si quedó con 12 números, es que escribió el 15 después del código de área: lo sacamos
  if (n.length === 12) {
    for (const largo of [2, 3, 4]) {
      if (n.slice(largo, largo + 2) === '15') { n = n.slice(0, largo) + n.slice(largo + 2); break; }
    }
  }
  return n.length === 10 ? `+549${n}` : '';
};
const limpiarMail = (texto) => {
  const m = texto.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m) ? m : '';
};

function SeccionProximamente() {
  const [datos, setDatos] = useState({ nombre: '', rubro: '', rubroOtro: '', via: 'whatsapp', contacto: '' });
  const [estado, setEstado] = useState('listo'); // listo | enviando | enviado | error
  const tituloListo = useRef(null);
  const location = useLocation();

  // Solo si se llega con #lista-espera (botón «Avisame cuando abra» de Quiénes somos) bajamos al formulario.
  // Si no (por ejemplo, desde el login), la página abre arriba de todo.
  // Esperamos un toque para no chocar con el "volver arriba" al cambiar de página.
  useEffect(() => {
    if (location.hash !== '#lista-espera') {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    const espera = setTimeout(() => {
      document.getElementById('lista-espera')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
    return () => clearTimeout(espera);
  }, [location.hash]);

  // Al anotarse: se lo decimos al lector de pantalla y llevamos el foco al título
  useEffect(() => {
    if (estado !== 'enviado') return;
    anunciar('¡Ya estás en la lista! Te escribimos apenas abramos la cartilla de proveedores.');
    tituloListo.current?.focus();
  }, [estado]);
  const [error, setError] = useState('');
  const cambiar = (campo) => (e) => setDatos((d) => ({ ...d, [campo]: e.target.value }));

  const enviar = async (e) => {
    e.preventDefault();
    if (!datos.nombre.trim()) { setError('Contanos tu nombre y el de la empresa o marca.'); return; }
    const contacto = datos.via === 'whatsapp' ? limpiarWhatsapp(datos.contacto) : limpiarMail(datos.contacto);
    if (!contacto) {
      setError(datos.via === 'whatsapp' ? 'Revisá el WhatsApp: tiene que ser el código de área y el número (por ejemplo, 11 2345 6789).' : 'Revisá el mail, parece que le falta algo.');
      return;
    }
    setError('');
    setEstado('enviando');
    try {
      const usuario = auth.currentUser;
      // Se guarda como aviso del panel (aparece en Avisos, con su etiqueta)
      const rubro = datos.rubro === 'Otro' ? `Otro: ${datos.rubroOtro.trim()}` : datos.rubro;
      const detalle = [datos.nombre, rubro, contacto]
        .map((t) => t.trim()).filter(Boolean).join(' · ').slice(0, 300);
      await addDoc(collection(db, 'reportes'), {
        lugar: 'lista-espera-proveedores',
        detalle,
        ruta: '/cartilla-proveedores',
        uid: usuario?.uid || '',
        email: usuario?.email || '',
        navegador: (navigator.userAgent || '').slice(0, 200),
        fecha: serverTimestamp(),
        estado: 'nuevo'
      });
      setEstado('enviado');
    } catch (err) {
      console.error('No se pudo anotar en la lista de espera:', err);
      setEstado('error');
    }
  };

  // Textos de 16px como mínimo en los campos: se leen mejor y el iPhone no hace zoom al tocarlos
  const claseCampo = 'w-full rounded-xl border border-[#1A3D3D]/20 bg-white px-4 py-3.5 text-[16px] text-[#1A3D3D] placeholder:text-[#6B6B6B] focus:outline-none focus:border-[#2D6A6A] focus:ring-2 focus:ring-[#2D6A6A]/15';
  // Botón redondo tocable (rubro y forma de contacto): grande y con buen contraste
  const claseChip = (elegido) => `rounded-full px-4 py-2.5 text-[16px] font-semibold text-left transition-colors border ${elegido ? 'bg-[#2D6A6A] border-[#2D6A6A] text-white' : 'bg-white border-[#1A3D3D]/20 text-[#1A3D3D] hover:border-[#2D6A6A] hover:bg-[#2D6A6A]/5'}`;

  return (
    <section className="max-w-[880px] mx-auto">
      <div className="text-center mb-8">
        <span className="inline-block rounded-full bg-[#2D6A6A]/10 text-[#2D6A6A] text-[15px] md:text-[14px] font-bold uppercase tracking-[0.15em] px-3 py-1 mb-4">Próximamente</span>
        <h1 className="font-['Montserrat'] font-extrabold text-[28px] md:text-[38px] leading-tight text-[#1A3D3D] mb-3">Cartilla de proveedores</h1>
        <p className="text-[17px] md:text-[18px] text-[#4D4D4D] leading-relaxed max-w-[620px] mx-auto">
          Estamos armando un espacio para que las empresas que trabajan con veterinarias lleguen directo a los profesionales y clínicas verificados del Portal.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <div className="rounded-3xl bg-white border border-[#1A3D3D]/10 p-6 md:p-7">
          <h2 className="font-['Montserrat'] font-extrabold text-[20px] text-[#1A3D3D] mb-4">Lo que se viene</h2>
          <ul className="space-y-3 text-[16px] md:text-[17px] text-[#1A3D3D] leading-relaxed">
            <li className="flex gap-2.5"><CheckCircle2 className="w-5 h-5 text-[#2D6A6A] shrink-0 mt-0.5" /> Un perfil de tu empresa con tus productos destacados.</li>
            <li className="flex gap-2.5"><CheckCircle2 className="w-5 h-5 text-[#2D6A6A] shrink-0 mt-0.5" /> Que veterinarios y clínicas te encuentren por rubro y por zona de entrega.</li>
            <li className="flex gap-2.5"><CheckCircle2 className="w-5 h-5 text-[#2D6A6A] shrink-0 mt-0.5" /> Contacto directo con cada profesional, sin intermediarios.</li>
          </ul>
          <h3 className="font-['Montserrat'] font-bold text-[18px] text-[#1A3D3D] mt-6 mb-2">¿Quiénes pueden anotarse?</h3>
          <p className="text-[16px] md:text-[17px] text-[#333333] leading-relaxed">
            Empresas que le venden productos a veterinarias de forma mayorista (laboratorios, distribuidoras de insumos, equipamiento, alimento clínico, software) y servicios que las veterinarias contratan: bancos de sangre, crematorios, residuos patogénicos, traslados y service de equipos. Cada empresa se revisa antes de aparecer.
            Si sos veterinario/a o tenés una clínica, tu lugar es la Cartilla veterinaria.
          </p>
        </div>

        {/* id="lista-espera": ancla para llegar directo al formulario (scroll-mt deja lugar a la navbar) */}
        <div id="lista-espera" className="rounded-3xl bg-white border border-[#1A3D3D]/10 p-6 md:p-7 scroll-mt-28">
          {estado === 'enviado' ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-6" role="status">
              <CheckCircle2 className="w-10 h-10 text-[#2D6A6A] mb-3" />
              <h2 ref={tituloListo} tabIndex={-1} className="font-['Montserrat'] font-extrabold text-[20px] text-[#1A3D3D] mb-2 outline-none">¡Ya estás en la lista!</h2>
              <p className="text-[16px] text-[#4D4D4D] leading-relaxed">Te escribimos apenas abramos la cartilla de proveedores.</p>
            </div>
          ) : (
            <form onSubmit={enviar} noValidate>
              <h2 className="font-['Montserrat'] font-extrabold text-[20px] text-[#1A3D3D] mb-1">Anotate en la lista de espera</h2>
              <p className="text-[16px] text-[#4D4D4D] mb-5">Te avisamos primero cuando abramos.</p>
              <div className="space-y-4">
                <input className={claseCampo} placeholder="Tu nombre y empresa o marca *" value={datos.nombre} onChange={cambiar('nombre')} maxLength={80} aria-label="Tu nombre y empresa o marca" />
                {/* Rubro: botones grandes tocables (en vez del desplegable del celu), agrupados */}
                <fieldset>
                  <legend className="text-[16px] font-semibold text-[#1A3D3D] mb-2">Rubro</legend>
                  <div className="space-y-3">
                    {RUBROS_GRUPOS.map(([grupo, rubros]) => (
                      <div key={grupo}>
                        <p className="text-[15px] md:text-[14px] font-semibold text-[#4D4D4D] mb-1.5">{grupo}</p>
                        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={grupo}>
                          {rubros.map((r) => (
                            <button key={r} type="button" role="radio" aria-checked={datos.rubro === r}
                              onClick={() => setDatos((d) => ({ ...d, rubro: r }))} className={claseChip(datos.rubro === r)}>
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Otro rubro">
                      <button type="button" role="radio" aria-checked={datos.rubro === 'Otro'}
                        onClick={() => setDatos((d) => ({ ...d, rubro: 'Otro' }))} className={claseChip(datos.rubro === 'Otro')}>
                        Otro
                      </button>
                    </div>
                  </div>
                </fieldset>
                {datos.rubro === 'Otro' && (
                  <input className={claseCampo} placeholder="¿Cuál es tu rubro?" value={datos.rubroOtro} onChange={cambiar('rubroOtro')} maxLength={40} aria-label="Otro rubro" autoFocus />
                )}
                {/* Contacto: WhatsApp (preferido) o mail, siempre con el mismo formato */}
                <div>
                  <p className="text-[16px] font-semibold text-[#1A3D3D] mb-2">¿Cómo te contactamos?</p>
                  <div className="flex gap-2 mb-2" role="radiogroup" aria-label="Cómo te contactamos">
                    {[['whatsapp', 'WhatsApp'], ['mail', 'Mail']].map(([v, t]) => (
                      <button key={v} type="button" role="radio" aria-checked={datos.via === v}
                        onClick={() => setDatos((d) => ({ ...d, via: v, contacto: '' }))}
                        className={claseChip(datos.via === v)}>
                        {t}
                      </button>
                    ))}
                  </div>
                  {datos.via === 'whatsapp' ? (
                    <div className="flex">
                      <span className="inline-flex items-center whitespace-nowrap rounded-l-xl border border-r-0 border-[#1A3D3D]/15 bg-[#F4F7F7] px-3 text-[16px] font-semibold text-[#1A3D3D]">+54 9</span>
                      <input className={`${claseCampo} rounded-l-none`} type="tel" inputMode="numeric" placeholder="Código de área + número *" value={datos.contacto} onChange={cambiar('contacto')} maxLength={20} aria-label="WhatsApp" />
                    </div>
                  ) : (
                    <input className={claseCampo} type="email" placeholder="tu@mail.com *" value={datos.contacto} onChange={cambiar('contacto')} maxLength={60} aria-label="Mail" />
                  )}
                  {/* Si igual lo escriben con 0, 15, espacios o guiones, limpiarWhatsapp lo acomoda al guardar */}
                  {datos.via === 'whatsapp' && <p className="text-[15px] md:text-[14px] text-[#4D4D4D] mt-1.5">Código de área + número, sin el 0. Ej: 11 2345 6789</p>}
                </div>
              </div>
              {(error || estado === 'error') && (
                <p className="text-[15px] font-semibold text-[#B3261E] mt-3" role="alert">{error || 'No se pudo enviar. Revisá tu conexión y probá de nuevo.'}</p>
              )}
              <button data-metrica="lista_proveedores" aria-busy={estado === 'enviando'} type="submit" disabled={estado === 'enviando'} className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#1A3D3D] hover:bg-[#2D6A6A] text-white font-semibold text-[16px] py-4 transition-colors disabled:opacity-70">
                {estado === 'enviando' && <CirculoCarga className="w-4 h-4" />} Anotarme
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

export default function CartillaProveedores() {
  const navigate = useNavigate();
  const [view, setView] = useState('grid');
  
  // ESTADOS PARA FIREBASE
  const [proveedores, setProveedores] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // EFECTO PARA TRAER DATOS DE LA BASE
  // Leemos todos los proveedores pero solo usamos el campo productoDestacado de cada uno
  useEffect(() => {
    // En "Próximamente" no se pide la lista a la base
    if (PROXIMAMENTE) { setIsLoading(false); return; }
    const fetchProveedores = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, 'proveedores'));
        const data = querySnapshot.docs
          .map(doc => {
            const d = doc.data();
            // Solo procesamos proveedores que tienen un producto destacado cargado
            if (!d.productoDestacado) return null;
            return {
              id: doc.id,
              // Datos del proveedor (para la firma en la tarjeta)
              proveedorNombre: d.nombre || '',
              proveedorLogo: d.logo || '',
              proveedorSlug: d.slug || doc.id,
              proveedorCategoria: d.categoria || '',
              // Zona de cobertura del proveedor (para el filtro de provincias)
              zonaCobertura: d.zonaCobertura || [],
              // Logística del proveedor (para el filtro "Con envíos al interior")
              envios: d.envios || [],
              // Datos del producto destacado
              ...d.productoDestacado,
            };
          })
          .filter(Boolean) // Eliminamos los que no tienen producto destacado
          .slice(0, 30);   // Máximo 30 productos en la grilla
        setProveedores(data);
      } catch (error) {
        console.error("Error trayendo proveedores:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchProveedores();
  }, []);

    const [filtroCategoria, setFiltroCategoria] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [favoritos, setFavoritos] = useState([]);
  const [visibleProviders, setVisibleProviders] = useState(6);

  // ... acá sigue todo tu código con los useEffect de favoritos y las funciones ...

  useEffect(() => {
    const favsGuardados = localStorage.getItem('el_portal_proveedores_favs');
    if (favsGuardados) {
      setFavoritos(JSON.parse(favsGuardados));
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('el_portal_proveedores_favs', JSON.stringify(favoritos));
  }, [favoritos]);

  const handleCategoryFilter = (cat) => {
    setFiltroCategoria(cat);
    setVisibleProviders(6);
  };

  const toggleFavorito = (e, id) => {
    e.stopPropagation();
    if (favoritos.includes(id)) {
      setFavoritos(favoritos.filter(favId => favId !== id));
    } else {
      setFavoritos([...favoritos, id]);
    }
  };

  const handleProviderClick = (proveedor) => {
    // Usamos el slug del proveedor (no del producto) para navegar al perfil
    navigate(`/proveedor/${proveedor.proveedorSlug || proveedor.id}`);
    window.scrollTo(0, 0);
  };

  const [soloEnvios, setSoloEnvios] = useState(false);
  const [mostrarFiltrosMobile, setMostrarFiltrosMobile] = useState(false);
const [soloFavoritos, setSoloFavoritos] = useState(false);
const [filtroProvincia, setFiltroProvincia] = useState(null);

const PROVINCIAS_ARG = [
  'Buenos Aires', 'CABA', 'Catamarca', 'Chaco', 'Chubut', 'Córdoba',
  'Corrientes', 'Entre Ríos', 'Formosa', 'Jujuy', 'La Pampa', 'La Rioja',
  'Mendoza', 'Misiones', 'Neuquén', 'Río Negro', 'Salta', 'San Juan',
  'San Luis', 'Santa Cruz', 'Santa Fe', 'Santiago del Estero',
  'Tierra del Fuego', 'Tucumán'
];

  // 2. Modificá la constante proveedoresFiltrados (cerca de la línea 80) para que quede así:
  const proveedoresFiltrados = proveedores.filter(prov => {
    const matchCategoria = !filtroCategoria || prov.categoria === filtroCategoria;
    // Buscamos por título del producto o nombre del proveedor
    const matchBusqueda = !searchTerm ||
      coincideBusqueda(searchTerm, `${prov.titulo || ''} ${prov.proveedorNombre || ''}`);
    // "envios" es una lista de textos: el filtro pasa si el proveedor tildó "Envíos a todo el país"
    const matchEnvio = !soloEnvios || (Array.isArray(prov.envios) && prov.envios.includes('Envíos a todo el país'));
    // Filtra solo los productos que el usuario guardó como favoritos
    const matchFavorito = !soloFavoritos || favoritos.includes(`prov-${prov.id}`);
    // Filtra por provincia: busca dentro del array zonaCobertura del proveedor
    const matchProvincia = !filtroProvincia || (Array.isArray(prov.zonaCobertura) && prov.zonaCobertura.includes(filtroProvincia));
    return matchCategoria && matchBusqueda && matchEnvio && matchFavorito && matchProvincia;
  });

  const proveedoresMostrados = proveedoresFiltrados.slice(0, visibleProviders);

  // =========================================================================
  // RENDERIZADOS PARCIALES
  // =========================================================================

  const renderFiltros = () => (
    <div className="bg-white rounded-[32px] p-6 lg:p-8 border border-gray-100 shadow-sm sticky top-[100px] animate-in slide-in-from-left-4 duration-500">
      <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[15px] md:text-[11px] uppercase tracking-[0.08em] md:tracking-[0.2em] mb-5 flex items-center gap-2 border-b border-gray-50 pb-2">
        <Filter className="w-3.5 h-3.5 text-[#2D6A6A]" /> Rubros
      </h3>
      <ul className="space-y-3.5 mb-8">
        <li onClick={() => handleCategoryFilter(null)} className={`text-[15px] md:text-[13px] font-black font-['Montserrat'] tracking-tight cursor-pointer transition-colors ${!filtroCategoria ? 'text-[#2D6A6A]' : 'text-gray-300 hover:text-[#1A3D3D]'}`}>
          Todos los rubros
        </li>
        {CATEGORIAS_PROVEEDORES.map(cat => (
          <li key={cat} onClick={() => handleCategoryFilter(cat)} className={`text-[15px] md:text-[13px] font-semibold cursor-pointer transition-colors ${filtroCategoria === cat ? 'text-[#2D6A6A]' : 'text-gray-400 hover:text-[#1A3D3D]'}`}>
            {cat}
          </li>
        ))}
      </ul>

{/* FILTRO DE PROVINCIA */}
      <div className="mb-6 pt-6 border-t border-gray-50">
        <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[15px] md:text-[11px] uppercase tracking-[0.08em] md:tracking-[0.2em] mb-4 flex items-center gap-2">
          <MapPin className="w-3.5 h-3.5 text-[#2D6A6A]" /> Provincia
        </h3>
        <div className="relative">
          <select
            value={filtroProvincia || ''}
            onChange={(e) => {
              setFiltroProvincia(e.target.value || null);
              setVisibleProviders(6);
            }}
            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-[15px] md:text-[13px] font-medium text-[#1A3D3D] focus:outline-none focus:border-[#2D6A6A] appearance-none cursor-pointer transition-all"
          >
            <option value="">Todas las provincias</option>
            {PROVINCIAS_ARG.map(prov => (
              <option key={prov} value={prov}>{prov}</option>
            ))}
          </select>
          <ChevronRight className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 rotate-90 pointer-events-none" />
        </div>
        {filtroProvincia && (
          <button
            onClick={() => { setFiltroProvincia(null); setVisibleProviders(6); }}
            className="mt-2 text-[15px] md:text-[11px] font-bold text-[#2D6A6A] hover:underline"
          >
            Limpiar filtro
          </button>
        )}
      </div>

      {/* ENVÍOS AL INTERIOR */}
      <div className="mb-8 pt-6 border-t border-gray-50">
        <label className="flex items-center gap-3 cursor-pointer group">
          <div className={`w-5 h-5 rounded border flex items-center justify-center transition-all ${soloEnvios ? 'bg-[#2D6A6A] border-[#2D6A6A]' : 'border-gray-300 group-hover:border-[#2D6A6A]'}`}>
            {soloEnvios && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
          </div>
          <span className={`text-[15px] md:text-[13px] font-bold transition-colors ${soloEnvios ? 'text-[#1A3D3D]' : 'text-[#666666] group-hover:text-[#1A3D3D]'}`}>
            Con envíos al interior
          </span>
        </label>
      </div>
     
    </div>
  );

  const renderGrid = () => (
    <div className="flex flex-col gap-6 md:gap-8 animate-in fade-in duration-500 w-full">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-2">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 w-full">
          <div>
            <h1 className="text-2xl md:text-3xl font-black font-['Montserrat'] text-[#1A3D3D] tracking-tight uppercase leading-none">
              Cartilla de Proveedores
            </h1>
            <p className="text-[#666666] font-medium text-[15px] md:text-sm mt-2">Productos destacados por cada proveedor. Hacé clic para ver el perfil completo.</p>
          </div>
          <button
            onClick={() => setSoloFavoritos(prev => !prev)}
            className={`flex items-center justify-center gap-2 px-6 py-2.5 md:py-3 rounded-[16px] text-[15px] md:text-[11px] font-bold uppercase tracking-[0.08em] md:tracking-widest transition-all shrink-0 ${soloFavoritos ? 'bg-red-50 border border-red-200 text-red-500 hover:bg-red-100' : 'bg-white border border-gray-100 shadow-sm text-[#666666] hover:text-red-500 hover:bg-red-50'}`}
          >
            <Heart className={`w-4 h-4 ${soloFavoritos ? 'fill-red-500 text-red-500' : ''}`} />
            {soloFavoritos ? 'Productos guardados' : 'Mis Guardados'}
          </button>
        </div>

      </header>

      <div className="w-full flex flex-col lg:grid lg:grid-cols-12 gap-5 lg:gap-8">
        <aside className="hidden lg:flex lg:col-span-3 flex-col gap-6">
          {renderFiltros()}
        </aside>

        <section className="lg:col-span-9 flex flex-col gap-5 md:gap-6 w-full">
          
          <div className="flex gap-2 w-full max-w-xl">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300 w-4 h-4" />
              <input
                type="search"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Buscá por nombre, rubro o producto..."
                className="bg-white border border-gray-100 rounded-full pl-11 pr-6 py-3.5 text-[15px] md:text-sm font-medium focus:outline-none focus:border-[#2D6A6A] w-full shadow-sm placeholder:text-gray-400 transition-all"
              />
            </div>
            <button
              onClick={() => setMostrarFiltrosMobile(!mostrarFiltrosMobile)}
              className={`md:hidden flex items-center gap-2 px-4 py-3.5 rounded-full text-[15px] md:text-[13px] font-medium transition-all shrink-0 ${
                mostrarFiltrosMobile ? 'bg-[#1A3D3D] text-white shadow-md' : 'bg-white border border-gray-100 text-[#666666] shadow-sm'
              }`}
            >
              <Filter className="w-4 h-4" />
            </button>
          </div>

          {/* PANEL FILTROS MOBILE */}
          {mostrarFiltrosMobile && (
            <div className="md:hidden bg-white rounded-[24px] border border-gray-100 shadow-lg p-5 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex items-center justify-between mb-4">
                <p className="text-[15px] md:text-[11px] font-black text-[#1A3D3D] uppercase tracking-[0.08em] md:tracking-widest">Filtros</p>
                <button onClick={() => setMostrarFiltrosMobile(false)} className="text-gray-400 hover:text-[#666666]"><X className="w-4 h-4" /></button>
              </div>
              <div className="flex flex-col gap-3">
                <select
                  value={filtroProvincia || ''}
                  onChange={e => { setFiltroProvincia(e.target.value || null); setVisibleProviders(6); }}
                  className="border border-gray-200 rounded-xl px-4 py-2.5 text-[15px] md:text-sm text-[#1A3D3D] font-medium focus:outline-none focus:border-[#2D6A6A] bg-white"
                >
                  <option value="">Todas las provincias</option>
                  {PROVINCIAS_ARG.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
                <select
                  value={filtroCategoria || ''}
                  onChange={e => { setFiltroCategoria(e.target.value || null); setVisibleProviders(6); }}
                  className="border border-gray-200 rounded-xl px-4 py-2.5 text-[15px] md:text-sm text-[#1A3D3D] font-medium focus:outline-none focus:border-[#2D6A6A] bg-white"
                >
                  <option value="">Todos los rubros</option>
                  {CATEGORIAS_PROVEEDORES.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
                <label className="flex items-center gap-2 text-[15px] md:text-sm font-medium text-[#1A3D3D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={soloEnvios}
                    onChange={e => setSoloEnvios(e.target.checked)}
                    className="accent-[#2D6A6A] w-4 h-4"
                  />
                  Solo con envíos
                </label>
              </div>
              <button
                onClick={() => setMostrarFiltrosMobile(false)}
                className="w-full mt-4 bg-[#1A3D3D] text-white py-3 rounded-[16px] text-[15px] md:text-[13px] font-medium"
              >
                Ver resultados
              </button>
            </div>
          )}


{isLoading ? (
  <div className="bg-white rounded-[32px] border border-gray-100 p-12 text-center flex flex-col items-center justify-center w-full h-64">
    <CirculoCarga className="w-8 h-8 mb-4" marca />
    <p className="text-[#666666] font-medium text-[15px] md:text-sm">Cargando proveedores...</p>
  </div>
) : proveedoresMostrados.length > 0 ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
                {proveedoresMostrados.map(prov => (
                  <article
                    key={prov.id}
                    className="bg-white rounded-[20px] border border-gray-100 shadow-sm hover:shadow-[0_15px_30px_rgba(45,106,106,0.08)] hover:border-[#2D6A6A]/30 transition-all group relative flex flex-col h-full cursor-pointer overflow-hidden"
                    onClick={() => handleProviderClick(prov)}
                  >
                    {/* IMAGEN DEL PRODUCTO */}
                    <div className="relative w-full h-36 bg-gray-50 overflow-hidden shrink-0">
                      {prov.imagenes && prov.imagenes[0] ? (
                        <img
                          src={prov.imagenes[0]}
                          alt={prov.titulo}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Package className="w-10 h-10 text-gray-200" />
                        </div>
                      )}

                      {/* ETIQUETA ESPECIAL (Nuevo / Promo) */}
                      {prov.etiqueta && (
                        <span className={`absolute top-3 left-3 text-white text-[15px] md:text-[11px] font-bold uppercase tracking-[0.08em] md:tracking-widest px-2.5 py-1 rounded-full shadow-md ${prov.etiqueta === 'Nuevo' ? 'bg-[#E4405F]' : 'bg-yellow-500'}`}>
                          {prov.etiqueta}
                        </span>
                      )}

                      {/* BOTÓN FAVORITO */}
                      <button
                        onClick={(e) => toggleFavorito(e, `prov-${prov.id}`)}
                        className="absolute top-3 right-3 p-2 bg-white/90 backdrop-blur-sm rounded-full hover:bg-white transition-all z-10 shadow-md border border-gray-100"
                      >
                        <Heart className={`w-4 h-4 transition-colors ${favoritos.includes(`prov-${prov.id}`) ? 'fill-red-500 text-red-500' : 'text-gray-400 hover:text-red-500'}`} />
                      </button>
                    </div>

                    {/* CONTENIDO */}
                    <div className="p-3.5 flex flex-col flex-grow">
                      {/* CATEGORÍA DEL PRODUCTO */}
                      <span className="text-[15px] md:text-[11px] font-bold text-[#2D6A6A] uppercase tracking-[0.08em] md:tracking-[0.2em] mb-0.5">
                        {prov.categoria || 'General'}
                      </span>

                      {/* TÍTULO DEL PRODUCTO */}
                      <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[15px] md:text-[14px] leading-tight mb-1.5 group-hover:text-[#2D6A6A] transition-colors line-clamp-2">
                        {prov.titulo}
                      </h3>

                      {/* DESCRIPCIÓN CORTA */}
                      <p className="text-[#666666] text-[15px] md:text-[13px] font-medium line-clamp-2 mb-2 flex-grow leading-relaxed">
                        {prov.descripcionLarga}
                      </p>

                      {/* PRECIO */}
                      {prov.precio && (
                        <p className="text-[#2D6A6A] font-black text-[15px] md:text-[13px] mb-2">
                          $ {prov.precio.replace(/^\$\s*/, '')}
                        </p>
                      )}

                      {/* FIRMA DEL PROVEEDOR */}
                      <div className="pt-2.5 border-t border-gray-50 flex items-center justify-between mt-auto">
                        <div className="flex items-center gap-1.5">
                          <div className="w-5 h-5 rounded-md border border-gray-100 overflow-hidden bg-white flex items-center justify-center p-0.5 shrink-0 shadow-sm">
                            {prov.proveedorLogo ? (
                              <img src={prov.proveedorLogo} alt={prov.proveedorNombre} className="w-full h-full object-contain" />
                            ) : (
                              <Building2 className="w-3 h-3 text-gray-300" />
                            )}
                          </div>
                          <span className="text-[15px] md:text-[12px] font-bold text-[#666666] truncate max-w-[80px]">
                            {prov.proveedorNombre}
                          </span>
                        </div>
                        <span className="text-[#2D6A6A] text-[15px] md:text-[13px] font-bold flex items-center gap-0.5 group-hover:gap-1.5 transition-all">
                          Ver más <ChevronRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              {proveedoresFiltrados.length > visibleProviders && (
                <div className="mt-4 flex justify-center">
                  <button onClick={() => setVisibleProviders(prev => prev + 6)} className="px-6 py-3 bg-white border border-gray-200 text-[#1A3D3D] text-[15px] md:text-[11px] font-bold uppercase tracking-[0.08em] md:tracking-widest rounded-full hover:bg-gray-50 transition-all shadow-sm flex items-center gap-2">
                    Cargar más <Plus className="w-3 h-3" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="bg-white rounded-[32px] border border-gray-100 p-12 text-center flex flex-col items-center justify-center w-full h-full">
              <Package className="w-10 h-10 text-gray-200 mb-4" />
              <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-lg mb-2">
                {soloFavoritos ? 'No tenés productos guardados' : 'Aún no hay proveedores'}
              </h3>
              <p className="text-[#333333] text-[15px] font-medium">
                {soloFavoritos ? 'Explorá la cartilla y guardá los que te interesen con el corazón.' : 'Proximamente!'}
              </p>
              {soloFavoritos && (
                <button onClick={() => setSoloFavoritos(false)} className="mt-6 px-6 py-3 bg-[#1A3D3D] text-white text-[15px] md:text-[11px] font-bold uppercase tracking-[0.08em] md:tracking-widest rounded-full hover:bg-[#2D6A6A] transition-all shadow-sm">
                  Ver todos los productos
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );

  

  return (
    <div className="bg-[#F4F7F7] min-h-screen font-['Inter'] antialiased relative">
      <main id="main-content" className="relative z-10 w-full max-w-[1440px] mx-auto px-6 md:px-12 lg:px-24 pt-5 pb-10 md:pt-9 md:pb-16 flex-grow">
    {PROXIMAMENTE ? <SeccionProximamente /> : renderGrid()}
  </main>
    </div>
  );
}