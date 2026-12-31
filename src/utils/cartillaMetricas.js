// Cuentas de la medición anónima de la Cartilla (src/utils/medicion.js) para el panel.
// Son funciones puras: reciben las listas de registros y devuelven números o texto.
import ESPECIALIDADES from '../data/especialidades.json';

const NOMBRE_GRUPO = Object.fromEntries(ESPECIALIDADES.map((g) => [g.id, g.grupo]));
export const MAX_HUECO = 2; // con 2 perfiles o menos, la búsqueda se considera «casi sin oferta»

export const porcentaje = (n, total) => (total > 0 ? Math.round((n / total) * 100) : 0);

// Cuenta registros por aparato. Los registros viejos (de antes de medir esto) no tienen el dato.
export const contarDispositivo = (lista) => {
  const r = { celular: 0, compu: 0, sinDato: 0 };
  lista.forEach((x) => {
    if (x.dispositivo === 'celular') r.celular += 1;
    else if (x.dispositivo === 'compu') r.compu += 1;
    else r.sinDato += 1;
  });
  return r;
};

// Búsquedas de una misma especialidad y zona, con cuántos perfiles había al buscar.
// Sirve para ver qué se busca y casi no existe en la Cartilla.
export const calcularHuecos = (busquedas) => {
  const grupos = new Map();
  busquedas.forEach((b) => {
    const especialidad = b.especialidades?.length ? b.especialidades.join(' + ') : (NOMBRE_GRUPO[b.grupo] || b.grupo || '');
    const zona = (b.zonas || []).join(' + ');
    if (!especialidad && !zona) return;
    const clave = `${especialidad}|${zona}`;
    const g = grupos.get(clave) || { especialidad, zona, busquedas: 0, perfiles: 0 };
    g.busquedas += 1;
    g.perfiles = Math.max(g.perfiles, Number(b.resultados) || 0); // el mayor que vio alguien
    grupos.set(clave, g);
  });
  return [...grupos.values()]
    .filter((g) => g.perfiles <= MAX_HUECO)
    .sort((a, b) => b.busquedas - a.busquedas || a.perfiles - b.perfiles)
    .slice(0, 10);
};

export const textoDelHueco = (g) => [g.especialidad || 'Cualquier especialidad', g.zona ? `en ${g.zona}` : 'en cualquier zona'].join(' ');


// Búsquedas de consulta virtual: con el filtro puesto o escrita en el buscador (con o sin tildes)
const PALABRAS_VIRTUAL = /virtual|online|on[ -]line|tele ?medicina|tele ?consulta|a distancia|video ?llamada|video ?consulta/;
const sinTildes = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const contarConsultaVirtual = (busquedas) => {
  const r = { total: 0, conFiltro: 0, escrita: 0, sinResultados: 0, sinSesion: 0 };
  busquedas.forEach((b) => {
    const conFiltro = (b.extras || []).includes('virtual');
    const escrita = PALABRAS_VIRTUAL.test(sinTildes(b.texto));
    if (!conFiltro && !escrita) return;
    r.total += 1;
    if (conFiltro) r.conFiltro += 1;
    if (escrita) r.escrita += 1;
    if (b.resultados === 0) r.sinResultados += 1;
    if (!b.conSesion) r.sinSesion += 1;
  });
  return r;
};

// Texto con los números del período, listo para pasar a Marketing (solo datos agregados)
export const armarResumenParaRedes = ({ dias, busquedas, contactos, pasos, especialidades, zonas, porCanal, huecos }) => {
  const entradas = pasos.filter((p) => p.tipo === 'entrada');
  const dEntradas = contarDispositivo(entradas);
  const conAparato = dEntradas.celular + dEntradas.compu;
  const lista = (filas, cuantos = 3) => filas.slice(0, cuantos).map(([nombre, n]) => `${nombre} (${n})`).join(', ');
  const lineas = [
    `Resumen de la Cartilla, últimos ${dias} días`,
    '',
    `Entradas a la Cartilla: ${entradas.length}${conAparato ? ` (${porcentaje(dEntradas.celular, conAparato)}% desde el celular)` : ''}`,
    `Búsquedas: ${busquedas.length}`,
    `Contactos a perfiles: ${contactos.length}${porCanal.length ? ` (más usado: ${porCanal[0][0]})` : ''}`
  ];
  if (especialidades.length) lineas.push('', `Lo más buscado: ${lista(especialidades)}`);
  if (zonas.length) lineas.push(`Zonas más buscadas: ${lista(zonas)}`);
  if (huecos.length) {
    lineas.push('', 'Se busca y casi no hay (para invitar profesionales):');
    huecos.slice(0, 5).forEach((g) => lineas.push(`- ${textoDelHueco(g)}: ${g.busquedas} ${g.busquedas === 1 ? 'búsqueda' : 'búsquedas'}, ${g.perfiles} ${g.perfiles === 1 ? 'perfil' : 'perfiles'}`));
  }
  lineas.push('', 'Son números agregados, sin datos de personas. Confirmar las cifras antes de publicarlas.');
  return lineas.join('\n');
};

