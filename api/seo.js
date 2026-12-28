// Versión simple de cada perfil, solo para buscadores y vistas previas de links
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

// Lista de especialidades del sitio (la misma que usan los perfiles), con sus textos explicativos.
// Se lee recién cuando hace falta y, si fallara, solo fallan las páginas por especialidad (nunca los perfiles).
let especialidadesCache = null;
function especialidadesData() {
  if (!especialidadesCache) {
    especialidadesCache = JSON.parse(readFileSync(join(process.cwd(), 'src', 'data', 'especialidades.json'), 'utf8'));
  }
  return especialidadesCache;
}

const DOMINIO = 'https://www.portalveterinario.ar';

function obtenerFirestore() {
  if (!getApps().length) {
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  }
  return getFirestore();
}

function esc(texto) {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function recortar(texto, max) {
  const limpio = String(texto || '').replace(/\s+/g, ' ').trim();
  return limpio.length > max ? limpio.slice(0, max - 3).trim() + '...' : limpio;
}

// Datos estructurados (schema.org) para que Google entienda qué es cada página.
// Devuelve el bloque <script> listo para pegar en el <head>. No incluye datos de contacto.
function bloqueJsonLd(objeto) {
  if (!objeto) return '';
  // El "<" se escapa para que nada del texto pueda cerrar el script
  const json = JSON.stringify(objeto).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">${json}</script>`;
}

// Los editores guardan la hora sola ("09"); también aceptamos "09:30". Devuelve "09:00" / "09:30", o null si no es una hora.
const horaValida = (h) => {
  const texto = String(h ?? '').trim();
  if (/^\d{1,2}$/.test(texto)) return `${texto.padStart(2, '0')}:00`;
  if (/^\d{1,2}:\d{2}$/.test(texto)) return texto.padStart(5, '0');
  return null;
};

// Horarios de una clínica en el formato de schema.org
function armarHorarios(h) {
  if (!h || typeof h !== 'object') return [];
  const tramos = [];
  const sumar = (dias, desde, hasta) => {
    const abre = horaValida(desde);
    const cierra = horaValida(hasta);
    if (abre && cierra) tramos.push({ '@type': 'OpeningHoursSpecification', dayOfWeek: dias, opens: abre, closes: cierra });
  };
  const semana = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  sumar(semana, h.semanaDesde, h.semanaHasta);
  // El turno tarde y el sábado se mandan si tienen horas cargadas (el registro de clínicas no guarda "corte" ni "sabadoAbre")
  sumar(semana, h.semanaDesde2, h.semanaHasta2);
  sumar(['Saturday'], h.sabadoDesde, h.sabadoHasta);
  return tramos;
}

// Código postal: si la clínica lo tiene guardado se usa; si no, se saca de la dirección de Google
// (ej: "Av. Rivadavia 1234, C1033 CABA" -> "C1033")
function codigoPostalDe(data) {
  if (data.codigoPostal) return String(data.codigoPostal).trim();
  // Solo el formato con letra (C1033, B1704…): un número suelto de 4 cifras puede ser la altura de la calle
  const m = String(data.direccion || '').match(/\b([A-Z]\d{4})(?:[A-Z]{3})?\b/);
  return m ? m[1] : '';
}

function pagina({ titulo, descripcion, ruta, cuerpo, jsonld }) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descripcion)}">
<link rel="canonical" href="${esc(DOMINIO + ruta)}">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descripcion)}">
<meta property="og:url" content="${esc(DOMINIO + ruta)}">
<meta property="og:type" content="website">
<meta name="viewport" content="width=device-width, initial-scale=1">
${bloqueJsonLd(jsonld)}
</head>
<body>
<main>
${cuerpo}
<p><a href="${DOMINIO}/cartilla">Ver la Cartilla Veterinaria completa</a></p>
</main>
</body>
</html>`;
}

function armarProfesional(data, slug) {
  const nombre = `${data.nombre || ''} ${data.apellido || ''}`.trim();
  const tipoTitulo = data.tituloGenero === 'veterinaria' ? 'Veterinaria' : data.tituloGenero === 'veterinario' ? 'Veterinario' : 'Veterinaria/o';
  const provincia = data.provincia || '';
  const intro = [data.especialidad ? `especialista en ${data.especialidad}` : '', provincia ? `en ${provincia}` : '']
    .filter(Boolean).join(' ');
  const descripcion = recortar(`${nombre}, ${tipoTitulo.toLowerCase()} ${intro}. ${data.bio || ''}`, 155);

  const trayectoria = (Array.isArray(data.trayectoria) ? data.trayectoria : [])
    .filter((t) => t && (t.titulo || t.desc))
    .map((t) => `<li>${esc(t.titulo)}${t.desc ? ' — ' + esc(t.desc) : ''}${t.extra ? ' (' + esc(t.extra) + ')' : ''}</li>`)
    .join('\n');

  const lugares = (Array.isArray(data.zonas) ? data.zonas : [])
    .flatMap((z) => z.clinicas || [])
    .filter((c) => c && (c.nombrePropio || c.nombre))
    .map((c) => `<li>${esc(c.nombrePropio || c.nombre)}${c.barrio ? ' (' + esc(c.barrio) + ')' : ''}</li>`)
    .join('\n');

  const cuerpo = `<h1>${esc(nombre)}</h1>
<p>${tipoTitulo}${data.especialidad ? ' · ' + esc(data.especialidad) : ''}${provincia ? ' · ' + esc(provincia) : ''}</p>
${data.bio ? `<p>${esc(data.bio)}</p>` : ''}
${trayectoria ? `<h2>Trayectoria</h2>\n<ul>\n${trayectoria}\n</ul>` : ''}
${lugares ? `<h2>Dónde atiende</h2>\n<ul>\n${lugares}\n</ul>` : ''}`;

  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: nombre,
    jobTitle: tipoTitulo,
    url: `${DOMINIO}/profesional/${encodeURIComponent(slug)}`,
    ...(data.especialidad ? { knowsAbout: data.especialidad } : {}),
    ...(provincia ? { address: { '@type': 'PostalAddress', addressRegion: provincia, addressCountry: 'AR' } } : {}),
    ...(typeof data.foto === 'string' && /^https?:\/\//.test(data.foto) ? { image: data.foto } : {})
  };

  return pagina({
    titulo: `${nombre} | ${tipoTitulo} | Cartilla Veterinaria`,
    descripcion,
    ruta: `/profesional/${encodeURIComponent(slug)}`,
    cuerpo,
    jsonld
  });
}

function armarClinica(data, slug) {
  const nombreClinica = (data.nombre || '').trim();
  const nombreConTipo = /veterinari/i.test(nombreClinica) ? nombreClinica : `Veterinaria ${nombreClinica}`;
  const provincia = (data.provincia || '').replace(/^Provincia de\s+/i, '').trim();
  const zona = [data.barrio || data.localidad || '', provincia].filter(Boolean).join(', ');
  const texto = data.historia || data.descripcion || '';
  const descripcion = recortar(`${nombreConTipo}${zona ? ' en ' + zona : ''}.${data.guardia24hs ? ' Con guardia las 24 horas.' : ''} ${texto}`, 155);

  const servicios = Object.values(data.servicios && typeof data.servicios === 'object' ? data.servicios : {})
    .filter((s) => s && s.activo)
    .flatMap((s) => [...(s.subOpcionesSeleccionadas || []), ...(s.serviciosPersonalizados || [])])
    .filter(Boolean)
    .map((s) => `<li>${esc(s)}</li>`)
    .join('\n');

  const cuerpo = `<h1>${esc(nombreConTipo)}</h1>
<p>${zona ? esc(zona) : ''}${data.guardia24hs ? ' · Guardia las 24 horas' : ''}</p>
${data.direccion ? `<p>${esc(data.direccion)}</p>` : ''}
${texto ? `<p>${esc(texto)}</p>` : ''}
${servicios ? `<h2>Servicios</h2>\n<ul>\n${servicios}\n</ul>` : ''}`;

  const horarios = armarHorarios(data.horarios);
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'VeterinaryCare',
    name: nombreConTipo,
    url: `${DOMINIO}/clinica/${encodeURIComponent(slug)}`,
    ...(texto ? { description: recortar(texto, 300) } : {}),
    address: {
      '@type': 'PostalAddress',
      ...(data.direccion ? { streetAddress: data.direccion } : {}),
      ...(data.localidad || data.barrio ? { addressLocality: data.localidad || data.barrio } : {}),
      ...(provincia ? { addressRegion: provincia } : {}),
      ...(codigoPostalDe(data) ? { postalCode: codigoPostalDe(data) } : {}),
      addressCountry: 'AR'
    },
    ...(typeof data.lat === 'number' && typeof data.lng === 'number' ? { geo: { '@type': 'GeoCoordinates', latitude: data.lat, longitude: data.lng } } : {}),
    ...(data.guardia24hs ? { openingHours: 'Mo-Su 00:00-24:00' } : horarios.length ? { openingHoursSpecification: horarios } : {}),
    ...(typeof data.foto === 'string' && /^https?:\/\//.test(data.foto) ? { image: data.foto } : {})
  };

  return pagina({
    titulo: `${nombreConTipo} | Cartilla Veterinaria`,
    descripcion,
    ruta: `/clinica/${encodeURIComponent(slug)}`,
    cuerpo,
    jsonld
  });
}

// Versión simple de la Cartilla: lista de profesionales y clínicas visibles, agrupada por provincia.
// Sin datos de contacto: solo nombre, especialidad/zona y link al perfil.
async function armarCartilla(db) {
  const [snapProf, snapCli] = await Promise.all([
    db.collection('profesionales').get(),
    db.collection('clinicas').get()
  ]);

  const porProvincia = {};
  const agregar = (provincia, html) => {
    const clave = (provincia || 'Argentina').replace(/^Provincia de\s+/i, '').trim() || 'Argentina';
    (porProvincia[clave] = porProvincia[clave] || []).push(html);
  };

  let totalProf = 0;
  let totalCli = 0;

  snapProf.forEach((doc) => {
    const d = doc.data();
    if (d.visible === false || !d.slug) return;
    const nombre = `${d.nombre || ''} ${d.apellido || ''}`.trim();
    if (!nombre) return;
    totalProf += 1;
    const detalle = [d.especialidad, d.localidad || d.barrio].filter(Boolean).join(' · ');
    agregar(d.provincia, `<li><a href="${DOMINIO}/profesional/${encodeURIComponent(d.slug)}">${esc(nombre)}</a>${detalle ? ' — ' + esc(detalle) : ''}</li>`);
  });

  snapCli.forEach((doc) => {
    const d = doc.data();
    if (d.visible === false) return;
    const id = d.slug || doc.id;
    const nombre = (d.nombre || '').trim();
    if (!id || !nombre) return;
    totalCli += 1;
    const conTipo = /veterinari/i.test(nombre) ? nombre : `Veterinaria ${nombre}`;
    const detalle = [d.barrio || d.localidad, d.guardia24hs ? 'Guardia 24 hs' : ''].filter(Boolean).join(' · ');
    agregar(d.provincia, `<li><a href="${DOMINIO}/clinica/${encodeURIComponent(id)}">${esc(conTipo)}</a>${detalle ? ' — ' + esc(detalle) : ''}</li>`);
  });

  const secciones = Object.keys(porProvincia)
    .sort((x, y) => x.localeCompare(y, 'es'))
    .map((prov) => `<h2>Veterinarios y veterinarias en ${esc(prov)}</h2>\n<ul>\n${porProvincia[prov].join('\n')}\n</ul>`)
    .join('\n');

  const cuerpo = `<h1>Cartilla Veterinaria de Argentina</h1>
<p>Encontrá veterinarios, especialistas y clínicas veterinarias verificados en todo el país. Hoy hay ${totalProf} profesionales y ${totalCli} clínicas en Portal Veterinario.</p>
${secciones}`;

  return pagina({
    titulo: 'Cartilla Veterinaria de Argentina | Veterinarios y clínicas | Portal Veterinario',
    descripcion: 'Buscá veterinarios, especialistas y clínicas veterinarias verificados en Argentina, por zona y especialidad. Perfiles con servicios, horarios y contacto.',
    ruta: '/cartilla',
    cuerpo
  });
}

// ===================== BOLSA DE TRABAJO =====================
// Nombres de los puestos (copia de src/data/bolsaOpciones.js; acá no se puede importar el código del sitio)
const PUESTOS = { veterinario: 'Veterinario/a', asistente: 'Asistente veterinario/a (estudiante)', peluquero: 'Peluquero/a canino/a', recepcion: 'Recepcionista', alumno: 'Estudiante' };

// Jornada y horario se guardan como listas: los pasamos a texto
const textoDe = (v) => (Array.isArray(v) ? v.filter(Boolean).join(', ') : String(v || ''));

const aMs = (v) => (!v ? 0 : typeof v === 'number' ? v : typeof v.toMillis === 'function' ? v.toMillis() : new Date(v).getTime() || 0);
const ofertaVigente = (o) => o.estado === 'activo' && aMs(o.vencimientoMillis) > Date.now();

// Título del puesto: "Veterinario/a — Cirugía · Ecografía" o "Peluquero/a canino/a"
function tituloOferta(o) {
  // Nombre del puesto escrito por la clínica (ej: «Director/a técnico/a»)
  const propio = String(o.puestoTexto || '').trim();
  if (propio) return propio;
  const base = PUESTOS[o.rol] || 'Veterinario/a';
  const areas = Array.isArray(o.areas) ? o.areas.filter(Boolean) : [];
  return o.rol === 'veterinario' && areas.length ? `${base} — ${areas.join(' · ')}` : base;
}

// Zona sin calle ni número: "Castelar, Zona Oeste" o "Palermo, CABA"
function zonaOferta(o) {
  const lugar = String(o.barrio || o.localidad || '').trim();
  let region = String(o.provincia || '').replace(/^Provincia de\s+/i, '').trim();
  if (/ciudad aut[oó]noma|^capital federal/i.test(region)) region = 'CABA';
  if (region === 'Buenos Aires' && o.zonaBA) region = o.zonaBA;
  return [lugar, region].filter((x, i, a) => x && a.indexOf(x) === i).join(', ');
}

// Saca del texto libre cualquier mail o teléfono, por si la clínica los escribió en la descripción
const sinContacto = (texto) => String(texto || '')
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[contacto en el Portal]')
  .replace(/(\+?\d[\d\s().-]{7,}\d)/g, '[contacto en el Portal]');

async function leerOfertasVigentes(db) {
  const snap = await db.collection('ofertasEmpleo').where('estado', '==', 'activo').get();
  const lista = [];
  snap.forEach((d) => { const o = { id: d.id, ...d.data() }; if (ofertaVigente(o)) lista.push(o); });
  return lista.sort((a, b) => aMs(b.publicadaEn) - aMs(a.publicadaEn));
}

async function armarBolsa(db) {
  const ofertas = await leerOfertasVigentes(db);
  const items = ofertas.map((o) => {
    const detalle = [o.clinicaNombre, zonaOferta(o), textoDe(o.jornada)].filter(Boolean).map(esc).join(' · ');
    return `<li><a href="${DOMINIO}/bolsa-de-trabajo/oferta/${encodeURIComponent(o.id)}">${esc(tituloOferta(o))}</a>${detalle ? ' — ' + detalle : ''}</li>`;
  }).join('\n');

  const cuerpo = `<h1>Bolsa de trabajo veterinaria en Argentina</h1>
<p>Ofertas de empleo para veterinarios, asistentes veterinarios y peluqueros caninos en clínicas veterinarias de todo el país: guardias, reemplazos y puestos fijos. Publicar es gratis.</p>
${items ? `<h2>Ofertas activas (${ofertas.length})</h2>\n<ul>\n${items}\n</ul>` : '<p>Ahora no hay ofertas activas. Volvé a mirar pronto.</p>'}
<p><a href="${DOMINIO}/bolsa-de-trabajo">Ver la Bolsa de Trabajo</a></p>`;

  return pagina({
    titulo: 'Bolsa de trabajo veterinaria en Argentina | Empleos para veterinarios | Portal Veterinario',
    descripcion: 'Empleos para veterinarios, asistentes y peluqueros caninos en clínicas de toda Argentina: guardias, reemplazos y puestos fijos. Publicar es gratis.',
    ruta: '/bolsa-de-trabajo',
    cuerpo
  });
}

async function armarOferta(db, id) {
  const snap = await db.collection('ofertasEmpleo').doc(id).get();
  if (!snap.exists) return null;
  const o = { id: snap.id, ...snap.data() };
  if (!ofertaVigente(o)) return null;

  const titulo = tituloOferta(o);
  const zona = zonaOferta(o);
  const descripcionLibre = sinContacto(o.descripcion);
  const lista = (arr) => (Array.isArray(arr) && arr.length ? `<ul>\n${arr.filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('\n')}\n</ul>` : '');
  const datos = [
    textoDe(o.jornada) ? `<li>Jornada: ${esc(textoDe(o.jornada))}${o.notaJornada ? ' (' + esc(sinContacto(o.notaJornada)) + ')' : ''}</li>` : '',
    textoDe(o.horario) ? `<li>Horario: ${esc(textoDe(o.horario))}${o.notaHorario ? ' (' + esc(sinContacto(o.notaHorario)) + ')' : ''}</li>` : '',
    o.experiencia ? `<li>Experiencia: ${esc(o.experiencia)}</li>` : ''
  ].join('\n');

  const cuerpo = `<h1>${esc(titulo)}</h1>
<p>${[o.clinicaNombre, zona].filter(Boolean).map(esc).join(' · ')}</p>
${datos.trim() ? `<ul>\n${datos}\n</ul>` : ''}
${descripcionLibre ? `<h2>Descripción</h2>\n<p>${esc(descripcionLibre)}</p>` : ''}
${lista(o.requisitos) ? `<h2>Requisitos</h2>\n${lista(o.requisitos)}` : ''}
${lista(o.equipo) ? `<h2>La clínica cuenta con</h2>\n${lista(o.equipo)}` : ''}
<p>Para postularte, ingresá a Portal Veterinario con tu cuenta.</p>
<p><a href="${DOMINIO}/bolsa-de-trabajo">Ver todas las ofertas de la Bolsa de Trabajo</a></p>`;

  const textoGoogle = [descripcionLibre, textoDe(o.jornada) ? `Jornada: ${textoDe(o.jornada)}.` : '', o.experiencia ? `Experiencia: ${o.experiencia}.` : '',
    Array.isArray(o.requisitos) && o.requisitos.length ? `Requisitos: ${o.requisitos.join(', ')}.` : ''].filter(Boolean).join(' ') || titulo;

  const region = String(o.provincia || '').replace(/^Provincia de\s+/i, '').trim();
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: titulo,
    description: esc(textoGoogle),
    datePosted: new Date(aMs(o.publicadaEn) || Date.now()).toISOString(),
    validThrough: new Date(aMs(o.vencimientoMillis)).toISOString(),
    directApply: false,
    hiringOrganization: {
      '@type': 'Organization',
      name: o.clinicaNombre || 'Clínica veterinaria',
      ...(o.clinicaSlug ? { sameAs: `${DOMINIO}/clinica/${encodeURIComponent(o.clinicaSlug)}` } : {}),
      ...(typeof o.clinicaFoto === 'string' && /^https?:\/\//.test(o.clinicaFoto) ? { logo: o.clinicaFoto } : {})
    },
    jobLocation: {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        ...(o.barrio || o.localidad ? { addressLocality: o.barrio || o.localidad } : {}),
        ...(region ? { addressRegion: region } : {}),
        addressCountry: 'AR'
      }
    }
  };

  return pagina({
    titulo: `${titulo}${zona ? ' en ' + zona : ''} | Bolsa de trabajo veterinaria`,
    descripcion: recortar(`${titulo}${o.clinicaNombre ? ' en ' + o.clinicaNombre : ''}${zona ? ', ' + zona : ''}. ${descripcionLibre}`, 155),
    ruta: `/bolsa-de-trabajo/oferta/${encodeURIComponent(o.id)}`,
    cuerpo,
    jsonld
  });
}

// ===================== PÁGINAS POR ESPECIALIDAD Y ZONA =====================
// Ej: /cartilla/cardiologia/caba → "Cardiología en CABA" con los perfiles que la atienden ahí.
// Una página existe solo si hay al menos MINIMO_PERFILES perfiles visibles (así no hay páginas vacías).
export const MINIMO_PERFILES = 2;

// "Traumatología y Ortopedia" → "traumatologia-y-ortopedia"
export const slugDe = (texto) => String(texto || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Todas las especialidades "oficiales" (las de la lista, no las que escribe cada uno a mano)
const opcionesOficiales = () => especialidadesData().flatMap((g) => g.opciones);
const descripciones = () => especialidadesData().reduce((todas, g) => ({ ...todas, ...(g.descripciones || {}) }), {});

// --- Zonas: misma lógica que la Cartilla (src/pages/Cartilla.jsx) para que CABA no aparezca de mil formas ---
const limpiarTexto = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const BARRIOS_CABA = ['agronomia', 'almagro', 'balvanera', 'barracas', 'belgrano', 'boedo', 'caballito', 'chacarita', 'coghlan', 'colegiales', 'constitucion', 'flores', 'floresta', 'la boca', 'la paternal', 'liniers', 'mataderos', 'monte castro', 'montserrat', 'nueva pompeya', 'nunez', 'palermo', 'parque avellaneda', 'parque chacabuco', 'parque chas', 'parque patricios', 'puerto madero', 'recoleta', 'retiro', 'saavedra', 'san cristobal', 'san nicolas', 'san telmo', 'velez sarsfield', 'versalles', 'villa crespo', 'villa del parque', 'villa devoto', 'villa general mitre', 'villa lugano', 'villa luro', 'villa ortuzar', 'villa pueyrredon', 'villa real', 'villa riachuelo', 'villa santa rita', 'villa soldati', 'villa urquiza'];
function normalizarLugar(nombre, { direccion = '', provincia = '', barrio = '' } = {}) {
  const original = String(nombre || '').trim();
  if (!original) return '';
  const t = limpiarTexto(original);
  if (/autonoma|capital federal|^c\.?a\.?b\.?a\.?$/.test(t)) return 'CABA';
  if (t === 'buenos aires' && (/\bC\d{4}/.test(direccion) || limpiarTexto(provincia) === 'caba' || BARRIOS_CABA.includes(limpiarTexto(barrio)))) return 'CABA';
  return original;
}
const localidadDeDireccion = (direccion) => {
  const partes = String(direccion || '').split(',').map((p) => p.trim()).filter(Boolean);
  return (partes[1] || '').replace(/^[A-Z]?\d{4}(?:\s?[A-Z]{3}(?![a-zA-Z]))?\s*/, '');
};

// Provincias y ciudades donde atiende un perfil (sin barrios: serían páginas demasiado chicas)
function lugaresDePerfil(d, esProfesional) {
  const lugares = new Map(); // slug → nombre
  const sumar = (provincia, localidad, barrio, direccion) => {
    const prov = normalizarLugar(provincia || d.provincia, { direccion, barrio });
    const loc = normalizarLugar(localidad || localidadDeDireccion(direccion), { direccion, provincia: prov, barrio });
    [prov, loc].forEach((n) => { if (n && slugDe(n)) lugares.set(slugDe(n), n); });
  };
  sumar(d.provincia, '', '', '');
  if (esProfesional) (d.zonas || []).forEach((z) => (z.clinicas || []).forEach((c) => sumar(c.provincia, c.localidad, c.barrio, c.direccion)));
  else {
    sumar(d.provincia, d.localidad, d.barrio, d.direccion);
    (d.sedes || []).forEach((s) => sumar(s.provincia, s.localidad, s.barrio, s.direccion));
  }
  return lugares;
}

// Especialidades oficiales que ofrece un perfil
function especialidadesDePerfil(d) {
  const serv = d.servicios;
  if (!serv) return [];
  const lista = Array.isArray(serv)
    ? serv.map((s) => s?.titulo)
    : Object.values(serv).filter((s) => s?.activo).flatMap((s) => s.subOpcionesSeleccionadas || []);
  const oficiales = opcionesOficiales();
  return [...new Set(lista.filter((o) => oficiales.includes(o)))];
}

// Arma todas las combinaciones especialidad + zona con sus perfiles
export async function combinacionesCartilla(db) {
  const [snapProf, snapCli] = await Promise.all([db.collection('profesionales').get(), db.collection('clinicas').get()]);
  const combos = new Map(); // "esp/lugar" → { especialidad, lugar, perfiles: [] }
  const procesar = (doc, esProfesional) => {
    const d = doc.data();
    if (d.visible === false) return;
    const nombre = esProfesional ? `${d.nombre || ''} ${d.apellido || ''}`.trim() : String(d.nombre || '').trim();
    const id = d.slug || (esProfesional ? '' : doc.id);
    if (!nombre || !id) return;
    const perfil = {
      nombre: esProfesional ? nombre : (/veterinari/i.test(nombre) ? nombre : `Veterinaria ${nombre}`),
      url: `${DOMINIO}/${esProfesional ? 'profesional' : 'clinica'}/${encodeURIComponent(id)}`
    };
    const lugares = lugaresDePerfil(d, esProfesional);
    especialidadesDePerfil(d).forEach((esp) => lugares.forEach((lugar, lugarSlug) => {
      const clave = `${slugDe(esp)}/${lugarSlug}`;
      if (!combos.has(clave)) combos.set(clave, { especialidad: esp, lugar, perfiles: [] });
      combos.get(clave).perfiles.push(perfil);
    }));
  };
  snapProf.forEach((doc) => procesar(doc, true));
  snapCli.forEach((doc) => procesar(doc, false));
  return combos;
}

async function armarEspecialidadZona(db, espSlug, lugarSlug) {
  const combos = await combinacionesCartilla(db);
  const combo = combos.get(`${espSlug}/${lugarSlug}`);
  if (!combo || combo.perfiles.length < MINIMO_PERFILES) return null;
  const { especialidad, lugar, perfiles } = combo;
  const texto = descripciones()[especialidad] || '';
  const items = perfiles.map((p) => `<li><a href="${p.url}">${esc(p.nombre)}</a></li>`).join('\n');
  const cuerpo = `<h1>${esc(especialidad)} en ${esc(lugar)}</h1>
${texto ? `<p>${esc(texto)}</p>` : ''}
<h2>Veterinarios y clínicas con ${esc(especialidad)} en ${esc(lugar)} (${perfiles.length})</h2>
<ul>
${items}
</ul>
<p><a href="${DOMINIO}/cartilla">Ver toda la Cartilla Veterinaria</a></p>`;
  return pagina({
    titulo: `${especialidad} en ${lugar} | Veterinarios y clínicas | Cartilla Veterinaria`,
    descripcion: recortar(`${especialidad} veterinaria en ${lugar}: ${perfiles.length} profesionales y clínicas verificados. ${texto}`, 155),
    ruta: `/cartilla/${espSlug}/${lugarSlug}`,
    cuerpo
  });
}

export default async function handler(req, res) {
  const { tipo, slug } = req.query;
  try {
    if (tipo === 'bolsa' || tipo === 'oferta') {
      const db = obtenerFirestore();
      const html = tipo === 'bolsa' ? await armarBolsa(db) : (req.query.id ? await armarOferta(db, String(req.query.id)) : null);
      if (!html) return res.status(404).send('No encontrado');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      // Las ofertas cambian más seguido: se guardan 30 minutos
      res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
      return res.status(200).send(html);
    }
    if (tipo === 'especialidad-zona') {
      const html = await armarEspecialidadZona(obtenerFirestore(), slugDe(req.query.esp), slugDe(req.query.lugar));
      if (!html) return res.status(404).send('No encontrado');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return res.status(200).send(html);
    }
    if (tipo === 'cartilla') {
      const html = await armarCartilla(obtenerFirestore());
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return res.status(200).send(html);
    }
    if (!slug || (tipo !== 'profesional' && tipo !== 'clinica')) {
      return res.status(404).send('No encontrado');
    }
    const db = obtenerFirestore();
    let data = null;

    if (tipo === 'profesional') {
      const snap = await db.collection('profesionales').where('slug', '==', slug).limit(1).get();
      if (!snap.empty) data = snap.docs[0].data();
    } else {
      const snap = await db.collection('clinicas').where('slug', '==', slug).limit(1).get();
      if (!snap.empty) {
        data = snap.docs[0].data();
      } else {
        const doc = await db.collection('clinicas').doc(slug).get();
        if (doc.exists) data = doc.data();
      }
    }

    if (!data || data.visible === false) {
      return res.status(404).send('No encontrado');
    }

    const html = tipo === 'profesional' ? armarProfesional(data, slug) : armarClinica(data, slug);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.status(200).send(html);
  } catch (error) {
    console.error('Error en la versión para buscadores:', error);
    res.status(500).send('Error');
  }
}