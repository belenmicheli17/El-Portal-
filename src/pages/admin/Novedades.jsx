import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { TarjetaNovedad } from '../../components/TarjetaNovedad';
import CirculoCarga from '../../components/CirculoCarga';

const fecha = (texto) => new Date(texto.length === 10 ? `${texto}T00:00:00` : texto)
  .toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });

// Historial: cómo se vio cada novedad y cuándo salió su aviso
export default function Novedades() {
  const [lista, setLista] = useState(null);
  const [enviadas, setEnviadas] = useState({});

  useEffect(() => {
    fetch('/novedades.json', { cache: 'no-store' })
      .then((r) => r.json())
      .then((datos) => setLista([...datos].sort((a, b) => b.fecha.localeCompare(a.fecha))))
      .catch(() => setLista([]));
    getDoc(doc(db, 'settings', 'avisosNovedades'))
      .then((s) => setEnviadas(s.data()?.enviadas || {}))
      .catch((e) => console.error('No se pudo leer cuándo salieron los avisos:', e));
  }, []);

  return (
    <div className="pb-16">
      <h1 className="text-[28px] font-black font-['Montserrat'] text-[#1A3D3D] tracking-tight mb-2 flex items-center gap-3">
        <Sparkles className="w-8 h-8 text-[#2D6A6A]" /> Novedades
      </h1>
      <p className="text-[#666666] text-[15px] font-medium mb-8">Las tarjetas que salen en el inicio y el aviso que llega al celular.</p>
      {!lista ? <CirculoCarga className="w-8 h-8" marca /> : (
        <div className="grid gap-6 lg:grid-cols-2">
          {lista.map((n) => (
            <div key={n.id} className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-5">
              <p className="text-[#1A3D3D] font-bold text-[15px] mb-6">
                {n.ejemplo ? 'Ejemplo (no sale ni avisa)' : fecha(n.fecha)}
              </p>
              <TarjetaNovedad novedad={n} className="!m-0 !w-full" />
              <p className="text-[#333333] text-[15px] mt-4"><strong>Aviso:</strong> {n.aviso}</p>
              {!n.ejemplo && (
                <p className="text-[#666666] text-[15px] md:text-[13px] mt-1">
                  {enviadas[n.id] ? `Aviso enviado el ${fecha(enviadas[n.id])}` : 'Aviso sin enviar'}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
