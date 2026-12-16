// ============================================================
// «Para hacer» del panel admin: cuenta lo que espera que la admin haga algo.
// Se lee UNA vez en el panel (AdminLayout.jsx) y se comparte:
//   - los numeritos del menú (Validaciones, Redes, Gestión Bolsa…)
//   - la caja «Para hacer» del Dashboard (components/admin/CajaPendientes.jsx)
// Los avisos de problemas no van acá: AdminLayout ya los escucha en vivo.
// ============================================================
import { collection, getDocs, getCountFromServer, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { cargarClinicasGoogle } from './googleClinicas';

const DIA = 24 * 60 * 60 * 1000;

// Lee una consulta y, si falla (por ejemplo, reglas sin pegar), devuelve vacío sin romper el panel
const leer = (consulta) => getDocs(consulta).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() }))).catch(() => []);

// Contactos del día: cuántas veterinarias faltan escribir hoy (la lista vive en el Sheet, ver ContactosVeterinarias.jsx)
const contarContactosHoy = async () => {
  const url = (import.meta.env.VITE_CONTACTOS_URL || '').trim();
  const clave = (import.meta.env.VITE_CONTACTOS_CLAVE || '').trim();
  if (!url || !clave) return 0;
  try {
    const j = await (await fetch(`${url}?t=${encodeURIComponent(clave)}`)).json();
    return Array.isArray(j.pendientes) ? j.pendientes.length : 0;
  } catch { return 0; }
};

// Devuelve { validaciones, redesHoy, sinCompartir, cursos, contactosHoy }
export async function contarParaHacer() {
  const [usuarios, ofertas, disponibles, cursos, redes, validaciones, contactosHoy, googlePendientes] = await Promise.all([
    leer(query(collection(db, 'usuarios'), where('esPrueba', '==', true))),
    leer(query(collection(db, 'ofertasEmpleo'), where('estado', '==', 'activo'))),
    leer(query(collection(db, 'profesionalesDisponibles'), where('estado', '==', 'activo'))),
    leer(query(collection(db, 'capacitaciones'), where('estado', '==', 'pendiente'))),
    leer(collection(db, 'redes')),
    // Solo se cuentan (no se bajan): las mismas solicitudes que lista la página de Validaciones
    getCountFromServer(query(collection(db, 'verificaciones'), where('estado', '==', 'pendiente')))
      .then((r) => r.data().count).catch(() => 0),
    contarContactosHoy(),
    // Clínicas registradas a las que falta proponerles su sitio web en Google Maps
    cargarClinicasGoogle().then((l) => l.filter((c) => !c.listo).length).catch(() => 0)
  ]);
  const prueba = new Set(usuarios.map((u) => u.id));
  const ahora = Date.now();
  const vigente = (x) => !x.vencimientoMillis || x.vencimientoMillis > ahora;
  // Publicaciones de la Bolsa vigentes que todavía no se compartieron en redes
  const sinCompartir =
    ofertas.filter((o) => vigente(o) && !o.compartidaEnRedes && !prueba.has(o.creadorId)).length +
    disponibles.filter((d) => vigente(d) && !d.compartidaEnRedes && d.puesto !== 'asistente' && !prueba.has(d.id)).length;
  // Historias de hoy que todavía no marcaste como compartidas
  const finDeHoy = new Date(); finDeHoy.setHours(23, 59, 59, 999);
  const redesHoy = redes.filter((r) => {
    const hora = r.fechaHora?.toMillis?.() || 0;
    return !r.compartida && hora <= finDeHoy.getTime() && hora + DIA > ahora;
  }).length;
  return { validaciones, redesHoy, sinCompartir, cursos: cursos.length, contactosHoy, googlePendientes };
}

// Aviso para que el panel vuelva a contar ya (sin esperar los 30 segundos).
// Lo llaman Redes, Validaciones y Gestión Bolsa después de marcar algo como hecho.
export const EVENTO_PARA_HACER = 'pv-para-hacer';
export const refrescarParaHacer = () => {
  try { window.dispatchEvent(new Event(EVENTO_PARA_HACER)); } catch { /* nada */ }
};
