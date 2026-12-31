// Sello de socio/a fundador/a: cupo y número.
// (En la base el campo se sigue llamando socioVitalicio, pero significa "fundador".)
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';

// Cuántos fundadores hay como máximo de cada tipo (profesionales y clínicas van por separado)
export const LIMITE_FUNDADORES = 80;

// Busca el número que le toca a una persona (rol: 'profesional' o 'clinica').
// Si ya es fundadora y su número no está repetido, lo conserva; si no, le da el menor libre.
// Devuelve null si ya no quedan lugares. Solo lo usa la admin (lee "usuarios").
export async function buscarNumeroFundador(rol, uid) {
  const coleccion = rol === 'clinica' ? 'clinicas' : 'profesionales';
  const [cuentas, perfiles] = await Promise.all([
    getDocs(query(collection(db, 'usuarios'), where('socioVitalicio', '==', true), where('rol', '==', rol))),
    getDocs(query(collection(db, coleccion), where('socioVitalicio', '==', true)))
  ]);
  if (cuentas.docs.filter((d) => d.id !== uid).length >= LIMITE_FUNDADORES) return null;

  const usados = new Set();
  let propio = null;
  perfiles.docs.forEach((d) => {
    const perfil = d.data();
    // Las clínicas viejas guardan la cuenta en el campo "uid" y no en el nombre del documento
    if ((perfil.uid || d.id) === uid) propio = perfil.numeroFundador || propio;
    else if (perfil.numeroFundador) usados.add(perfil.numeroFundador);
  });
  const esValido = (n) => Number.isInteger(n) && n >= 1 && n <= LIMITE_FUNDADORES && !usados.has(n);
  if (esValido(propio)) return propio;
  for (let n = 1; n <= LIMITE_FUNDADORES; n += 1) if (!usados.has(n)) return n;
  return null;
}
