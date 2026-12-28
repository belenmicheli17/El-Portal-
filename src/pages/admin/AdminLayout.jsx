import React, { useState, useEffect, useRef } from 'react';
import { useDeslizarMenu } from '../../utils/deslizarMenu';
import { Outlet, NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getAuth, signOut } from 'firebase/auth';
import BotonAvisosPush from '../../components/admin/BotonAvisosPush';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase';
import { contarParaHacer, EVENTO_PARA_HACER } from '../../utils/paraHacer';
import {
  LayoutDashboard, Users, CheckSquare, Briefcase,
  Settings, LogOut, Menu, X, BookOpen, MessageCircle,
  Home, MapPin, Store, FileText, Globe, ChevronDown, BellRing, Activity, Share2, Eye, Sparkles } from 'lucide-react';

export default function AdminLayout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  // En el celu: deslizar desde el borde abre el menú, y deslizar de costado lo cierra
  useDeslizarMenu(isMobileMenuOpen, () => setIsMobileMenuOpen(true), () => setIsMobileMenuOpen(false));
  const [portalAbierto, setPortalAbierto] = useState(false); // desplegable "Ir al portal"
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  // Barra de arriba que se esconde al bajar y vuelve al subir.
  // Va "flotando" encima del contenido (no lo empuja): así al esconderse no hay saltos.
  const barraRef = useRef(null);
  const contenidoRef = useRef(null);
  const [altoBarra, setAltoBarra] = useState(0);
  const [barraOculta, setBarraOculta] = useState(''); // dirección de la sección donde se escondió ('' = visible)

  // Medimos cuánto ocupa la barra (cambia si las opciones bajan a otra fila o se achica la ventana)
  useEffect(() => {
    const barra = barraRef.current;
    if (!barra) return undefined;
    const medir = () => setAltoBarra(barra.offsetHeight);
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(barra);
    return () => observador.disconnect();
  }, []);

  // Mira hacia dónde se mueve el contenido: bajando se esconde, subiendo (o arriba de todo) vuelve
  useEffect(() => {
    const contenido = contenidoRef.current;
    if (!contenido) return undefined;
    let anterior = contenido.scrollTop;
    const alMover = () => {
      const actual = contenido.scrollTop;
      const diferencia = actual - anterior;
      if (actual <= altoBarra) setBarraOculta('');
      else if (diferencia > 6) setBarraOculta(window.location.pathname);
      else if (diferencia < -6) setBarraOculta('');
      // Movimientos muy chicos no cuentan (evita que tiemble)
      if (Math.abs(diferencia) > 6 || actual <= altoBarra) anterior = actual;
    };
    contenido.addEventListener('scroll', alMover, { passive: true });
    return () => contenido.removeEventListener('scroll', alMover);
  }, [altoBarra]);
  // Cuántos avisos de "no funciona" hay sin resolver (se actualiza solo, sin recargar)
  const [avisosNuevos, setAvisosNuevos] = useState(0);

  useEffect(() => {
    const consulta = query(collection(db, 'reportes'), where('estado', '==', 'nuevo'));
    const dejarDeEscuchar = onSnapshot(
      consulta,
      // La lista de espera de proveedores no es un problema: se ve en Gestión de usuarios
      (snap) => setAvisosNuevos(snap.docs.filter((d) => d.data().lugar !== 'lista-espera-proveedores').length),
      // Si las reglas nuevas todavía no están pegadas, no se puede leer: el contador queda en 0 sin romper el panel
      (e) => console.error('No se pudieron contar los avisos:', e)
    );
    return () => dejarDeEscuchar();
  }, []);

  // Lo que está esperando que hagas algo (numeritos del menú y caja «Para hacer» del Dashboard).
  // Se lee una vez al entrar y se vuelve a leer al cambiar de sección (como mucho cada 30 segundos).
  const location = useLocation();
  // En Redes la barra de opciones de PC se esconde: el menú se abre con las 3 rayitas, como en el celu
  const menuSoloConBoton = location.pathname.startsWith('/admin/redes');

  // Escape cierra el menú lateral
  useEffect(() => {
    if (!isMobileMenuOpen) return undefined;
    const alTocarTecla = (e) => { if (e.key === 'Escape') setIsMobileMenuOpen(false); };
    document.addEventListener('keydown', alTocarTecla);
    return () => document.removeEventListener('keydown', alTocarTecla);
  }, [isMobileMenuOpen]);
  const [paraHacer, setParaHacer] = useState(null);
  const ultimaLectura = useRef(0); // cuándo terminó bien el último conteo
  const contando = useRef(false); // para no largar dos conteos a la vez
  const montado = useRef(true); // se apaga solo cuando se cierra el panel (cambiar de sección no lo apaga)
  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; };
  }, []);

  // ahora = true salta el límite de 30 segundos (después de marcar algo como hecho)
  const contar = (ahora = false) => {
    if (contando.current) return;
    if (!ahora && Date.now() - ultimaLectura.current < 30000) return;
    contando.current = true;
    contarParaHacer()
      .then((datos) => {
        ultimaLectura.current = Date.now(); // recién cuando terminó bien
        if (montado.current) setParaHacer(datos);
      })
      .catch((e) => console.error('No se pudo contar lo pendiente:', e))
      .finally(() => { contando.current = false; });
  };

  // Al entrar y al cambiar de sección
  useEffect(() => {
    contar();
  }, [location.pathname]);

  // Se guarda EN QUÉ sección se escondió: al cambiar de sección la barra vuelve a verse sola
  const barraEscondida = barraOculta === location.pathname;

  // Cuando una sección avisa que marcaste algo como hecho (utils/paraHacer.js → refrescarParaHacer)
  useEffect(() => {
    const alAvisar = () => {
      // Si justo hay un conteo en curso, volvemos a contar apenas termine
      if (contando.current) { setTimeout(() => contar(true), 1500); return; }
      contar(true);
    };
    window.addEventListener(EVENTO_PARA_HACER, alAvisar);
    return () => window.removeEventListener(EVENTO_PARA_HACER, alAvisar);
  }, []);

  // Inyección de la fuente de Google (si no está global)
  useEffect(() => {
    const link = document.createElement('link');
    link.href = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@700;800;900&family=Inter:wght@400;500;600;700&display=swap';
    link.rel = 'stylesheet';
    document.head.appendChild(link);
    return () => document.head.removeChild(link);
  }, []);

  // Lista de rutas del panel
  const menuItems = [
    { path: '/admin', icon: <LayoutDashboard className="w-5 h-5" />, label: 'Dashboard', exact: true },
       { path: '/admin/validaciones', icon: <CheckSquare className="w-5 h-5" />, label: 'Validaciones', contador: paraHacer?.validaciones || 0 },
    { path: '/admin/usuarios', icon: <Users className="w-5 h-5" />, label: 'Gestión Usuarios' },
    { path: '/admin/avisos', icon: <BellRing className="w-5 h-5" />, label: 'Avisos de problemas', contador: avisosNuevos },
    { path: '/admin/actividad', icon: <Activity className="w-5 h-5" />, label: 'Actividad de la Cartilla' },
    { path: '/admin/uso', icon: <Eye className="w-5 h-5" />, label: 'Uso del sitio' },
    // Redes: historias de hoy sin compartir · Bolsa: publicaciones sin compartir en redes
    { path: '/admin/redes', icon: <Share2 className="w-5 h-5" />, label: 'Redes', contador: paraHacer?.redesHoy || 0 },
    { path: '/admin/recetario', icon: <FileText className="w-5 h-5" />, label: 'Recetario' },
    { path: '/admin/contactos', icon: <MessageCircle className="w-5 h-5" />, label: 'Contactos del día', contador: paraHacer?.contactosHoy || 0 },
    { path: '/admin/google', icon: <MapPin className="w-5 h-5" />, label: 'Sitio en Google', contador: paraHacer?.googlePendientes || 0 },
    { path: '/admin/bolsa', icon: <Briefcase className="w-5 h-5" />, label: 'Gestión Bolsa', contador: paraHacer?.sinCompartir || 0 },
    // Capacitaciones oculto del menú por ahora (la página sigue en /admin/capacitaciones).
    // Para volver a mostrarlo, sacale las dos barras a la línea de abajo.
    // { path: '/admin/capacitaciones', icon: <BookOpen className="w-5 h-5" />, label: 'Capacitaciones' },
      { path: '/admin/configuracion', icon: <Settings className="w-5 h-5" />, label: 'Configuración' },
  ];

  // El menú se muestra por grupos; el numerito del grupo suma los de sus opciones
  const porRuta = Object.fromEntries(menuItems.map((i) => [i.path.replace('/admin', '').slice(1) || 'inicio', i]));
  porRuta.novedades = { path: '/admin/novedades', icon: <Sparkles className="w-5 h-5" />, label: 'Novedades' };
  const grupos = [
    { nombre: 'Inicio', items: [porRuta.inicio] },
    { nombre: 'Personas', items: [porRuta.validaciones, porRuta.usuarios, porRuta.bolsa, porRuta.avisos] },
    { nombre: 'Difusión', items: [porRuta.redes, porRuta.novedades, porRuta.contactos, porRuta.google] },
    { nombre: 'Números', items: [porRuta.actividad, porRuta.uso] },
    { nombre: 'Ajustes', items: [porRuta.configuracion, porRuta.recetario] },
  ].map((g) => ({ ...g, contador: g.items.reduce((n, i) => n + (i.contador || 0), 0) }));
  const grupoActual = grupos.find((g) => g.items.some((i) => (i.exact ? location.pathname === i.path : location.pathname.startsWith(i.path)))) || grupos[0];
  // En PC: el grupo que se tocó (vale hasta que se cambia de sección)
  const [elegido, setElegido] = useState({ ruta: '', nombre: '' });
  const grupoAbierto = (elegido.ruta === location.pathname && grupos.find((g) => g.nombre === elegido.nombre)) || grupoActual;
  const numerito = (n) => n > 0 && (
    <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-red-500 text-white text-[11px] font-black flex items-center justify-center">
      {n > 99 ? '99+' : n}
    </span>
  );

  // Accesos rápidos para moverte por el portal (las pantallas que ve cualquier usuario)
  const linksPortal = [
    // La admin tiene su propio ecosistema (ver el sitio como cada rol)
    { path: '/ecosistema-admin', icon: <Home className="w-5 h-5" />, label: 'Ecosistema' },
    { path: '/bolsa-de-trabajo', icon: <Briefcase className="w-5 h-5" />, label: 'Bolsa de trabajo' },
    { path: '/Cartilla', icon: <MapPin className="w-5 h-5" />, label: 'Cartilla' },
    { path: '/capacitaciones', icon: <BookOpen className="w-5 h-5" />, label: 'Capacitaciones' },
    { path: '/cartilla-proveedores', icon: <Store className="w-5 h-5" />, label: 'Cartilla de proveedores' },
    { path: '/papers', icon: <FileText className="w-5 h-5" />, label: 'Papers' },
  ];

  const handleLogout = async () => {
    const auth = getAuth();
    await signOut(auth);
    navigate('/');
  };

  return (
    <div className="flex h-screen bg-[#F4F7F7] font-['Inter'] overflow-hidden">
      
      {/* ==========================================
          1. SIDEBAR (Navegación Lateral)
          ========================================== */}
      
      {/* Overlay oscuro para móviles */}
      {isMobileMenuOpen && (
        <div 
          className={`fixed inset-0 bg-[#1A3D3D]/50 backdrop-blur-sm z-40 ${menuSoloConBoton ? '' : 'lg:hidden'}`}
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Menú Lateral (celu; en PC las opciones van en la barra de arriba, salvo en Redes que se abre con el botón) */}
      <aside className={`fixed inset-y-0 right-0 z-50 w-full bg-[#1A3D3D] text-white flex flex-col transition-transform duration-300 ease-in-out shadow-2xl ${menuSoloConBoton ? 'lg:w-[380px]' : 'lg:hidden'} ${
        isMobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
      }`}>
        
        {/* Logo / Título del Panel */}
        <div className="h-20 flex items-center justify-between px-6 border-b border-white/10 shrink-0">
          {/* El nombre lleva al inicio del sitio */}
          <Link to="/" aria-label="Ir al inicio" className="hover:opacity-80 transition-opacity">
            <h1 className="font-['Montserrat'] font-black text-[20px] tracking-tight leading-none text-white">Portal Veterinario<span className="text-white/40">.</span></h1>
          </Link>
          <button onClick={() => setIsMobileMenuOpen(false)} aria-label="Cerrar menú" className={`${menuSoloConBoton ? '' : 'lg:hidden'} text-white/50 hover:text-white`}>
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Links de Navegación */}
        <nav className="flex-1 overflow-y-auto py-6 px-4 space-y-2 hide-scrollbar">
          {grupos.map((grupo) => (
            <div key={grupo.nombre} className="space-y-1">
              {grupo.items.length > 1 && (
                <p className="px-4 pt-3 text-[13px] font-black uppercase tracking-widest text-[#4DB6AC]">{grupo.nombre}</p>
              )}
              {grupo.items.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.exact}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={({ isActive }) => `flex items-center gap-3 px-4 py-3 rounded-2xl font-bold text-[15px] transition-all duration-200 ${
                    isActive ? 'bg-[#2D6A6A] text-white shadow-lg' : 'text-white/60 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {item.icon}
                  {item.label}
                  <span className="ml-auto">{numerito(item.contador)}</span>
                </NavLink>
              ))}
            </div>
          ))}

          {/* Accesos rápidos al portal (desplegable) */}
                    <div className="pt-4 mt-4 border-t border-white/10">
            <Link
              to="/Cartilla"
              onClick={() => setIsMobileMenuOpen(false)}
              className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl font-bold text-[13px] text-white/60 hover:bg-white/5 hover:text-white transition-all duration-200"
            >
              <MapPin className="w-5 h-5" />
              Cartilla
            </Link>
            <Link
              to="/bolsa-de-trabajo"
              onClick={() => setIsMobileMenuOpen(false)}
              className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl font-bold text-[13px] text-white/60 hover:bg-white/5 hover:text-white transition-all duration-200"
            >
              <Briefcase className="w-5 h-5" />
              Bolsa de trabajo
            </Link>
          </div>
        </nav>

        {/* Footer del Sidebar (Botón Salir) */}
        <div className="p-4 border-t border-white/10 shrink-0">
          <button 
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl font-bold text-[13px] text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors"
          >
            <LogOut className="w-5 h-5" />
            Cerrar Sesión Segura
          </button>
        </div>
      </aside>

      {/* ==========================================
          2. ÁREA DE CONTENIDO PRINCIPAL
          ========================================== */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">

        {/* Barra de arriba (encabezado + opciones en PC): flota sobre el contenido y se esconde al bajar.
            motion-reduce: si la persona pidió menos animaciones, aparece y desaparece sin deslizarse */}
        <div
          ref={barraRef}
          className="absolute top-0 inset-x-0 z-20 transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{ transform: barraEscondida && !portalAbierto && !isMobileMenuOpen ? 'translateY(-100%)' : 'translateY(0)' }}
        >
        {/* Header Superior */}
        <header className="h-20 bg-white border-b border-gray-200 px-6 flex items-center justify-between shrink-0 shadow-sm z-10">
          <div className="flex items-center gap-4">
            {/* En PC el nombre va acá (antes estaba en el menú lateral) */}
            <Link to="/" aria-label="Ir al inicio" className="hidden lg:block hover:opacity-80 transition-opacity">
              <span className="font-['Montserrat'] font-black text-[20px] tracking-tight leading-none text-[#1A3D3D]">Portal Veterinario<span className="text-[#2D6A6A]">.</span></span>
            </Link>
            <span className="hidden lg:block w-px h-7 bg-gray-200" aria-hidden="true" />
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[18px] md:text-[22px] hidden sm:block">
              Centro de Control
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <BotonAvisosPush />
            <div className="text-right hidden sm:block">
              <p className="text-[13px] font-bold text-[#1A3D3D]">Hola, Belén</p>
              <p className="text-[11px] font-semibold text-[#2D6A6A] uppercase tracking-widest">Super Admin</p>
            </div>
            <div className="w-10 h-10 bg-[#1A3D3D] rounded-full flex items-center justify-center border-2 border-[#4DB6AC]/30 shadow-sm">
              <span className="font-['Montserrat'] font-black text-white text-[18px]">{currentUser?.nombre?.charAt(0) || 'B'}</span>
            </div>
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label={avisosNuevos > 0 ? `Abrir menú (${avisosNuevos} avisos nuevos)` : 'Abrir menú'}
              className={`${menuSoloConBoton ? '' : 'lg:hidden'} relative text-[#1A3D3D] hover:bg-gray-100 p-2 rounded-xl transition-colors`}
            >
              <Menu className="w-6 h-6" />
              {/* En el celu el menú está escondido: el puntito rojo avisa que hay avisos nuevos adentro */}
              {avisosNuevos > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-white" />
              )}
            </button>
          </div>
        </header>

        {/* Barra de opciones (solo PC): las mismas del menú lateral, en dos filas debajo del encabezado */}
        <nav aria-label="Opciones del panel" className={`hidden ${menuSoloConBoton ? '' : 'lg:flex'} flex-wrap items-center gap-x-2 gap-y-1.5 bg-[#1A3D3D] px-6 py-2.5 shrink-0`}>
          {grupos.map((grupo) => {
            const clase = `flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-[13px] whitespace-nowrap shrink-0 transition-all duration-200 ${
              grupoAbierto.nombre === grupo.nombre ? 'bg-[#2D6A6A] text-white shadow-lg' : 'text-white/60 hover:bg-white/5 hover:text-white'
            }`;
            return grupo.items.length === 1 ? (
              <NavLink key={grupo.nombre} to={grupo.items[0].path} end onClick={() => setElegido({ ruta: '', nombre: '' })} className={clase}>
                {grupo.nombre}
              </NavLink>
            ) : (
              <button key={grupo.nombre} type="button" aria-expanded={grupoAbierto.nombre === grupo.nombre}
                onClick={() => setElegido({ ruta: location.pathname, nombre: grupo.nombre })} className={clase}>
                {grupo.nombre}
                {numerito(grupo.contador)}
              </button>
            );
          })}
          <span className="w-px h-6 bg-white/15 mx-2 shrink-0" aria-hidden="true" />
          <Link to="/Cartilla" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-[13px] whitespace-nowrap shrink-0 text-white/60 hover:bg-white/5 hover:text-white transition-all duration-200">
            <MapPin className="w-5 h-5" /> Cartilla
          </Link>
          <Link to="/bolsa-de-trabajo" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-[13px] whitespace-nowrap shrink-0 text-white/60 hover:bg-white/5 hover:text-white transition-all duration-200">
            <Briefcase className="w-5 h-5" /> Bolsa de trabajo
          </Link>
          <button
            onClick={handleLogout}
            className="ml-auto flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-[13px] whitespace-nowrap shrink-0 text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors"
          >
            <LogOut className="w-5 h-5" /> Cerrar sesión
          </button>
          {grupoAbierto.items.length > 1 && (
            <div className="w-full flex flex-wrap gap-2 pt-2 mt-1 border-t border-white/10">
              {grupoAbierto.items.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) => `flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-[13px] whitespace-nowrap transition-all duration-200 ${
                    isActive ? 'bg-white text-[#1A3D3D]' : 'text-white/70 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {item.icon}
                  {item.label}
                  {numerito(item.contador)}
                </NavLink>
              ))}
            </div>
          )}
        </nav>
        </div>

        {/* Contenedor Dinámico (Acá se renderizan las páginas) */}
        <main ref={contenidoRef} className="flex-1 overflow-y-auto p-4 md:p-8 relative">
          {/* Lugar que ocupa la barra flotante de arriba, para que no tape el principio de la página */}
          <div aria-hidden="true" style={{ height: altoBarra }} />
          {/* El componente Outlet inyecta el contenido de la ruta hija actual */}
          <Outlet context={{ paraHacer, avisosNuevos }} />
        </main>
        
      </div>
    </div>
  );
}