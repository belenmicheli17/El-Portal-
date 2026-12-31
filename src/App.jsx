import React, { useEffect, useRef, useState, Suspense, lazy } from 'react';
import { Routes, Route, Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { doc, setDoc } from "firebase/firestore";
import { db } from './firebase';
import { useMedirBotones } from './utils/medicion';

// Componentes Globales
import Navbar from './components/Navbar'; 
import AbrirApp, { ManifestSegunCuenta } from './components/AbrirApp';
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
const EcosistemaAdmin = lazy(() => import('./pages/EcosistemaAdmin'));
// Página con todos los estudiantes (está dentro del archivo del Ecosistema)
const PaginaEstudiantes = lazy(() => import('./pages/Ecosistema').then((m) => ({ default: m.PaginaEstudiantes })));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const RestablecerClave = lazy(() => import('./pages/restablecer-clave'));
const ConfirmarEmail = lazy(() => import('./pages/ConfirmarEmail'));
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
import BannerDesdeAviso from './components/BannerDesdeAviso';
// Se carga al abrir el sitio para no perderse el aviso de Chrome que permite instalar el acceso directo
import './utils/instalarApp';
import Cookies from './components/Cookies';
import { CargaDemorada, CapaCarga } from './components/PantallaCarga';
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const DashboardAdmin = lazy(() => import('./pages/admin/DashboardAdmin'));
const GestionUsuarios = lazy(() => import('./pages/admin/GestionUsuarios'));
const AvisosProblemas = lazy(() => import('./pages/admin/AvisosProblemas'));
const ActividadCartilla = lazy(() => import('./pages/admin/ActividadCartilla'));
const Redes = lazy(() => import('./pages/admin/Redes'));
const Recetario = lazy(() => import('./pages/admin/Recetario'));
const ContactosVeterinarias = lazy(() => import('./pages/admin/ContactosVeterinarias'));
const GoogleClinicas = lazy(() => import('./pages/admin/GoogleClinicas'));
const UsoDelSitio = lazy(() => import('./pages/admin/UsoDelSitio'));
const Validaciones = lazy(() => import('./pages/admin/Validaciones'));
const GestionBolsa = lazy(() => import('./pages/admin/GestionBolsa'));

const GestionCapacitaciones = lazy(() => import('./pages/admin/GestionCapacitaciones'));
const Configuracion = lazy(() => import('./pages/admin/Configuracion'));
const Novedades = lazy(() => import('./pages/admin/Novedades'));


// Redirección corta que mantiene lo que venga después de "?" y "#" en la dirección
function IrConAncla({ a }) {
  const { search, hash } = useLocation();
  return <Navigate to={`${a}${search}${hash}`} replace />;
}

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
// ECOSISTEMA SEGÚN LA CUENTA
// La admin tiene su propio ecosistema (ver el sitio como cada rol): nunca cae en el de otra cuenta sin elegirlo.
// ==========================================
const EcosistemaSegunCuenta = () => {
  const { currentUser } = useAuth();
  if (currentUser?.rol === 'admin') return <Navigate to="/ecosistema-admin" replace />;
  return <Ecosistema />;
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
    // Busca dónde termina la barra de arriba (navbar) para que la pastilla arranque debajo.
    // Primero la navbar general ([data-navbar]); si la página tiene una propia (editores, login),
    // se usa una <nav> fija (fixed/absolute) que arranque arriba de todo y sea ancha y bajita.
    // Los submenús "sticky" (como las pestañas de Quiénes somos) NO cuentan: si no, la barra se achica al bajar.
    const finDeLaNavbar = () => {
      let fin = 0;
      document.querySelectorAll('[data-navbar], nav').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (el.hasAttribute('data-navbar')) { fin = Math.max(fin, r.bottom); return; }
        // Arriba de todo = empieza a menos de 100px (deja lugar a los banners que la corren)
        const pegadaArriba = r.top >= 0 && r.top < 100 && r.bottom > 0 && r.height > 0 && r.height < 160;
        const ancha = r.width > window.innerWidth / 2;
        const fija = ['fixed', 'absolute'].includes(getComputedStyle(el).position);
        if (pegadaArriba && ancha && fija) fin = Math.max(fin, r.bottom);
      });
      return fin;
    };
    const calcular = () => {
      const tope = finDeLaNavbar() + 8;
      const vista = window.innerHeight;
      const total = document.documentElement.scrollHeight;
      if (total <= vista + 2) { setBarra(null); return; }
      const riel = vista - tope - 8;
      const alto = Math.max(48, (riel * vista) / total);
      const avance = window.scrollY / (total - vista);
      const nueva = { alto, arriba: tope + (riel - alto) * avance, riel, tope };
      // Si nada cambió, no redibujamos (evita vueltas de más)
      setBarra((previa) => (previa && previa.alto === nueva.alto && previa.arriba === nueva.arriba && previa.riel === nueva.riel && previa.tope === nueva.tope ? previa : nueva));
    };
    calcular();
    window.addEventListener('scroll', calcular, { passive: true });
    window.addEventListener('resize', calcular);
    // Si la página crece (carga contenido), se recalcula
    const obs = new ResizeObserver(calcular);
    obs.observe(document.body);
    // La navbar puede bajar después de cargar: aparece el banner de arriba, el de «Desactivar avisos»
    // (--pv-alto-aviso) o la navbar se monta más tarde. Ahí no hay scroll ni cambio de tamaño,
    // así que miramos esos cambios y recalculamos (como mucho una vez por cuadro de animación).
    let pedido = 0;
    const recalcularPronto = () => {
      if (pedido) return;
      pedido = requestAnimationFrame(() => { pedido = 0; calcular(); });
    };
    // 1) El estilo de <html> (ahí vive --pv-alto-aviso)
    const cambios = new MutationObserver(recalcularPronto);
    cambios.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    // 2) El estilo de la navbar (se corre cuando aparece su banner). Solo ella, no toda la página.
    let navMirada = null;
    const cambiosNav = new MutationObserver(recalcularPronto);
    const mirarNavbar = () => {
      const nav = document.querySelector('[data-navbar]');
      if (nav === navMirada) return;
      cambiosNav.disconnect();
      navMirada = nav;
      if (nav) cambiosNav.observe(nav, { attributes: true, attributeFilter: ['style'] });
    };
    mirarNavbar();
    // 3) Cuando se agregan o sacan cosas (la navbar se monta tarde o cambia de página): volvemos a buscarla
    const cambiosPagina = new MutationObserver(() => { mirarNavbar(); recalcularPronto(); });
    cambiosPagina.observe(document.body, { childList: true, subtree: true });
    // Cuando la navbar termina de deslizarse a su lugar nuevo, una medida final
    window.addEventListener('transitionend', recalcularPronto);
    return () => {
      window.removeEventListener('scroll', calcular);
      window.removeEventListener('resize', calcular);
      window.removeEventListener('transitionend', recalcularPronto);
      obs.disconnect();
      cambios.disconnect();
      cambiosNav.disconnect();
      cambiosPagina.disconnect();
      if (pedido) cancelAnimationFrame(pedido);
    };
  }, [esPC]);

  // Guardamos la última medida en una "cajita" (ref) para usarla mientras se arrastra
  const medida = useRef(null);
  useEffect(() => { medida.current = barra; }, [barra]);

  // Lleva la página al punto que corresponde a una posición de la pastilla
  const irA = (arribaPastilla) => {
    const m = medida.current;
    const total = document.documentElement.scrollHeight - window.innerHeight;
    const avance = Math.min(1, Math.max(0, (arribaPastilla - m.tope) / (m.riel - m.alto)));
    window.scrollTo({ top: avance * total, behavior: 'instant' });
  };

  // Toda la franja derecha (debajo del navbar) agarra el mouse, no solo la pastilla:
  // si tocás fuera de la pastilla, salta ahí y seguís arrastrando.
  const empezar = (e) => {
    const m = medida.current;
    if (!m || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const sobrePastilla = e.clientY >= m.arriba && e.clientY <= m.arriba + m.alto;
    // "agarre" = a qué altura de la pastilla la agarraste (si saltó, desde el medio)
    const agarre = sobrePastilla ? e.clientY - m.arriba : m.alto / 2;
    arrastre.current = { agarre };
    if (!sobrePastilla) irA(e.clientY - agarre);
    // Escuchamos en toda la ventana por si el mouse se va de la franja
    const mover = (ev) => { if (arrastre.current) irA(ev.clientY - arrastre.current.agarre); };
    const soltar = () => {
      arrastre.current = null;
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
  };

  if (!esPC || !barra) return null;
  return (
    // Franja invisible de 22px a la derecha: es la "zona sensible"; adentro, la pastilla.
    // Va por debajo de la navbar (z-[99] < z-[100]): aunque la navbar se mueva, nunca la tapa.
    <div
      onPointerDown={empezar}
      onDragStart={(e) => e.preventDefault()}
      aria-hidden="true"
      className="group fixed right-0 bottom-0 w-[22px] z-[99] select-none touch-none print:hidden"
      style={{ top: barra.tope }}
    >
      <div
        className="absolute right-[3px] w-[7px] group-hover:w-[10px] rounded-full bg-[#4DB6AC] group-hover:bg-[#2D6A6A] cursor-grab active:cursor-grabbing transition-[width,background-color] duration-150"
        style={{ top: barra.arriba - barra.tope, height: barra.alto }}
      />
    </div>
  );
}

// ==========================================
// APP
// ==========================================
export default function App() {
  useMedirBotones(); // cuenta los toques en los botones con data-metrica
  useEffect(() => {
    // cargarSeeds(); // Descomentá solo cuando necesites cargar datos de prueba
  }, []);

  return (
    <>
    {/* Zona invisible para que los lectores de pantalla lean avisos (ver utils/anunciar.js) */}
    <div id="pv-anuncios" className="sr-only" aria-live="polite" role="status"></div>
    {/* Pantalla de carga del logo: va afuera de todo para poder animar la salida */}
    <CapaCarga />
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
        {/* Si se entró tocando un aviso: banner chiquito para desactivarlos */}
        <BannerDesdeAviso />
        <ManifestSegunCuenta />
        <OcultarEnAdmin><Cookies /></OcultarEnAdmin>
        <OcultarEnAdmin><AccessibilityWidget /></OcultarEnAdmin> 

        <Suspense fallback={<CargaDemorada />}>
        <Routes>

          {/* ================================================ */}
          {/* RUTAS PÚBLICAS — con Navbar y Footer completo    */}
          {/* ================================================ */}
          {/* Entrada del ícono instalado: la admin va al panel */}
          <Route path="/app" element={<AbrirApp />} />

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
            {/* Direcciones cortas para compartir (conservan el #, ej. /proveedores#lista-espera) */}
            <Route path="/proveedores" element={<IrConAncla a="/cartilla-proveedores" />} />
            <Route path="/bolsa" element={<IrConAncla a="/bolsa-de-trabajo" />} />
            <Route path="/papers" element={<Papers />} />

            {/* Currículum de un postulante (la propia página pide sesión) */}
            <Route path="/cv/:uid/:archivo" element={<VerCV />} />
            <Route path="/postulacion/:postId" element={<VerPostulacion />} />

            {/* Quiénes somos y cómo funciona (una sola página; /como-funciona baja a "Cómo verificamos") */}
            <Route path="/nosotras" element={<Nosotros />} />
            {/* La dirección vieja sigue andando (links ya compartidos) */}
            <Route path="/nosotros" element={<IrConAncla a="/nosotras" />} />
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
          <Route path="/confirmar-email" element={<ConfirmarEmail />} />
          <Route path="/completar-cuenta" element={<CompletarCuenta />} />
          <Route element={<RutaProtegida useLayout />}>
  <Route path="/ecosistema" element={<EcosistemaSegunCuenta />} />
  <Route path="/ecosistema-admin" element={<RutaProtegidaAdmin><EcosistemaAdmin /></RutaProtegidaAdmin>} />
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
            <Route path="redes" element={<Redes />} />
            <Route path="recetario" element={<Recetario />} />
            <Route path="contactos" element={<ContactosVeterinarias />} />
            <Route path="google" element={<GoogleClinicas />} />
            <Route path="uso" element={<UsoDelSitio />} />
            <Route path="bolsa" element={<GestionBolsa />} />

            <Route path="capacitaciones" element={<GestionCapacitaciones />} />
            <Route path="configuracion" element={<Configuracion />} />
            <Route path="novedades" element={<Novedades />} />
          </Route>

{/* La vieja Sala de Espera se reemplazó por el inicio: los links viejos llevan ahí */}
          <Route path="/sala-de-espera" element={<Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />

        </Routes>
        </Suspense>
      </div>
    </AuthProvider>
    </>
  );
}