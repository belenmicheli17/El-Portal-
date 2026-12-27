import React, { useState } from 'react';
import { Smartphone, Monitor, Filter, Copy, Check, Megaphone } from 'lucide-react';
import { MAX_HUECO, porcentaje, contarDispositivo, textoDelHueco } from '../../utils/cartillaMetricas';

// Bloques de «Actividad de la Cartilla» que cruzan los datos anónimos de la medición
// (src/utils/medicion.js): celular vs compu, recorrido por la Cartilla, lo que se busca y
// no hay, y el resumen para pasar a Marketing. No muestran ni guardan datos de personas.

function Barra({ celular, compu }) {
  const total = celular + compu;
  const pCelular = porcentaje(celular, total);
  return (
    <div>
      <div className="flex h-3 rounded-full overflow-hidden bg-[#F4F7F7]">
        <div style={{ width: `${pCelular}%` }} className="bg-[#2D6A6A]" />
        <div style={{ width: `${total ? 100 - pCelular : 0}%` }} className="bg-[#F29B24]" />
      </div>
      <div className="flex justify-between text-[13px] mt-1.5">
        <span className="flex items-center gap-1.5 text-[#1A3D3D] font-semibold"><Smartphone className="w-3.5 h-3.5 text-[#2D6A6A]" /> Celular {total ? `${pCelular}%` : '—'} <span className="text-[#666666] font-medium">({celular})</span></span>
        <span className="flex items-center gap-1.5 text-[#1A3D3D] font-semibold"><Monitor className="w-3.5 h-3.5 text-[#F29B24]" /> Compu {total ? `${100 - pCelular}%` : '—'} <span className="text-[#666666] font-medium">({compu})</span></span>
      </div>
    </div>
  );
}

// Celular vs compu en visitas a la Cartilla, búsquedas y contactos
export function CelularVsCompu({ pasos, busquedas, contactos }) {
  const filas = [
    { titulo: 'Entradas a la Cartilla', datos: contarDispositivo(pasos.filter((p) => p.tipo === 'entrada')) },
    { titulo: 'Búsquedas', datos: contarDispositivo(busquedas) },
    { titulo: 'Contactos a perfiles', datos: contarDispositivo(contactos) }
  ];
  const sinDato = filas.reduce((n, f) => n + f.datos.sinDato, 0);
  return (
    <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6">
      <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[16px] mb-4">Celular o compu</h3>
      <div className="space-y-5">
        {filas.map((f) => (
          <div key={f.titulo}>
            <p className="text-[13px] font-bold uppercase tracking-widest text-[#666666] mb-2">{f.titulo}</p>
            <Barra celular={f.datos.celular} compu={f.datos.compu} />
          </div>
        ))}
      </div>
      <p className="text-[12px] text-[#666666] mt-4">Las tablets cuentan como compu.{sinDato > 0 ? ` ${sinDato} registros de antes de medir esto no tienen el dato y no se cuentan.` : ''}</p>
    </div>
  );
}

// Recorrido: entró → buscó → abrió un perfil → contactó (una vez por visita)
export function Embudo({ pasos, llegoAlTope }) {
  const etapas = [
    { tipo: 'entrada', titulo: 'Entraron a la Cartilla' },
    { tipo: 'busco', titulo: 'Buscaron o filtraron' },
    { tipo: 'abrio_perfil', titulo: 'Abrieron un perfil' },
    { tipo: 'contacto', titulo: 'Contactaron a un perfil' }
  ];
  const cuenta = (tipo, aparato) => pasos.filter((p) => p.tipo === tipo && (!aparato || p.dispositivo === aparato)).length;
  const entradas = cuenta('entrada');
  return (
    <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6">
      <div className="flex items-center gap-2 mb-1"><Filter className="w-4 h-4 text-[#666666]" /><h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[16px]">Recorrido por la Cartilla</h3></div>
      <p className="text-[13px] text-[#666666] mb-4">Cada paso cuenta una vez por visita. Muestra dónde se va la gente.</p>
      {entradas === 0 ? (
        <p className="text-[14px] text-[#666666]">Todavía no hay visitas medidas. Empieza a contar desde que se publica esta medición.</p>
      ) : (
        <ul className="space-y-3">
          {etapas.map((e, i) => {
            const n = cuenta(e.tipo);
            const anterior = i === 0 ? n : cuenta(etapas[i - 1].tipo);
            return (
              <li key={e.tipo}>
                <div className="flex justify-between gap-3 text-[14px] mb-1">
                  <span className="text-[#1A3D3D] font-medium">{e.titulo}</span>
                  <span className="text-[#666666] font-semibold shrink-0">{n}{i > 0 ? ` · ${porcentaje(n, anterior)}% del paso anterior` : ''}</span>
                </div>
                <div className="h-2 rounded-full bg-[#F4F7F7]">
                  <div className="h-2 rounded-full bg-[#2D6A6A]" style={{ width: `${porcentaje(n, entradas)}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {entradas > 0 && (
        <p className="text-[12px] text-[#666666] mt-4">
          Celular: {cuenta('entrada', 'celular')} entradas, {cuenta('contacto', 'celular')} contactos · Compu: {cuenta('entrada', 'compu')} entradas, {cuenta('contacto', 'compu')} contactos.
        </p>
      )}
      {llegoAlTope && <p className="text-[12px] text-[#9a6700] mt-2">Hay más movimientos que los que se leen de una vez: estos números son de los más recientes.</p>}
    </div>
  );
}

// Lo que se busca y casi no hay
export function HuecosCartilla({ huecos }) {
  return (
    <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6">
      <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[16px] mb-1">Se busca y casi no hay</h3>
      <p className="text-[13px] text-[#666666] mb-4">Búsquedas por especialidad o zona que encontraron {MAX_HUECO} perfiles o menos. Indican a quién conviene invitar al Portal.</p>
      {huecos.length === 0 ? (
        <p className="text-[14px] text-[#666666]">Ninguna en este período.</p>
      ) : (
        <ul className="divide-y divide-gray-50">
          {huecos.map((g) => (
            <li key={`${g.especialidad}|${g.zona}`} className="py-2.5 flex justify-between gap-4 text-[14px]">
              <span className="text-[#1A3D3D] font-medium">{textoDelHueco(g)}</span>
              <span className="text-[#666666] shrink-0">{g.busquedas} {g.busquedas === 1 ? 'búsqueda' : 'búsquedas'} · {g.perfiles} {g.perfiles === 1 ? 'perfil' : 'perfiles'}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ResumenParaRedes({ texto }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  };
  return (
    <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6">
      <div className="flex items-center justify-between gap-3 mb-1">
        <div className="flex items-center gap-2"><Megaphone className="w-4 h-4 text-[#666666]" /><h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[16px]">Resumen para redes</h3></div>
        <button type="button" onClick={copiar} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2D6A6A] text-white text-[13px] font-bold hover:bg-[#1A3D3D] transition-colors">
          {copiado ? <><Check className="w-4 h-4" /> Copiado</> : <><Copy className="w-4 h-4" /> Copiar</>}
        </button>
      </div>
      <p className="text-[13px] text-[#666666] mb-3">Los números del período elegido, para pasarle a Marketing. Cambian si elegís 7, 30 o 90 días.</p>
      <pre className="whitespace-pre-wrap bg-[#F4F7F7] rounded-2xl p-4 text-[13px] leading-relaxed text-[#1A3D3D] font-['Inter']">{texto}</pre>
    </div>
  );
}
