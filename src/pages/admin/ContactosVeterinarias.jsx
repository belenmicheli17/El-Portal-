// Contactos del día: las veterinarias a las que escribir hoy por WhatsApp (25 por día).
// La lista y el check viven en tu Sheet «Proveedores para la Cartilla – contactos» (pestaña Veterinarias).
// Este panel las lee y tilda por un Apps Script (ver apps-script/contactos-veterinarias.gs).
import React, { useCallback, useEffect, useState } from 'react';
import { MessageCircle, Check, Globe, RefreshCw } from 'lucide-react';
import CirculoCarga from '../../components/CirculoCarga';
import { refrescarParaHacer } from '../../utils/paraHacer';

// .trim(): saca espacios o saltos de línea invisibles que se cuelan al pegar en Vercel
const URL_SCRIPT = (import.meta.env.VITE_CONTACTOS_URL || '').trim();
const CLAVE = (import.meta.env.VITE_CONTACTOS_CLAVE || '').trim();

// WhatsApp con el mensaje ya escrito; si no tiene WhatsApp, abre el link que haya (web, Instagram o Maps)
const armarLink = (c, mensaje) =>
  c.tel ? `https://wa.me/${c.tel}?text=${encodeURIComponent(mensaje)}` : c.link;

export default function ContactosVeterinarias() {
  const [datos, setDatos] = useState(null); // { porDia, mensaje, hoy, pendientes, quedan }
  const [error, setError] = useState('');
  const [actualizando, setActualizando] = useState(false); // para que se note que el botón de actualizar hizo algo
  const [guardando, setGuardando] = useState(null); // fila que se está tildando
  const [marcas, setMarcas] = useState({}); // check puesto al instante, sin esperar al Sheet: { fila: true/false }

  const cargar = useCallback(async () => {
    setError('');
    setActualizando(true);
    if (!URL_SCRIPT || !CLAVE) {
      setError('Faltan las variables en Vercel (VITE_CONTACTOS_URL y VITE_CONTACTOS_CLAVE) o este deploy se armó antes de cargarlas.');
      setActualizando(false);
      return;
    }
    try {
      const r = await fetch(`${URL_SCRIPT}?t=${encodeURIComponent(CLAVE)}`);
      const j = await r.json();
      if (j.error === 'clave') {
        setError(`La clave de Vercel (${CLAVE.length} letras) no coincide con la del script. Tienen que ser idénticas.`);
        return;
      }
      if (j.error) throw new Error(j.error);
      setDatos(j);
      setMarcas({});
    } catch {
      setError('El script del Sheet no respondió. Revisá que esté implementado como aplicación web con acceso «cualquier persona» y que la URL termine en /exec.');
    } finally {
      setActualizando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const tildar = async (c, hecho) => {
    setGuardando(c.fila);
    setMarcas((m) => ({ ...m, [c.fila]: hecho })); // se ve tildado enseguida
    try {
      const r = await fetch(URL_SCRIPT, { method: 'POST', body: JSON.stringify({ t: CLAVE, fila: c.fila, hecho }) });
      const j = await r.json();
      if (!j.ok) throw new Error('no guardó');
      refrescarParaHacer();
    } catch {
      setMarcas((m) => ({ ...m, [c.fila]: !hecho })); // volvió atrás: no se guardó
      setError('No se pudo guardar el check. Probá de nuevo.');
    } finally {
      setGuardando(null);
    }
  };

  if (!datos && !error) return <div className="flex justify-center py-20"><CirculoCarga /></div>;

  // Las filas quedan en su lugar al tildar (no saltan); el check manda lo que se marcó recién
  const filas = [...(datos?.hoy || []).map((c) => ({ ...c, hecho: true })), ...(datos?.pendientes || []).map((c) => ({ ...c, hecho: false }))]
    .map((c) => ({ ...c, hecho: marcas[c.fila] ?? c.hecho }));
  const hechasHoy = filas.filter((c) => c.hecho).length;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 font-['Inter']">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1A3D3D]">Contactos del día</h1>
          <p className="text-[15px] text-gray-600 mt-1">Tocá WhatsApp (se abre con el mensaje escrito), enviá, y después tildá «Ya lo mandé».</p>
        </div>
        <button type="button" onClick={cargar} disabled={actualizando} aria-label="Actualizar la lista"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-gray-200 bg-white text-[#2D6A6A] cursor-pointer">
          <RefreshCw className={`w-5 h-5 ${actualizando ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {datos && (
        <p className="text-[15px] font-semibold text-[#2D6A6A] mb-4">
          Hoy: {hechasHoy}/{datos.porDia} · Quedan {datos.quedan} por contactar en total
        </p>
      )}
      {error && <p className="text-[15px] text-red-700 bg-red-50 rounded-xl px-4 py-3 mb-4">{error}</p>}

      <ul className="space-y-2">
        {filas.map((c) => (
          <li key={c.fila}
            className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${c.hecho ? 'bg-[#E8F3F0] border-[#BFDCD5]' : 'bg-white border-gray-200'}`}>
            <div className="flex-1 min-w-0">
              <p className={`text-[15px] font-semibold truncate ${c.hecho ? 'text-[#2D6A6A]' : 'text-[#1A3D3D]'}`}>{c.nombre}</p>
              <p className="text-[15px] text-gray-500">{c.provincia}</p>
            </div>
            <a href={armarLink(c, datos.mensaje)} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl bg-[#2D6A6A] px-4 text-[15px] font-semibold text-white cursor-pointer">
              {c.tel ? <MessageCircle className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
              {c.tel ? 'WhatsApp' : 'Abrir'}
            </a>
            <button type="button" disabled={guardando === c.fila} onClick={() => tildar(c, !c.hecho)}
              aria-label={c.hecho ? 'Desmarcar' : 'Ya lo mandé'}
              className={`inline-flex items-center gap-1.5 min-h-[44px] rounded-xl border px-3 text-[15px] font-semibold cursor-pointer active:scale-95 transition ${c.hecho ? 'bg-[#2D6A6A] border-[#2D6A6A] text-white' : 'bg-white border-gray-300 text-[#1A3D3D]'}`}>
              <Check className="w-4 h-4" /> {c.hecho ? 'Mandado' : 'Ya lo mandé'}
            </button>
          </li>
        ))}
      </ul>
      {datos && filas.length === 0 && <p className="text-[15px] text-gray-500 py-8 text-center">No quedan contactos pendientes. 🎉</p>}
    </div>
  );
}
