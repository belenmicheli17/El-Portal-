import { doc, getDoc, setDoc, getDocs, collection, updateDoc, deleteField } from 'firebase/firestore';
import { db } from '../firebase';

// Contacto de los profesionales (PV-026).
// Lo que está en "Todo público" queda en profesionales/{uid}.
// "Solo colegas" va a profesionales/{uid}/privado/colegas (lo leen cuentas verificadas, la dueña y la admin).
// "Nadie" (solo WhatsApp) va a profesionales/{uid}/privado/oculto (solo la dueña y la admin).
// Si atiende a domicilio o hace consultas virtuales, el WhatsApp es público a la fuerza.

const UID_ADMIN = 'JDiu4lkVyJXeoyZ3eAxuBfvc5bZ2';

// El mail no tiene "Nadie": si quedó guardado así, cuenta como "Solo colegas"
export const visibilidadEmail = (v) => (v === 'registrados' || v === 'nadie' ? 'registrados' : 'todos');
export const visibilidadWhatsapp = (v) => (v === 'registrados' || v === 'nadie' ? v : 'todos');
const whatsappForzado = (c) => !!(c.atiendeDomicilio || c.atiendeVirtual);

const esDuenaOAdmin = (usuario, perfilId) =>
  !!usuario && (usuario.uid === perfilId || usuario.uid === UID_ADMIN || usuario.rol === 'admin');

// ¿Este usuario puede ver un dato con esta visibilidad?
export const puedeVerContacto = (visibilidad, usuario, perfilId) => {
  if (!visibilidad || visibilidad === 'todos') return true;
  if (esDuenaOAdmin(usuario, perfilId)) return true;
  if (visibilidad === 'registrados') return usuario?.estado === 'activo';
  return false; // "nadie"
};
export const puedeVerEmail = (data, usuario) => puedeVerContacto(visibilidadEmail(data.emailVisibilidad), usuario, data._id);
export const puedeVerWhatsapp = (data, usuario) =>
  whatsappForzado(data) || puedeVerContacto(visibilidadWhatsapp(data.whatsappVisibilidad), usuario, data._id);

// Reparte el contacto: qué queda público y qué va a cada documento privado
export function repartirContacto(c) {
  const email = (c.emailContacto || '').trim();
  const wa = c.whatsappNum || '';
  const vEmail = visibilidadEmail(c.emailVisibilidad);
  const vWa = whatsappForzado(c) ? 'todos' : visibilidadWhatsapp(c.whatsappVisibilidad);
  const colegas = {};
  const oculto = {};
  if (email && vEmail === 'registrados') colegas.emailContacto = email;
  if (wa && vWa === 'registrados') colegas.whatsappNum = wa;
  if (wa && vWa === 'nadie') oculto.whatsappNum = wa;
  return {
    publico: {
      emailContacto: vEmail === 'todos' ? email : '',
      whatsappNum: vWa === 'todos' ? wa : '',
      emailVisibilidad: vEmail,
      whatsappVisibilidad: vWa
    },
    colegas,
    oculto
  };
}

// Guarda los documentos privados y devuelve los campos que van al perfil público.
// Siempre primero lo privado: si falla, corta acá y el dato público no se toca.
export async function guardarContactoProfesional(uid, c) {
  const { publico, colegas, oculto } = repartirContacto(c);
  await Promise.all([
    setDoc(doc(db, 'profesionales', uid, 'privado', 'colegas'), colegas),
    setDoc(doc(db, 'profesionales', uid, 'privado', 'oculto'), oculto)
  ]);
  return publico;
}

// Del perfil público solo vale lo que está en "Todo público" (o el WhatsApp forzado por domicilio/virtual).
// Lo demás vive únicamente en los documentos privados (la mudanza ya se hizo).
export const contactoPublico = (data) => ({
  emailContacto: visibilidadEmail(data?.emailVisibilidad) === 'todos' ? (data?.emailContacto || '') : '',
  whatsappNum: (whatsappForzado(data || {}) || visibilidadWhatsapp(data?.whatsappVisibilidad) === 'todos') ? (data?.whatsappNum || '') : ''
});

// Lee el contacto completo que este usuario puede ver: lo público y el privado que le corresponde.
export async function leerContactoProfesional(perfilId, data, usuario) {
  const resultado = contactoPublico(data);
  if (!perfilId || !usuario) return resultado;
  const docs = [];
  if (esDuenaOAdmin(usuario, perfilId) || usuario.estado === 'activo') docs.push('colegas');
  if (esDuenaOAdmin(usuario, perfilId)) docs.push('oculto');
  const snaps = await Promise.all(docs.map((id) =>
    getDoc(doc(db, 'profesionales', perfilId, 'privado', id)).catch(() => null)
  ));
  snaps.forEach((s) => {
    if (!s?.exists()) return;
    const d = s.data();
    if (d.emailContacto) resultado.emailContacto = d.emailContacto;
    if (d.whatsappNum) resultado.whatsappNum = d.whatsappNum;
  });
  return resultado;
}

// ─── Mudanza de los perfiles existentes (la corre la admin desde el panel) ───

// Qué hay que cambiar en un perfil (null = nada)
function cambiosDeMudanza(data) {
  const { publico, colegas, oculto } = repartirContacto(data);
  const emailAMover = !!colegas.emailContacto && !!data.emailContacto;
  const waAMover = !!(colegas.whatsappNum || oculto.whatsappNum) && !!data.whatsappNum;
  const emailNadie = data.emailVisibilidad === 'nadie';
  if (!emailAMover && !waAMover && !emailNadie) return null;
  return { emailAMover, waAMover, emailNadie, colegas, oculto, publico };
}

// Cuenta cuántos perfiles hay que mudar (no cambia nada)
export async function contarMudanzaContacto() {
  const snap = await getDocs(collection(db, 'profesionales'));
  const pendientes = snap.docs
    .map((d) => ({ id: d.id, nombre: `${d.data().nombre || ''} ${d.data().apellido || ''}`.trim(), cambios: cambiosDeMudanza(d.data()) }))
    .filter((p) => p.cambios);
  return { total: snap.size, pendientes };
}

// Muda los perfiles uno por uno. Se puede correr varias veces: lo ya mudado no aparece como pendiente.
export async function correrMudanzaContacto(alAvanzar) {
  const { pendientes } = await contarMudanzaContacto();
  const resultado = { movidos: 0, errores: [] };
  for (const p of pendientes) {
    const { colegas, oculto, publico, emailAMover, waAMover, emailNadie } = p.cambios;
    try {
      // 1) Guardar lo privado, sumando a lo que ya hubiera (merge)
      const refColegas = doc(db, 'profesionales', p.id, 'privado', 'colegas');
      const refOculto = doc(db, 'profesionales', p.id, 'privado', 'oculto');
      if (Object.keys(colegas).length) await setDoc(refColegas, colegas, { merge: true });
      if (Object.keys(oculto).length) await setDoc(refOculto, oculto, { merge: true });

      // 2) Comprobar que quedó bien guardado antes de tocar lo público
      const [sc, so] = await Promise.all([getDoc(refColegas), getDoc(refOculto)]);
      const c = sc.exists() ? sc.data() : {};
      const o = so.exists() ? so.data() : {};
      const okEmail = !emailAMover || c.emailContacto === colegas.emailContacto;
      const okWa = !waAMover
        || (colegas.whatsappNum ? c.whatsappNum === colegas.whatsappNum : o.whatsappNum === oculto.whatsappNum);
      if (!okEmail || !okWa) throw new Error('El dato privado no quedó guardado; no se borró el público');

      // 3) Recién ahí, sacar del perfil público lo que no es "Todo público"
      const cambiosPublicos = {};
      if (emailAMover) cambiosPublicos.emailContacto = deleteField();
      if (waAMover) cambiosPublicos.whatsappNum = deleteField();
      if (emailNadie) cambiosPublicos.emailVisibilidad = publico.emailVisibilidad; // "nadie" pasa a "registrados"
      await updateDoc(doc(db, 'profesionales', p.id), cambiosPublicos);
      resultado.movidos += 1;
    } catch (error) {
      resultado.errores.push({ id: p.id, nombre: p.nombre, mensaje: error?.message || String(error) });
    }
    alAvanzar?.(resultado.movidos + resultado.errores.length, pendientes.length);
  }
  return resultado;
}
