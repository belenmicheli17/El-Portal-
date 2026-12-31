// Medición anónima de la Cartilla y los perfiles, para saber quién usa El Portal y qué busca.
// NO guarda datos personales: ni quién tocó, ni su mail, ni su ubicación. Solo qué canal se tocó,
// en qué perfil, si había sesión iniciada (si no hay, casi seguro es un tutor) y de dónde venía.
// Lo ve solo la admin, en el panel: Actividad de la Cartilla.
import { useEffect, useRef } from 'react';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, esDispositivoPropio } from '../firebase';

const MARCA_CARTILLA = 'vioCartilla';
// Para no contar dos veces el mismo contacto (ej: doble toque): mismo perfil y canal, una vez cada 30 min
const ESPERA_REPETIDO_MS = 30 * 60 * 1000;

// Medir en el sitio publicado y en las vistas previas de Vercel, no en la compu de desarrollo
const medicionActiva = () => typeof window !== 'undefined' && !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);

// La Cartilla avisa que la persona pasó por ahí (dura lo que dura la pestaña abierta)
export const marcarVisitaCartilla = () => {
  try { sessionStorage.setItem(MARCA_CARTILLA, '1'); } catch { /* sin almacenamiento: no pasa nada */ }
  registrarPasoCartilla('entrada');
};

// ¿De dónde llegó a este perfil?
const origenDeLaVisita = () => {
  try { if (sessionStorage.getItem(MARCA_CARTILLA)) return 'cartilla'; } catch { /* nada */ }
  const ref = (document.referrer || '').toLowerCase();
  if (!ref) return 'directo';
  if (ref.includes(window.location.hostname)) return 'sitio';
  if (ref.includes('google.')) return 'google';
  if (ref.includes('instagram.')) return 'instagram';
  if (ref.includes('facebook.')) return 'facebook';
  if (ref.includes('whatsapp.')) return 'whatsapp';
  return 'otro';
};

// Desde qué aparato mira: celular o compu (las tablets cuentan como compu).
// Solo guarda una de esas dos palabras, nunca datos del aparato.
export const dispositivoActual = () => {
  try {
    const agente = (navigator.userAgent || '').toLowerCase();
    const esCelular = /iphone|ipod|android.*mobile|mobile|windows phone/.test(agente) || window.innerWidth < 768;
    return esCelular ? 'celular' : 'compu';
  } catch {
    return 'compu';
  }
};

// Pasos del recorrido por la Cartilla, para ver dónde se va la gente:
// entrada → busco → abrio_perfil → contacto. Cada paso se cuenta una sola vez por visita.
// Los pasos que no son la entrada solo cuentan si la persona pasó antes por la Cartilla.
export async function registrarPasoCartilla(tipo) {
  if (!medicionActiva() || !['entrada', 'busco', 'abrio_perfil', 'contacto'].includes(tipo)) return;
  const uid = auth.currentUser?.uid || '';
  if (esDispositivoPropio()) return;
  try {
    if (tipo !== 'entrada' && !sessionStorage.getItem(MARCA_CARTILLA)) return;
    const clave = `pasoCartilla:${tipo}`;
    if (sessionStorage.getItem(clave)) return;
    sessionStorage.setItem(clave, '1');
  } catch { /* sin almacenamiento: se cuenta igual */ }
  try {
    await addDoc(collection(db, 'pasosCartilla'), {
      tipo,
      dispositivo: dispositivoActual(),
      conSesion: !!uid,
      fecha: serverTimestamp()
    });
  } catch (error) {
    console.warn('No se pudo registrar el paso:', error?.code || error);
  }
}

// Qué tipo de contacto es un link (o null si no es un contacto)
export const canalDelLink = (href = '') => {
  const h = String(href).toLowerCase();
  if (/(wa\.me|api\.whatsapp\.com)\/(send\?phone=)?\+?\d/.test(h)) return 'whatsapp'; // con número (los de "compartir" no lo tienen)
  if (h.startsWith('mailto:')) return 'mail';
  if (h.startsWith('tel:')) return 'telefono';
  if (h.includes('instagram.com')) return 'instagram';
  if (h.includes('google.com/maps') || h.includes('maps.google.') || h.includes('goo.gl/maps') || h.includes('maps.app.goo.gl')) return 'mapa';
  if (/^https?:\/\//.test(h) && !h.includes(window.location.hostname)) return 'web';
  return null;
};

// Guarda un contacto. canal: whatsapp | mail | telefono | instagram | mapa | web
export async function registrarContacto({ perfilId, tipoPerfil, canal }) {
  if (!medicionActiva() || !perfilId || !canal) return;
  const uid = auth.currentUser?.uid || '';
  // Los toques de la propia persona en su perfil, y los de la admin, no cuentan
  if ((uid && uid === perfilId) || esDispositivoPropio()) return;
  const clave = `contacto:${perfilId}:${canal}`;
  try {
    const ultimo = Number(localStorage.getItem(clave) || 0);
    if (Date.now() - ultimo < ESPERA_REPETIDO_MS) return;
    localStorage.setItem(clave, String(Date.now()));
  } catch { /* sin almacenamiento: se cuenta igual */ }
  try {
    await addDoc(collection(db, 'contactos'), {
      perfilId: String(perfilId).slice(0, 128),
      tipoPerfil: tipoPerfil === 'clinica' ? 'clinica' : 'profesional',
      canal,
      conSesion: !!uid,
      desde: origenDeLaVisita(),
      dispositivo: dispositivoActual(),
      fecha: serverTimestamp()
    });
    registrarPasoCartilla('contacto');
  } catch (error) {
    // La medición nunca tiene que molestar a quien navega
    console.warn('No se pudo registrar el contacto:', error?.code || error);
  }
}

// En una página de perfil: escucha todos los toques y cuenta los que son links de contacto.
// Los botones que abren un contacto sin ser link llevan data-contacto="whatsapp" (o el canal que sea).
// Lo que está dentro de [data-no-medir] (ej: la ventana de Compartir) no cuenta.
export function useMedirContactos(perfilId, tipoPerfil) {
  const datos = useRef({ perfilId, tipoPerfil });
  // Guardamos el perfil actual (cuando termina de cargar cambia el id) sin volver a enganchar el oído
  useEffect(() => { datos.current = { perfilId, tipoPerfil }; }, [perfilId, tipoPerfil]);

  useEffect(() => {
    const alTocar = (evento) => {
      const objetivo = evento.target;
      if (!(objetivo instanceof Element) || objetivo.closest('[data-no-medir]')) return;
      // Solo el contenido del perfil: la barra de arriba y el pie (ej: el Instagram de El Portal) no cuentan
      if (!objetivo.closest('main') || objetivo.closest('nav, footer')) return;
      const marcado = objetivo.closest('[data-contacto]');
      const canal = marcado ? marcado.getAttribute('data-contacto') : canalDelLink(objetivo.closest('a[href]')?.getAttribute('href'));
      if (canal) registrarContacto({ ...datos.current, canal });
    };
    // "capture": lo escuchamos antes de que el link abra otra pestaña
    document.addEventListener('click', alTocar, true);
    return () => document.removeEventListener('click', alTocar, true);
  }, []);
}

// Guarda una búsqueda de la Cartilla (qué filtró y cuántos resultados vio)
export async function registrarBusqueda(busqueda) {
  if (!medicionActiva()) return;
  const uid = auth.currentUser?.uid || '';
  if (esDispositivoPropio()) return;
  const lista = (valor) => (Array.isArray(valor) ? valor : []).map((x) => String(x).slice(0, 60)).slice(0, 10);
  try {
    await addDoc(collection(db, 'busquedasCartilla'), {
      texto: String(busqueda.texto || '').trim().toLowerCase().slice(0, 80),
      pestana: ['todos', 'especialistas', 'clinicas'].includes(busqueda.pestana) ? busqueda.pestana : 'todos',
      grupo: String(busqueda.grupo || '').slice(0, 60),
      especialidades: lista(busqueda.especialidades),
      zonas: lista(busqueda.zonas),
      extras: lista(busqueda.extras),
      resultados: Math.max(0, Math.min(9999, Number(busqueda.resultados) || 0)),
      conSesion: !!uid,
      dispositivo: dispositivoActual(),
      fecha: serverTimestamp()
    });
  } catch (error) {
    console.warn('No se pudo registrar la búsqueda:', error?.code || error);
  }
  registrarPasoCartilla('busco');
}

// ─── Aperturas de perfiles: cuántas veces se abre cada perfil de profesional o clínica ───
export async function registrarApertura({ perfilId, tipoPerfil }) {
  if (!medicionActiva() || !perfilId) return;
  try {
    // Esperamos a saber si hay sesión: al abrir un link directo tarda un instante,
    // y sin esto se contarían las visitas de la propia persona (o de la admin)
    await auth.authStateReady();
    const uid = auth.currentUser?.uid || '';
    if ((uid && uid === perfilId) || esDispositivoPropio()) return;
    const clave = `apertura:${perfilId}`;
    try {
      const ultima = Number(localStorage.getItem(clave) || 0);
      if (Date.now() - ultima < ESPERA_REPETIDO_MS) return;
      localStorage.setItem(clave, String(Date.now()));
    } catch { /* sin almacenamiento: se cuenta igual */ }
    await addDoc(collection(db, 'aperturasPerfil'), {
      perfilId: String(perfilId).slice(0, 128),
      tipoPerfil: tipoPerfil === 'clinica' ? 'clinica' : 'profesional',
      conSesion: !!uid,
      dispositivo: dispositivoActual(),
      fecha: serverTimestamp()
    });
  } catch (error) {
    console.warn('No se pudo registrar la apertura del perfil:', error?.code || error);
  }
}

// En una página de perfil: cuenta la apertura cuando el perfil termina de cargar
export function useContarApertura(perfilId, tipoPerfil) {
  useEffect(() => {
    if (perfilId) registrarApertura({ perfilId, tipoPerfil });
  }, [perfilId, tipoPerfil]);
}

// ─── Botones importantes: cuántas veces se toca cada uno ───
// Lista cerrada (la misma que está en las reglas de Firestore). Los botones que hacen lo mismo comparten nombre.
// Para sumar un botón: ponerle data-metrica="clave". Si la clave es nueva, agregarla acá y en las reglas.
export const BOTONES = {
  inicio: 'Ir al inicio',
  buscar: 'Buscar un profesional o clínica',
  registrarse: 'Registrarse / crear mi perfil',
  ingresar: 'Iniciar sesión',
  mi_cuenta: 'Ir a mi cuenta',
  sumarme: 'Quiero sumarme (info para profesionales)',
  quienes_somos: 'Quiénes somos',
  como_funciona: 'Cómo funciona',
  bolsa: 'Ir a la Bolsa de trabajo',
  publicar: 'Publicar una búsqueda en la Bolsa',
  disponible: 'Marcarme como disponible',
  postularse: 'Postularme',
  proveedores: 'Cartilla de proveedores',
  lista_proveedores: 'Anotarse en la lista de espera de proveedores',
  capacitaciones: 'Capacitaciones',
  estudiantes: 'Ver estudiantes',
  contactar: '«Contactar» en un perfil',
  compartir: 'Compartir',
  instalar: 'Agregar a mi celular',
  avisos: 'Activar avisos',
  sugerencia: 'Mandar una sugerencia',
  instagram: 'Instagram del Portal',
  escribir: 'Escribir un mail al Portal'
};

// Para no contar dos veces un doble toque (y no gastar de más): el mismo botón, como mucho una vez cada 5 segundos
const ESPERA_DOBLE_TOQUE_MS = 5000;
const ultimoToque = new Map();

export async function registrarBoton(boton) {
  if (!medicionActiva() || !Object.hasOwn(BOTONES, boton) || esDispositivoPropio()) return;
  if (Date.now() - (ultimoToque.get(boton) || 0) < ESPERA_DOBLE_TOQUE_MS) return;
  ultimoToque.set(boton, Date.now());
  try {
    await addDoc(collection(db, 'toquesBotones'), {
      boton,
      conSesion: !!auth.currentUser,
      dispositivo: dispositivoActual(),
      fecha: serverTimestamp()
    });
  } catch (error) {
    console.warn('No se pudo registrar el botón:', error?.code || error);
  }
}

// Se usa una sola vez (en App): escucha los toques en todo el sitio y cuenta los que tienen data-metrica
export function useMedirBotones() {
  useEffect(() => {
    const alTocar = (evento) => {
      if (!(evento.target instanceof Element)) return;
      const boton = evento.target.closest('[data-metrica]')?.getAttribute('data-metrica');
      if (boton) registrarBoton(boton);
    };
    // "capture": lo escuchamos antes de que el botón cambie de página
    document.addEventListener('click', alTocar, true);
    return () => document.removeEventListener('click', alTocar, true);
  }, []);
}
