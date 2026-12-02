import React, { useEffect, useRef, useState, Suspense, lazy } from 'react';
import { Routes, Route, Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { doc, setDoc } from "firebase/firestore";
import { db } from './firebase';

// Componentes Globales
import Navbar from './components/Navbar'; 
import Footer from './components/Footer'; 
import FooterSimple from './components/FooterSimple';
import AccessibilityWidget from './components/AccessibilityWidget';

// Páginas: la Sala de espera (portada) se carga directo; el resto se descarga recién cuando alguien entra
const Inicio = lazy(() => import('./pages/inicio'));
const LandingPage = lazy(() => import('./pages/landing-page'));
const Cartilla = lazy(() => import('./pages/Cartilla'));
const Perfil = lazy(() => import('./pages/perfiles/perfil-profesional'));
const PerfilProveedor = lazy(() => import('./pages/perfiles/perfil-proveedores'));
const PerfilClinica = lazy(() => import('./pages/perfiles/perfil-clinica'));
const PerfilAlumnx = lazy(() => import('./pages/perfiles/perfil-alumnx'));
const Editor = lazy(() => import('./pages/editores/editor-profesional'));
const EditorClinica = lazy(() => import('./pages/editores/editor-clinica'));
const EditorProveedor = lazy(() => import('./pages/editores/editor-proveedores'));
const OnboardingAlumnx = lazy(() => import('./pages/OnboardingAlumnx'));
const Papers = lazy(() => import('./pages/Papers'));
const BolsaDeTrabajo = lazy(() => import('./pages/bolsa-de-trabajo'));
const LegalPage = lazy(() => import('./pages/legales/privacidad'));
const Login = lazy(() => import('./pages/Login'));
const Nosotros = lazy(() => import('./pages/Nosotros'));
const CompletarCuenta = lazy(() => import('./pages/CompletarCuenta'));
const Capacitaciones = lazy(() => import('./pages/Capacitaciones'));
const CartillaProveedores = lazy(() => import('./pages/CartillaProveedores'));
const Ecosistema = lazy(() => import('./pages/Ecosistema'));
// Página con todos los estudiantes (está dentro del archivo del Ecosistema)
const PaginaEstudiantes = lazy(() => import('./pages/Ecosistema').then((m) => ({ default: m.PaginaEstudiantes })));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const RestablecerClave = lazy(() => import('./pages/restablecer-clave'));
const OnboardingClinica = lazy(() => import('./pages/OnboardingClinica'));
const VerCV = lazy(() => import('./pages/ver-cv'));
const VerPostulacion = lazy(() => import('./pages/ver-postulacion'));

// Panel Admin
import RutaProtegidaAdmin from './components/admin/RutaProtegidaAdmin';

// Link propio de cada oferta (/bolsa-de-trabajo/oferta/ID): la abre dentro de la Bolsa.
// Google ve una versión aparte de esta misma dirección (api/seo.js).
// Páginas por especialidad y zona (/cartilla/cardiologia/caba): abren la Cartilla con esos filtros.
// Google ve una versión aparte de esta misma dirección (api/seo.js). La Cartilla traduce los nombres.
function IrAEspecialidadZona() {
  const { esp, lugar } = useParams();
  return <Navigate to={`/cartilla?espSlug=${encodeURIComponent(esp || '')}&zonaSlug=${encodeURIComponent(lugar || '')}`} replace />;
}

function IrAOferta() {
  const { id } = useParams();
  return <Navigate to={`/bolsa-de-trabajo?oferta=${encodeURIComponent(id || '')}`} replace />;
}
import RutaProtegida from './components/admin/RutaProtegida';
import BannerModoPrueba from './components/admin/BannerModoPrueba';
import Cookies from './components/Cookies';
import { CargaDemorada } from './components/PantallaCarga';
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const DashboardAdmin = lazy(() => import('./pages/admin/DashboardAdmin'));
const GestionUsuarios = lazy(() => import('./pages/admin/GestionUsuarios'));
const AvisosProblemas = lazy(() => import('./pages/admin/AvisosProblemas'));
const ActividadCartilla = lazy(() => import('./pages/admin/ActividadCartilla'));
const Validaciones = lazy(() => import('./pages/admin/Validaciones'));
const GestionBolsa = lazy(() => import('./pages/admin/GestionBolsa'));

const GestionCapacitaciones = lazy(() => import('./pages/admin/GestionCapacitaciones'));
const Configuracion = lazy(() => import('./pages/admin/Configuracion'));


// ==========================================
// SCROLL TO TOP
// ==========================================
// Muestra lo que tenga adentro, salvo dentro del panel de admin
const OcultarEnAdmin = ({ children }) => {
  const { pathname } = useLocation();
  return pathname.startsWith('/admin') ? null : children;
};

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
};

// Le avisa a Google cuál es la dirección oficial de cada página (sin filtros y sin mayúsculas)
const CanonicalAutomatico = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    let ruta = pathname.replace(/\/+$/, '');
    if (ruta.toLowerCase() === '/cartilla') ruta = '/cartilla';
    let enlace = document.querySelector('link[rel="canonical"]');
    if (!enlace) {
      enlace = document.createElement('link');
      enlace.rel = 'canonical';
      document.head.appendChild(enlace);
    }
    enlace.href = 'https://www.portalveterinario.ar' + ruta;
  }, [pathname]);
  return null;
};

// ==========================================
// LAYOUT PÚBLICO — con Navbar y Footer completo
// ==========================================
// En los formularios de la Bolsa de Trabajo va el footer chico, para no distraer
const usaFooterChico = (pathname, search) =>
  pathname === '/bolsa-de-trabajo' && /[?&]v=(publicar|disponible|mis)\b/.test(search);

const MainLayout = () => {
  const { pathname, search } = useLocation();
  const chico = usaFooterChico(pathname, search);
  return (
    <div className="flex flex-col min-h-screen">
      <Navbar />
      <main className="pt-[72px] flex-grow">
        <Outlet />
      </main>
      {chico ? (
        <FooterSimple seccion="Bolsa de Trabajo" />
      ) : (
        <footer className="mt-auto">
          <Footer />
        </footer>
      )}
    </div>
  );
};

// ==========================================
// LAYOUT PRIVADO — con Navbar, sin Footer global
// ==========================================
const PrivateLayout = () => (
  <div className="flex flex-col min-h-screen">
    <Navbar />
    <main className="pt-[72px] flex-grow">
      <Outlet />
    </main>
  </div>
);

// ==========================================
// BARRA DE SCROLL PROPIA (solo PC)
// La del navegador siempre ocupa una franja con fondo y pasa por al lado del navbar.
// Esta es solo la pastilla esmeralda, flotando, que arranca debajo del navbar.
// ==========================================
function BarraScroll() {
  const [barra, setBarra] = useState(null); // { alto, arriba } o null si no hace falta
  const arrastre = useRef(null);
  const [esPC] = useState(() => typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches);

  useEffect(() => {
    if (!esPC) return;
    const calcular = () => {
      const nav = document.querySelector('[data-navbar]');
      const tope = (nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 0) + 8;
      const vista = window.innerHeight;
      const total = document.documentElement.scrollHeight;
      if (total <= vista + 2) { setBarra(null); return; }
      const riel = vista - tope - 8;
      const alto = Math.max(48, (riel * vista) / total);
      const avance = window.scrollY / (total - vista);
      setBarra({ alto, arriba: tope + (riel - alto) * avance, riel, tope });
    };
    calcular();
    window.addEventListener('scroll', calcular, { passive: true });
    window.addEventListener('resize', calcular);
    // Si la página crece (carga contenido), se recalcula
    const obs = new ResizeObserver(calcular);
    obs.observe(document.body);
    return () => { window.removeEventListener('scroll', calcular); window.removeEventListener('resize', calcular); obs.disconnect(); };
  }, [esPC]);

  // Guardamos la última medida en una "cajita" (ref) para usarla mientras se arrastra
  const medida = useRef(null);
  medida.current = barra;

  // Arrastrar la pastilla con el mouse mueve la página.
  // setPointerCapture: "este mouse es mío hasta que lo sueltes", así el navegador no intenta arrastrarla como si fuera una imagen
  const empezar = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    arrastre.current = { y: e.clientY, scroll: window.scrollY };
  };
  const mover = (e) => {
    const m = medida.current;
    if (!arrastre.current || !m) return;
    const total = document.documentElement.scrollHeight - window.innerHeight;
    const factor = total / (m.riel - m.alto);
    window.scrollTo({ top: arrastre.current.scroll + (e.clientY - arrastre.current.y) * factor, behavior: 'instant' });
  };
  const soltar = () => { arrastre.current = null; };

  if (!esPC || !barra) return null;
  return (
    // Zona invisible más ancha para que sea fácil agarrarla; adentro, la pastilla
    <div
      onPointerDown={empezar}
      onPointerMove={mover}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onDragStart={(e) => e.preventDefault()}
      aria-hidden="true"
      className="group fixed right-0 w-[16px] z-[105] cursor-pointer select-none touch-none flex justify-end pr-[3px] print:hidden"
      style={{ top: barra.arriba, height: barra.alto }}
    >
      <div className="w-[7px] group-hover:w-[9px] h-full rounded-full bg-[#4DB6AC] group-hover:bg-[#2D6A6A] transition-[width,background-color] duration-150" />
    </div>
  );
}

// ==========================================
// APP
// ==========================================
export default function App() {
  useEffect(() => {
    // cargarSeeds(); // Descomentá solo cuando necesites cargar datos de prueba
  }, []);

  return (
    <AuthProvider loadingFallback={
      window.location.pathname === '/'
        ? null
        : <CargaDemorada />
    }>
      <div className="relative min-h-screen bg-gray-50 selection:bg-[#2D6A6A] selection:text-white">
        
        <style dangerouslySetInnerHTML={{ __html: `
          #contacto { scroll-margin-top: 100px; }
          html { scroll-behavior: smooth; }
        `}} />

        <ScrollToTop />
        <BarraScroll />
        <CanonicalAutomatico />
        <BannerModoPrueba />
        <OcultarEnAdmin><Cookies /></OcultarEnAdmin>
        <OcultarEnAdmin><AccessibilityWidget /></OcultarEnAdmin> 

        <Suspense fallback={<CargaDemorada />}>
        <Routes>

          {/* ================================================ */}
          {/* RUTAS PÚBLICAS — con Navbar y Footer completo    */}
          {/* ================================================ */}
          <Route element={<MainLayout />}>
            <Route path="/" element={<Inicio />} />
            <Route path="/landing" element={<LandingPage />} />
            <Route path="/Cartilla" element={<Cartilla />} />
            <Route path="/cartilla/:esp/:lugar" element={<IrAEspecialidadZona />} />

            {/* Perfiles públicos */}
            <Route path="/perfil-profesional" element={<Perfil />} />
            <Route path="/perfil-proveedores" element={<PerfilProveedor />} />
            <Route path="/profesional" element={<Navigate to="/Cartilla" replace />} />
            <Route path="/profesional/:slug" element={<Perfil />} />
            <Route path="/clinica/:slug" element={<PerfilClinica />} />
            <Route path="/alumno/:slug" element={<PerfilAlumnx />} />
            <Route path="/proveedor/:slug" element={<PerfilProveedor />} />

            {/* Secciones públicas */}
            <Route path="/bolsa-de-trabajo" element={<BolsaDeTrabajo />} />
            {/* Estudiantes del Portal: pública (se ve con el link, sin iniciar sesión) */}
            <Route path="/estudiantes" element={<PaginaEstudiantes />} />
            <Route path="/bolsa-de-trabajo/oferta/:id" element={<IrAOferta />} />
            <Route path="/capacitaciones" element={<Capacitaciones />} />
            <Route path="/cartilla-proveedores" element={<CartillaProveedores />} />
            <Route path="/papers" element={<Papers />} />

            {/* Currículum de un postulante (la propia página pide sesión) */}
            <Route path="/cv/:uid/:archivo" element={<VerCV />} />
            <Route path="/postulacion/:postId" element={<VerPostulacion />} />

            {/* Quiénes somos y cómo funciona (una sola página; /como-funciona baja a "Cómo verificamos") */}
            <Route path="/nosotros" element={<Nosotros />} />
            <Route path="/como-funciona" element={<Nosotros />} />

            {/* Legales */}
            <Route path="/terminos-y-condiciones" element={<LegalPage />} />
            <Route path="/politica-de-privacidad" element={<LegalPage />} />
          </Route>

          {/* ================================================ */}
          {/* RUTAS PRIVADAS — sin Navbar ni Footer global     */}
          {/* Cada página maneja su propio layout              */}
          {/* ================================================ */}
          <Route path="/Login" element={<Login />} />
          <Route path="/restablecer-clave" element={<RestablecerClave />} />
          <Route path="/completar-cuenta" element={<CompletarCuenta />} />
          <Route element={<RutaProtegida useLayout />}>
  <Route path="/ecosistema" element={<Ecosistema />} />
</Route>
<Route element={<RutaProtegida />}>
  <Route path="/onboarding" element={<Onboarding />} />
  <Route path="/onboarding-clinica" element={<OnboardingClinica />} />
  <Route path="/onboarding-alumnx" element={<OnboardingAlumnx />} />
  <Route path="/editor-profesional" element={<Editor />} />
  <Route path="/editor-clinica" element={<EditorClinica />} />
  <Route path="/editor-proveedores" element={<EditorProveedor />} />
</Route>

          {/* ================================================ */}
          {/* PANEL ADMIN                                      */}
          {/* ================================================ */}
          <Route path="/admin" element={
            <RutaProtegidaAdmin>
              <AdminLayout />
            </RutaProtegidaAdmin>
          }>
            <Route index element={<DashboardAdmin />} />
                       <Route path="validaciones" element={<Validaciones />} />
            <Route path="usuarios" element={<GestionUsuarios />} />
            <Route path="avisos" element={<AvisosProblemas />} />
            <Route path="actividad" element={<ActividadCartilla />} />
            <Route path="bolsa" element={<GestionBolsa />} />

            <Route path="capacitaciones" element={<GestionCapacitaciones />} />
            <Route path="configuracion" element={<Configuracion />} />
          </Route>

{/* La vieja Sala de Espera se reemplazó por el inicio: los links viejos llevan ahí */}
          <Route path="/sala-de-espera" element={<Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />

        </Routes>
        </Suspense>
      </div>
    </AuthProvider>
  );
}