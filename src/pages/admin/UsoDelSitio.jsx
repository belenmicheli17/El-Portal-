// Uso del sitio: resumen de Clarity explicado en criollo.
// Lo guarda todos los días a las 6 la función resumenClarity (últimas 24 horas). Solo lo ve la admin.
import React, { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { RefreshCw, MousePointerClick, Flame, Undo2, AlertTriangle, Bug, MoveVertical, Eye, ExternalLink } from 'lucide-react';
import { db, functions } from '../../firebase';
import CirculoCarga from '../../components/CirculoCarga';

// Cada problema que mide Clarity, qué significa y qué suele indicar
const PROBLEMAS = [
  { clave: 'clicsBronca', icono: Flame, titulo: 'Clics de bronca', que: 'Tocaron varias veces seguidas el mismo lugar.', pista: 'Algo tarda, no responde o no hace lo que la persona esperaba.' },
  { clave: 'clicsMuertos', icono: MousePointerClick, titulo: 'Clics que no hacen nada', que: 'Tocaron algo que parece un botón pero no lo es.', pista: 'Conviene que eso sea un botón de verdad, o que no parezca uno.' },
  { clave: 'clicsError', icono: AlertTriangle, titulo: 'Clics con error', que: 'Al tocar algo, la página tiró un error.', pista: 'Es un problema real: hay que revisarlo.' },
  { clave: 'erroresPagina', icono: Bug, titulo: 'Errores de la página', que: 'La página tuvo un error por dentro, aunque nadie haya tocado nada.', pista: 'Mirá también Avisos de problemas: ahí llegan con más detalle.' },
  { clave: 'vueltaRapida', icono: Undo2, titulo: 'Vuelta rápida', que: 'Entraron a una página y volvieron atrás enseguida.', pista: 'No encontraron lo que esperaban, o entraron sin querer.' },
  { clave: 'scrollExcesivo', icono: MoveVertical, titulo: 'Scroll de más', que: 'Subieron y bajaron mucho, como buscando algo.', pista: 'Puede que lo importante no esté a la vista.' }
];

const fechaLarga = (id) => new Date(`${id}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });

function ListaPaginas({ filas, unidad }) {
  if (!filas || filas.length === 0) return <p className="text-[13px] text-[#666666]">Nada que mostrar. 🎉</p>;
  const maximo = Math.max(...filas.map((f) => f.valor), 1);
  return (
    <ul className="space-y-2">
      {filas.slice(0, 8).map((f) => (
        <li key={f.pagina}>
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="text-[#1A3D3D] font-medium truncate" title={f.pagina}>{f.pagina}</span>
            <span className="shrink-0 font-bold text-[#1A3D3D]">
              {f.valor.toLocaleString('es-AR')}{unidad ? ` ${unidad}` : ''}
              {typeof f.porcentaje === 'number' && f.porcentaje > 0 && <span className="font-normal text-[#666666]"> · {f.porcentaje.toLocaleString('es-AR', { maximumFractionDigits: 1 })}% de las visitas</span>}
            </span>
          </div>
          <div className="h-1.5 bg-[#F4F7F7] rounded-full mt-1 overflow-hidden">
            <div className="h-full bg-[#2D6A6A] rounded-full" style={{ width: `${(f.valor / maximo) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function UsoDelSitio() {
  const [dias, setDias] = useState(null);
  const [elegido, setElegido] = useState('');
  const [actualizando, setActualizando] = useState(false);
  const [mensaje, setMensaje] = useState('');

  useEffect(() => onSnapshot(collection(db, 'clarity'), (snap) => {
    const lista = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.id.localeCompare(a.id));
    setDias(lista);
    setElegido((actual) => actual || lista[0]?.id || '');
  }, (e) => {
    console.error('Error cargando Clarity:', e);
    setDias([]);
    setMensaje('No se pudo cargar el resumen.');
  }), []);

  const actualizar = async () => {
    setActualizando(true);
    setMensaje('');
    try {
      const { data } = await httpsCallable(functions, 'actualizarClarity')();
      setElegido(data.dia);
      setMensaje('Listo, ya está actualizado.');
    } catch (e) {
      const texto = String(e?.message || '');
      const codigo = String(e?.code || '');
      console.error('Error actualizando Clarity:', e);
      if (/429/.test(texto)) {
        setMensaje('Clarity ya no deja pedir más números por hoy (deja 10 pedidos por día y cada actualización usa 3). Mañana a las 6 se actualiza solo.');
      } else if (/40[13]/.test(texto) && codigo.endsWith('unavailable')) {
        // Clarity rechazó la llave: el token guardado está vencido o mal copiado
        setMensaje('Clarity no aceptó la llave (CLARITY_TOKEN). Hay que generar una nueva en Clarity y volver a guardarla.');
      } else if (codigo.endsWith('permission-denied') || codigo.endsWith('unauthenticated')) {
        setMensaje('Solo la admin puede actualizar. Volvé a iniciar sesión con tu cuenta.');
      } else if (codigo.endsWith('internal') || codigo.endsWith('not-found')) {
        // Así se ve cuando el pedido ni llega a la función (por ejemplo, el error de CORS):
        // la función no está subida o no está abierta para que el sitio la llame
        setMensaje('No se pudo llegar a la función «actualizarClarity». Puede que no esté subida o que no esté abierta al sitio.');
      } else {
        setMensaje(`No se pudo actualizar: ${texto || 'probá más tarde.'}`);
      }
    } finally {
      setActualizando(false);
    }
  };

  const dia = (dias || []).find((d) => d.id === elegido);
  // Visitas de personas = todas las visitas menos las de robots
  const sesiones = Math.max(0, (dia?.total?.sesiones || 0) - (dia?.total?.bots || 0));
  const paginas = dia?.paginas?.length ? dia.paginas : (dia?.trafico || []).map((f) => ({ ...f, valor: f.valor - (f.bots || 0) })).sort((a, b) => b.valor - a.valor);

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[24px]">Uso del sitio</h1>
          <p className="text-[13px] text-[#666666] mt-1">Lo que vio Clarity en las últimas 24 horas, explicado. Se actualiza solo todos los días a las 6.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={actualizar} disabled={actualizando} aria-busy={actualizando}
            className="inline-flex items-center gap-2 bg-[#2D6A6A] text-white font-semibold rounded-xl px-4 py-2.5 text-[13px] hover:bg-[#1A3D3D] transition-colors disabled:opacity-60">
            {actualizando ? <CirculoCarga className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />} Actualizar ahora
          </button>
          <a href="https://clarity.microsoft.com/" target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-2 border border-gray-200 bg-white text-[#1A3D3D] font-semibold rounded-xl px-4 py-2.5 text-[13px] hover:border-[#2D6A6A] transition-colors">
            <ExternalLink className="w-4 h-4" /> Ver grabaciones en Clarity
          </a>
        </div>
      </div>

      {mensaje && <p className="text-[13px] font-semibold text-[#2D6A6A] mb-4" role="status">{mensaje}</p>}

      {dias === null ? (
        <div className="flex justify-center py-16"><CirculoCarga className="w-10 h-10" /></div>
      ) : !dia ? (
        <p className="text-[14px] text-[#666666] bg-white rounded-[24px] border border-gray-100 p-6">Todavía no hay resumen. Tocá «Actualizar ahora» para traer el primero.</p>
      ) : (
        <>
          {dias.length > 1 && (
            <label className="flex items-center gap-2 text-[13px] text-[#666666] mb-5">
              Día:
              <select value={elegido} onChange={(e) => setElegido(e.target.value)} className="bg-white border border-gray-200 rounded-lg px-3 py-1.5 text-[#1A3D3D] font-semibold first-letter:uppercase">
                {dias.map((d) => <option key={d.id} value={d.id}>{fechaLarga(d.id)}</option>)}
              </select>
            </label>
          )}

          <div className="grid sm:grid-cols-2 gap-4 mb-6">
            <div className="bg-white p-6 rounded-[24px] border border-gray-100 shadow-sm">
              <div className="flex items-center gap-2 text-[#666666] mb-2"><Eye className="w-4 h-4" /><h3 className="text-[12px] font-bold uppercase tracking-widest">Visitas de personas</h3></div>
              <p className="text-[#1A3D3D] text-[32px] font-black font-['Montserrat'] leading-none">{sesiones.toLocaleString('es-AR')}</p>
              {dia.total?.dispositivos && (dia.total.dispositivos.celular + dia.total.dispositivos.compu + dia.total.dispositivos.tablet) > 0 && (() => {
                const d = dia.total.dispositivos;
                const suma = d.celular + d.compu + d.tablet + (d.otros || 0);
                const pct = (n) => Math.round((n / Math.max(1, suma)) * 100);
                return (
                  <div className="mt-3">
                    <div className="flex h-2.5 rounded-full overflow-hidden bg-[#F4F7F7]">
                      <div style={{ width: `${pct(d.celular)}%` }} className="bg-[#2D6A6A]" />
                      <div style={{ width: `${pct(d.compu)}%` }} className="bg-[#F29B24]" />
                      <div style={{ width: `${pct(d.tablet)}%` }} className="bg-[#9CC5BD]" />
                    </div>
                    <p className="text-[13px] text-[#1A3D3D] font-semibold mt-2">Celular {pct(d.celular)}% · Compu {pct(d.compu)}%{d.tablet ? ` · Tablet ${pct(d.tablet)}%` : ''}</p>
                  </div>
                );
              })()}
              <p className="text-[12px] text-[#666666] mt-2">Sin contar robots (buscadores y programas automáticos).{dia.total?.usuarios ? ` Personas distintas: ${dia.total.usuarios.toLocaleString('es-AR')}.` : ''}{dia.total?.paginasPorVisita ? ` Páginas por visita: ${dia.total.paginasPorVisita.toLocaleString('es-AR', { maximumFractionDigits: 1 })}.` : ''}</p>
            </div>
            <div className="bg-white p-6 rounded-[24px] border border-gray-100 shadow-sm">
              <h3 className="text-[12px] font-bold uppercase tracking-widest text-[#666666] mb-3">Páginas más visitadas</h3>
              <ListaPaginas filas={paginas} />
            </div>
          </div>

          <h2 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[18px] mb-1">Dónde se traban</h2>
          <p className="text-[13px] text-[#666666] mb-4">Ordenado por página. En Clarity podés ver las grabaciones de esas visitas para entender qué pasó.</p>
          <div className="grid md:grid-cols-2 gap-4">
            {PROBLEMAS.map(({ clave, icono: Icono, titulo, que, pista }) => (
              <div key={clave} className="bg-white p-5 rounded-[24px] border border-gray-100 shadow-sm">
                <div className="flex items-center gap-2 mb-1"><Icono className="w-4 h-4 text-[#2D6A6A]" /><h3 className="font-bold text-[#1A3D3D] text-[14px]">{titulo}</h3></div>
                <p className="text-[12px] text-[#666666]">{que} <span className="text-[#1A3D3D]">{pista}</span></p>
                <div className="mt-3"><ListaPaginas filas={(dia[clave] || []).filter((f) => f.valor > 0)} /></div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
