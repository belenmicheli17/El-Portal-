// Sitio en Google: por cada clínica registrada, un botón que copia el link de su perfil en el Portal
// y abre su lugar en Google Maps. Ahí tocás «Sugerir una edición», pegás el link en «Sitio web» y enviás.
// Después tildás «Ya lo propuse» (se guarda en la clínica como googleSitioListo).
import React, { useCallback, useEffect, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { MapPin, Check, RefreshCw } from 'lucide-react';
import { db } from '../../firebase';
import CirculoCarga from '../../components/CirculoCarga';
import { refrescarParaHacer } from '../../utils/paraHacer';
import { cargarClinicasGoogle, linkMaps, linkPerfilClinica } from '../../utils/googleClinicas';

export default function GoogleClinicas() {
  const [clinicas, setClinicas] = useState(null);
  const [error, setError] = useState('');
  const [actualizando, setActualizando] = useState(false);
  const [copiada, setCopiada] = useState(''); // id de la clínica cuyo link se copió recién
  const [guardando, setGuardando] = useState('');

  const cargar = useCallback(async () => {
    setError('');
    setActualizando(true);
    try {
      setClinicas(await cargarClinicasGoogle());
    } catch (e) {
      console.error('No se pudieron traer las clínicas:', e);
      setError('No pude traer las clínicas. Probá actualizar.');
    } finally {
      setActualizando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  // Copia el link del perfil. El link de Maps se abre solo (es un <a target="_blank">), así el navegador no lo bloquea
  const copiar = (c) => {
    try { navigator.clipboard.writeText(linkPerfilClinica(c)); } catch { /* si el navegador no deja, se ve el link escrito abajo */ }
    setCopiada(c.id);
  };

  const marcar = async (c, valor) => {
    setGuardando(c.id);
    setClinicas((prev) => prev.map((x) => (x.id === c.id ? { ...x, listo: valor } : x))); // se ve al instante
    try {
      await updateDoc(doc(db, 'clinicas', c.id), { googleSitioListo: valor });
      refrescarParaHacer();
    } catch (e) {
      console.error('No se pudo guardar el check:', e);
      setClinicas((prev) => prev.map((x) => (x.id === c.id ? { ...x, listo: !valor } : x)));
      setError('No se pudo guardar el check. Probá de nuevo.');
    } finally {
      setGuardando('');
    }
  };

  if (!clinicas && !error) return <div className="flex justify-center py-16"><CirculoCarga /></div>;

  const faltan = (clinicas || []).filter((c) => !c.listo);
  const hechas = (clinicas || []).filter((c) => c.listo);

  const Fila = ({ c }) => (
    <li className={`rounded-2xl border px-4 py-3 ${c.listo ? 'bg-[#E8F3F0] border-[#BFDCD5]' : 'bg-white border-gray-200'}`}>
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className={`text-[15px] font-semibold truncate ${c.listo ? 'text-[#2D6A6A]' : 'text-[#1A3D3D]'}`}>{c.nombre}</p>
          <p className="text-[13px] text-gray-500 truncate">{[c.direccion, c.localidad, c.provincia].filter(Boolean).join(' · ') || 'Sin dirección cargada'}</p>
        </div>
        {!c.listo && (
          <a href={linkMaps(c)} target="_blank" rel="noopener noreferrer" onClick={() => copiar(c)}
            className="min-h-[44px] px-4 flex items-center gap-2 rounded-xl bg-[#2D6A6A] text-white text-[14px] font-bold cursor-pointer shrink-0">
            <MapPin className="w-4 h-4" /> Copiar y abrir Maps
          </a>
        )}
        <button type="button" onClick={() => marcar(c, !c.listo)} disabled={guardando === c.id}
          className={`min-h-[44px] px-3 flex items-center gap-1.5 rounded-xl border text-[14px] font-semibold cursor-pointer shrink-0 ${c.listo ? 'border-[#2D6A6A] text-[#2D6A6A] bg-white' : 'border-gray-300 text-gray-600 bg-white'}`}>
          <Check className="w-4 h-4" /> {c.listo ? 'Hecho' : 'Ya lo propuse'}
        </button>
      </div>
      {copiada === c.id && !c.listo && (
        <p className="text-[13px] text-[#2D6A6A] mt-2 break-all">Link copiado: {linkPerfilClinica(c)}. En Maps tocá «Sugerir una edición» y pegalo en «Sitio web».</p>
      )}
    </li>
  );

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 font-['Inter']">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1A3D3D]">Sitio en Google</h1>
          <p className="text-[15px] text-gray-600 mt-1">Tocá «Copiar y abrir Maps» (copia el link del perfil y abre el lugar), sugerí la edición, pegá el link en «Sitio web» y después tildá «Ya lo propuse».</p>
        </div>
        <button type="button" onClick={cargar} disabled={actualizando} aria-label="Actualizar la lista"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-gray-200 bg-white text-[#2D6A6A] cursor-pointer">
          <RefreshCw className={`w-5 h-5 ${actualizando ? 'animate-spin' : ''}`} />
        </button>
      </div>
      {error && <p className="text-[15px] text-red-700 bg-red-50 rounded-xl px-4 py-3 mb-4">{error}</p>}
      <p className="text-[15px] font-semibold text-[#2D6A6A] mb-4">Faltan {faltan.length} · Hechas {hechas.length}</p>
      {faltan.length === 0 && clinicas && <p className="text-[15px] text-gray-500 mb-4">No hay clínicas pendientes.</p>}
      <ul className="space-y-2">
        {faltan.map((c) => <Fila key={c.id} c={c} />)}
        {hechas.map((c) => <Fila key={c.id} c={c} />)}
      </ul>
    </div>
  );
}
