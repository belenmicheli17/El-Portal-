// ============================================================
// «Sitio en Google»: las clínicas registradas en el Portal a las que hay que
// proponerles en Google Maps que su sitio web sea el link de su perfil.
// Lo usan la página del panel (pages/admin/GoogleClinicas.jsx) y el contador
// de «Para hacer» (utils/paraHacer.js).
// ============================================================
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { SITIO } from './bolsa';

// Link del perfil de la clínica en el Portal (lo que se pega como «sitio web» en Google)
export const linkPerfilClinica = (c) => `${SITIO}/clinica/${c.slug}`;

// Link que abre el lugar en Google Maps (con el lugar exacto si la clínica lo eligió al registrarse)
export const linkMaps = (c) => {
  const texto = encodeURIComponent([c.nombre, c.direccion].filter(Boolean).join(' '));
  if (c.placeId) return `https://www.google.com/maps/search/?api=1&query=${texto}&query_place_id=${encodeURIComponent(c.placeId)}`;
  if (c.lat != null && c.lng != null) return `https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${texto}`;
};

// Clínicas con cuenta (no de prueba), con perfil armado. Las que ya tienen el check van con listo: true
export async function cargarClinicasGoogle() {
  const [snapUsuarios, snapClinicas] = await Promise.all([
    getDocs(query(collection(db, 'usuarios'), where('rol', '==', 'clinica'))),
    getDocs(collection(db, 'clinicas'))
  ]);
  const conCuenta = new Map();
  snapUsuarios.docs.forEach((d) => { if (!d.data().esPrueba) conCuenta.set(d.id, true); });
  const lista = [];
  snapClinicas.docs.forEach((d) => {
    const c = d.data();
    const uid = c.uid || d.id;
    if (!conCuenta.has(uid) || !c.slug || !(c.nombre || '').trim()) return;
    lista.push({
      id: d.id,
      nombre: c.nombre.trim(),
      slug: c.slug,
      direccion: c.direccion || '',
      localidad: c.localidad || '',
      provincia: c.provincia || '',
      placeId: c.placeId || '',
      lat: c.lat ?? null,
      lng: c.lng ?? null,
      listo: !!c.googleSitioListo
    });
  });
  return lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
