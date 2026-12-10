import { doc, getDoc, setDoc } from 'firebase/firestore';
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
