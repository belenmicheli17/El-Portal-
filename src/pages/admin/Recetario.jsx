// Recetario. En /admin/recetario es el banco de pruebas (se editan todos los datos);
// en /recetario cada veterinario/a arma el suyo con los datos de su perfil.
import { useState, useEffect } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { leerContactoProfesional } from '../../utils/contactoPrivado';
import CirculoCarga from '../../components/CirculoCarga';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import HojaRecetario from '../../components/recetario/HojaRecetario';
import { recetarioProfesional, OPCIONES_PROFESIONAL, MOSTRAR_POR_DEFECTO, LARGO_NOTA, TITULOS } from '../../components/recetario/datosRecetario';

const EJEMPLO = {
  nombre: 'María Fernanda', apellido: 'González', especialidad: 'Cirujana traumatóloga',
  tipoMatricula: 'MP', matricula: '0000', tipoMatricula2: 'MN', matricula2: '0000',
  emailContacto: 'nombre.apellido@mail.com', whatsappNum: '11 0000 0000', provincia: 'Buenos Aires', slug: '', notaRecetario: '', tituloGenero: 'veterinaria',
};

const CAMPOS = [
  ['nombre', 'Nombre'], ['apellido', 'Apellido'], ['especialidad', 'Especialidad'],
  ['matricula', 'Matrícula'], ['matricula2', 'Segunda matrícula'],
  ['emailContacto', 'Mail'], ['whatsappNum', 'WhatsApp'], ['provincia', 'Provincia'],
];

const EJEMPLO_VACIO = Object.fromEntries(Object.keys(EJEMPLO).map((k) => [k, '']));

const COLORES = ['#1A3D3D', '#1F2A44', '#5A2A3C', '#4A3728', '#111111'];
const TAMANOS = { A5: '148mm 210mm', A6: '105mm 148mm' };

// Entrada para veterinarios/as con la cuenta verificada
export function MiRecetario() {
  const { currentUser } = useAuth();
  const [perfil, setPerfil] = useState(null);
  const [error, setError] = useState(false);
  const puede = currentUser?.rol === 'profesional' && currentUser.estado === 'activo';

  useEffect(() => {
    if (!puede) return undefined;
    let cancelado = false;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'profesionales', currentUser.uid));
        const datos = snap.exists() ? snap.data() : {};
        const contacto = await leerContactoProfesional(currentUser.uid, datos, currentUser);
        const completo = { ...EJEMPLO_VACIO, ...datos, ...contacto };
        // El WhatsApp se guarda con el 54 adelante: en la hoja va sin él
        completo.whatsappNum = String(completo.whatsappNum || '').replace(/^54(?=\d{10})/, '');
        if (!cancelado) setPerfil(completo);
      } catch (e) {
        console.error('No se pudo leer el perfil:', e);
        if (!cancelado) setError(true);
      }
    })();
    return () => { cancelado = true; };
  }, [currentUser, puede]);

  if (!puede) return <Navigate to="/ecosistema" replace />;
  if (error) return <p className="p-8 text-center text-[16px] text-red-600">No pudimos cargar tus datos. Probá de nuevo en un ratito.</p>;
  if (!perfil) return <div className="flex justify-center py-20"><CirculoCarga className="w-6 h-6" /></div>;
  if (!perfil.matricula || !perfil.slug) {
    return (
      <p className="p-8 text-center text-[16px] text-[#333333]">
        Para armar tu recetario primero completá tu nombre y matrícula en <Link to="/editor-profesional" className="font-bold text-[#2D6A6A] underline">tu perfil</Link>.
      </p>
    );
  }
  return <Recetario inicial={perfil} propio />;
}

export default function Recetario({ inicial = EJEMPLO, propio = false }) {
  const [perfil, setPerfil] = useState(inicial);
  const [mostrar, setMostrar] = useState(MOSTRAR_POR_DEFECTO);
  const [color, setColor] = useState(COLORES[0]);
  const [tamano, setTamano] = useState('A5');
  const datos = recetarioProfesional(perfil, mostrar);

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-8 font-['Inter']">
      <h1 className="text-2xl font-black text-[#1A3D3D] font-['Montserrat'] mb-1">{propio ? 'Mi recetario' : 'Recetario (prueba)'}</h1>
      <p className="text-[15px] text-[#666666] mb-6">
        {propio
          ? <>Sale con los datos de tu perfil. Elegí qué mostrar y guardalo en PDF para llevar a tu gráfica. Para cambiar un dato, <Link to="/editor-profesional" className="font-bold text-[#2D6A6A] underline">editá tu perfil</Link>.</>
          : 'Solo lo ves vos. Cambiá los datos y mirá cómo queda.'}
      </p>

      <div className="grid md:grid-cols-2 gap-8 items-start">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">
          {!propio && CAMPOS.map(([id, label]) => (
            <label key={id} className="block text-[13px] font-bold text-[#1A3D3D]">
              {label}
              <input value={perfil[id]} onChange={(e) => setPerfil({ ...perfil, [id]: e.target.value })}
                className="mt-1 w-full border border-gray-200 rounded-xl px-3 py-2 text-[16px] font-normal text-[#333333]" />
            </label>
          ))}

          <label className="block text-[13px] font-bold text-[#1A3D3D]">
            Nota libre (opcional)
            <textarea rows={2} maxLength={LARGO_NOTA} value={perfil.notaRecetario}
              onChange={(e) => setPerfil({ ...perfil, notaRecetario: e.target.value })}
              className="mt-1 w-full border border-gray-200 rounded-xl px-3 py-2 text-[16px] font-normal text-[#333333]" />
          </label>

          <div>
            <p className="text-[13px] font-bold text-[#1A3D3D] mb-2">Qué se muestra</p>
            <div className="grid grid-cols-2 gap-2">
              {OPCIONES_PROFESIONAL.map((o) => (
                <label key={o.id} className="flex items-center gap-2 text-[15px] text-[#333333]">
                  <input type="checkbox" checked={mostrar[o.id]} className="w-4 h-4 accent-[#2D6A6A]"
                    onChange={(e) => setMostrar({ ...mostrar, [o.id]: e.target.checked })} />
                  {o.label}
                </label>
              ))}
            </div>
          </div>

          {[
            ['Cómo dice', perfil.tituloGenero, (v) => setPerfil({ ...perfil, tituloGenero: v }), TITULOS],
          ].map(([label, valor, cambiar, opciones]) => (
            <label key={label} className="block text-[13px] font-bold text-[#1A3D3D]">
              {label}
              <select value={valor} onChange={(e) => cambiar(e.target.value)}
                className="mt-1 w-full border border-gray-200 rounded-xl px-3 py-2 text-[16px] font-normal text-[#333333] bg-white">
                {Object.entries(opciones).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          ))}

          <div className="flex items-center gap-2">
            {COLORES.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Color ${c}`}
                style={{ background: c }} className={`w-9 h-9 rounded-full ${color === c ? 'ring-2 ring-offset-2 ring-[#FF9800]' : ''}`} />
            ))}
          </div>

          <div className="flex gap-2">
            {Object.keys(TAMANOS).map((t) => (
              <button key={t} type="button" onClick={() => setTamano(t)}
                className={`px-4 py-2 rounded-xl text-[15px] font-bold border ${tamano === t ? 'bg-[#2D6A6A] text-white border-[#2D6A6A]' : 'border-gray-200 text-[#1A3D3D]'}`}>
                {t}
              </button>
            ))}
          </div>

          <button type="button" onClick={() => window.print()}
            className="w-full bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white rounded-xl py-3 font-bold flex items-center justify-center gap-2">
            <Printer className="w-4 h-4" /> Imprimir o guardar en PDF
          </button>
        </div>

        <HojaRecetario datos={datos} color={color} className="w-full h-auto rounded-md shadow-lg" />
      </div>

      {/* Copia que solo aparece al imprimir: la hoja sola, a tamaño real */}
      {createPortal(
        <div className="hoja-impresion">
          <style>{`
            .hoja-impresion { display: none; }
            @media print {
              @page { size: ${TAMANOS[tamano]}; margin: 0; }
              body > *:not(.hoja-impresion) { display: none !important; }
              html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
              .hoja-impresion { display: block; }
              .hoja-impresion svg { display: block; width: 100vw; height: auto; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            }
          `}</style>
          <HojaRecetario datos={datos} color={color} />
        </div>,
        document.body
      )}
    </div>
  );
}
