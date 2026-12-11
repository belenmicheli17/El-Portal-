// ============================================================
// BAJAR HASTA UNA SECCIÓN DEL EDITOR
// Cuando se entra al editor con una sección pedida (ej. desde el Ecosistema: «Descripción >»),
// la sección se abre pero la página quedaba arriba. Esto espera a que la sección exista en
// pantalla (los datos tardan en cargar), le da tiempo a que termine de abrirse y baja suave
// hasta ella, dejando lugar para la barra fija de arriba (y el banner de avisos, si está).
// Las secciones se marcan con data-seccion="clave" (lo pone el Accordion).
// Va en: src/utils/bajarASeccion.js
// ============================================================

// Dónde termina la barra fija de arriba (navbar general o la del editor)
const finDeLaBarraDeArriba = () => {
  let fin = 0;
  document.querySelectorAll('[data-navbar], nav').forEach((el) => {
    const r = el.getBoundingClientRect();
    const fija = el.hasAttribute('data-navbar') || getComputedStyle(el).position === 'fixed';
    if (fija && r.top >= 0 && r.top < 100 && r.height > 0 && r.height < 160 && r.width > window.innerWidth / 2) {
      fin = Math.max(fin, r.bottom);
    }
  });
  return fin;
};

// Devuelve una función para cancelar (por si la persona se va del editor antes)
export const bajarASeccion = (clave, { esperaMaxima = 6000, tiempoDeApertura = 400 } = {}) => {
  if (!clave || typeof window === 'undefined') return () => {};
  let cancelado = false;
  let reloj = null;
  const inicio = Date.now();

  const bajar = (el) => {
    const destino = el.getBoundingClientRect().top + window.scrollY - finDeLaBarraDeArriba() - 16;
    window.scrollTo({ top: Math.max(0, destino), behavior: 'smooth' });
  };

  const buscar = () => {
    if (cancelado) return;
    const el = document.querySelector(`[data-seccion="${clave}"]`);
    if (el) {
      // Esperamos a que termine la animación de apertura (y al "volver arriba" de cambiar de página)
      reloj = setTimeout(() => { if (!cancelado) bajar(el); }, tiempoDeApertura);
      return;
    }
    // Todavía no apareció (cargando datos): probamos de nuevo en un ratito
    if (Date.now() - inicio < esperaMaxima) reloj = setTimeout(buscar, 120);
  };

  reloj = setTimeout(buscar, 50);
  return () => { cancelado = true; clearTimeout(reloj); };
};
