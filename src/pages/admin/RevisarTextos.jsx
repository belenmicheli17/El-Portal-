import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, doc, writeBatch } from 'firebase/firestore';
import { SpellCheck, Loader2, CheckCircle2, RotateCcw } from 'lucide-react';
import { db } from '../../firebase';

// Revisa los textos que cada profesional escribió a mano (especialidad, nombre y apellido)
// y propone una versión corregida: tildes, mayúsculas, palabras repetidas y puntos sueltos.
// Belén revisa la lista, puede editar cada propuesta y aplica todo junto con un botón.

// Palabras que suelen escribirse sin tilde (se comparan en minúscula)
const TILDES = {
  clinica: 'clínica', clinico: 'clínico', clinicas: 'clínicas', medica: 'médica', medico: 'médico',
  nutricion: 'nutrición', radiologia: 'radiología', cardiologia: 'cardiología', dermatologia: 'dermatología',
  nefrourologia: 'nefrourología', nefrologia: 'nefrología', urologia: 'urología', neonatologia: 'neonatología',
  pediatria: 'pediatría', anestesiologia: 'anestesiología', diagnostico: 'diagnóstico', compania: 'compañía',
  cirugia: 'cirugía', oftalmologia: 'oftalmología', odontologia: 'odontología', etologia: 'etología',
  oncologia: 'oncología', endocrinologia: 'endocrinología', traumatologia: 'traumatología', fisiatria: 'fisiatría',
  ecografia: 'ecografía', otologia: 'otología', gastroenterologia: 'gastroenterología', endoscopia: 'endoscopía',
  reproduccion: 'reproducción', rehabilitacion: 'rehabilitación', neurologia: 'neurología', imagenes: 'imágenes',
  infectologia: 'infectología', hematologia: 'hematología', citologia: 'citología', patologia: 'patología',
  geriatria: 'geriatría', acupuntura: 'acupuntura', homeopatia: 'homeopatía', ozonoterapia: 'ozonoterapia',
  felinos: 'felinos', exoticos: 'exóticos', exotico: 'exótico', medicina: 'medicina', integrativa: 'integrativa',
  fisioterapia: 'fisioterapia', alimentacion: 'alimentación', produccion: 'producción', fauna: 'fauna'
};

// Pone tildes, saca palabras repetidas seguidas y deja todo prolijo
const corregirEspecialidad = (texto = '') => {
  let t = String(texto).trim().replace(/\s+/g, ' ');
  if (!t) return t;
  // Si está todo en mayúsculas, lo pasamos a minúsculas para después capitalizar
  if (t === t.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{3,}/.test(t)) t = t.toLowerCase();
  // Tildes palabra por palabra, respetando si arrancaba con mayúscula
  t = t.replace(/[A-Za-zÁÉÍÓÚáéíóúÑñÜü]+/g, (palabra) => {
    const arreglada = TILDES[palabra.toLowerCase()];
    if (!arreglada) return palabra;
    return palabra[0] === palabra[0].toUpperCase() ? arreglada[0].toUpperCase() + arreglada.slice(1) : arreglada;
  });
  // Frases repetidas seguidas: "de animales de animales" → "de animales"
  t = t.replace(/\b((?:\S+\s+){1,3}?\S+)\s+\1\b/gi, '$1');
  // Barras con espacios desparejos: "blandos/ Clínica" → "blandos / clínica"
  t = t.replace(/\s*\/\s*/g, ' / ');
  // Sin punto al final
  t = t.replace(/[.\s]+$/, '');
  // Primera letra en mayúscula
  return t.charAt(0).toUpperCase() + t.slice(1);
};

// Nombres y apellidos: saca palabras repetidas ("Mattiaccio Mattiaccio") y espacios de más
const corregirNombre = (texto = '') => {
  const t = String(texto).trim().replace(/\s+/g, ' ');
  return t.replace(/\b(\S+)(\s+\1\b)+/gi, '$1');
};

const CAMPOS = [
  { campo: 'especialidad', etiqueta: 'Especialidad', corregir: corregirEspecialidad },
  { campo: 'nombre', etiqueta: 'Nombre', corregir: corregirNombre },
  { campo: 'apellido', etiqueta: 'Apellido', corregir: corregirNombre }
];

export default function RevisarTextos() {
  const [propuestas, setPropuestas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState('');

  const cargar = async () => {
    setCargando(true);
    setAviso('');
    try {
      const snap = await getDocs(collection(db, 'profesionales'));
      const lista = [];
      snap.docs.forEach((d) => {
        const p = d.data();
        const quien = `${p.nombre || ''} ${p.apellido || ''}`.trim() || d.id;
        CAMPOS.forEach(({ campo, etiqueta, corregir }) => {
          const actual = typeof p[campo] === 'string' ? p[campo] : '';
          if (!actual.trim()) return;
          const propuesta = corregir(actual);
          if (propuesta !== actual) {
            lista.push({ clave: `${d.id}-${campo}`, id: d.id, quien, campo, etiqueta, actual, propuesta, elegida: true });
          }
        });
      });
      lista.sort((a, b) => a.quien.localeCompare(b.quien));
      setPropuestas(lista);
    } catch (e) {
      console.error('Error cargando perfiles:', e);
      setAviso('No se pudieron cargar los perfiles. Probá de nuevo.');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => { cargar(); }, []);

  const elegidas = useMemo(() => propuestas.filter((p) => p.elegida && p.propuesta.trim()), [propuestas]);

  const cambiar = (clave, cambios) => setPropuestas((prev) => prev.map((p) => (p.clave === clave ? { ...p, ...cambios } : p)));

  // Guarda todas las correcciones elegidas de una sola vez
  const aplicar = async () => {
    if (!elegidas.length) return;
    if (!window.confirm(`¿Aplicar ${elegidas.length} correcciones en los perfiles?`)) return;
    setGuardando(true);
    try {
      // Firestore acepta hasta 500 cambios por tanda
      for (let i = 0; i < elegidas.length; i += 400) {
        const tanda = writeBatch(db);
        elegidas.slice(i, i + 400).forEach((p) => tanda.update(doc(db, 'profesionales', p.id), { [p.campo]: p.propuesta.trim() }));
        await tanda.commit();
      }
      setAviso(`Listo: se corrigieron ${elegidas.length} textos.`);
      await cargar();
    } catch (e) {
      console.error('Error aplicando correcciones:', e);
      setAviso('Algo falló al guardar. No se aplicó esa tanda; probá de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="max-w-5xl">
      <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
        <div>
          <h1 className="font-['Montserrat'] font-black text-[#1A3D3D] text-2xl flex items-center gap-2"><SpellCheck className="w-6 h-6 text-[#2D6A6A]" /> Revisar textos de perfiles</h1>
          <p className="text-[14px] text-[#666666] mt-1 max-w-2xl">Detecta tildes que faltan, mayúsculas, palabras repetidas y puntos sueltos en lo que cada profesional escribió. Podés editar la propuesta o destildar las que no quieras cambiar.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={cargar} disabled={cargando || guardando} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 text-[14px] font-semibold text-[#1A3D3D] hover:border-[#2D6A6A] disabled:opacity-50">
            <RotateCcw className="w-4 h-4" /> Volver a revisar
          </button>
          <button type="button" onClick={aplicar} disabled={!elegidas.length || guardando} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white text-[14px] font-bold disabled:opacity-40">
            {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Aplicar {elegidas.length || ''}
          </button>
        </div>
      </div>

      {aviso && <p className="mb-4 bg-[#E3F1EF] text-[#1A3D3D] text-[14px] font-semibold rounded-xl px-4 py-3">{aviso}</p>}

      {cargando ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-[#2D6A6A]" /></div>
      ) : propuestas.length === 0 ? (
        <p className="text-[15px] text-[#666666] bg-white rounded-2xl border border-gray-100 p-8 text-center">No hay textos para corregir. Todo prolijo.</p>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-100">
          {propuestas.map((p) => (
            <label key={p.clave} className="flex items-start gap-3 p-4 cursor-pointer">
              <input type="checkbox" checked={p.elegida} onChange={(e) => cambiar(p.clave, { elegida: e.target.checked })} className="mt-1.5 w-4 h-4 accent-[#2D6A6A]" />
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-bold text-[#2D6A6A]">{p.quien} · {p.etiqueta}</p>
                <p className="text-[14px] text-[#999999] line-through mt-1 break-words">{p.actual}</p>
                <input
                  type="text"
                  value={p.propuesta}
                  onChange={(e) => cambiar(p.clave, { propuesta: e.target.value })}
                  className="mt-1 w-full text-[15px] text-[#1A3D3D] font-medium border border-gray-200 focus:border-[#2D6A6A] outline-none rounded-lg px-3 py-2"
                />
              </div>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
