// Uso del sitio: resumen de Clarity explicado en criollo.
// Lo guarda todos los días a las 6 la función resumenClarity (últimas 24 horas). Solo lo ve la admin.
import React, { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { RefreshCw, ExternalLink, Smartphone, Monitor, Tablet } from 'lucide-react';
import { db, functions } from '../../firebase';
import CirculoCarga from '../../components/CirculoCarga';

// Cómo se llama cada página, para no leer direcciones
const NOMBRES = {
  '/': 'Inicio', '/inicio': 'Inicio', '/login': 'Iniciar sesión y registro', '/app': 'Abrir desde el ícono',
  '/cartilla': 'Cartilla veterinaria', '/ecosistema': 'Ecosistema', '/bolsa': 'Bolsa de trabajo', '/bolsa-de-trabajo': 'Bolsa de trabajo',
  '/cartilla-proveedores': 'Cartilla de proveedores', '/proveedores': 'Cartilla de proveedores', '/nosotros': 'Quiénes somos',
  '/publicaciones': 'Publicaciones científicas', '/capacitaciones': 'Capacitaciones', '/estudiantes': 'Estudiantes',
  '/onboarding': 'Registro de profesionales', '/onboarding-clinica': 'Registro de clínicas', '/onboarding-alumnx': 'Registro de estudiantes',
  '/restablecer-clave': 'Cambiar la contraseña'
};
// Las páginas de cada persona o clínica se juntan en un solo renglón
const GRUPOS = [['/profesional/', 'Perfiles de profesionales'], ['/clinica/', 'Páginas de clínicas'], ['/alumno/', 'Perfiles de estudiantes']];

// Junta las páginas repetidas (/login y /Login) y deja afuera las del panel, que son tuyas
const ordenarPaginas = (filas) => {
  const juntas = new Map();
  (filas || []).forEach(({ pagina, valor }) => {
    const ruta = String(pagina).toLowerCase().replace(/(.)\/$/, '$1');
    if (ruta.startsWith('/admin') || ruta === '/ecosistema-admin' || !(valor > 0)) return;
    const nombre = GRUPOS.find(([inicio]) => ruta.startsWith(inicio))?.[1] || NOMBRES[ruta] || pagina;
    juntas.set(nombre, (juntas.get(nombre) || 0) + valor);
  });
  return [...juntas].map(([nombre, valor]) => ({ nombre, valor })).sort((a, b) => b.valor - a.valor);
};

const APARATOS = [['celular', 'Celular', Smartphone, 'bg-[#2D6A6A]'], ['compu', 'Compu', Monitor, 'bg-[#F29B24]'], ['tablet', 'Tablet', Tablet, 'bg-[#9CC5BD]']];

const fechaLarga = (id) => new Date(`${id}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });

const numero = (n) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 });

function Dato({ titulo, valor }) {
  return (
    <div className="px-5 py-4">
      <h3 className="text-[15px] md:text-[13px] text-[#666666]">{titulo}</h3>
      <p className="text-[#1A3D3D] text-[30px] font-black font-['Montserrat'] leading-tight">{valor}</p>
    </div>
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
  const paginas = ordenarPaginas(dia?.paginas?.length ? dia.paginas : (dia?.trafico || []).map((f) => ({ ...f, valor: f.valor - (f.bots || 0) })));
  const maximo = Math.max(1, ...paginas.map((f) => f.valor));
  const aparatos = dia?.total?.dispositivos;
  const suma = aparatos ? aparatos.celular + aparatos.compu + aparatos.tablet + (aparatos.otros || 0) : 0;
  const porciento = (n) => Math.round((n / Math.max(1, suma)) * 100);

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[24px]">Uso del sitio</h1>
          <p className="text-[13px] text-[#666666] mt-1">Lo que vio Clarity en las últimas 24 horas. Se actualiza solo todos los días a las 6.</p>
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

          {/* Los números del día, en una sola franja */}
          <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm mb-4">
            <div className="grid grid-cols-3 divide-x divide-gray-100">
              <Dato titulo="Visitas" valor={numero(sesiones)} />
              <Dato titulo="Personas distintas" valor={dia.total?.usuarios ? numero(dia.total.usuarios) : '–'} />
              <Dato titulo="Páginas por visita" valor={dia.total?.paginasPorVisita ? numero(dia.total.paginasPorVisita) : '–'} />
            </div>
            {suma > 0 && (
              <div className="border-t border-gray-100 px-5 py-4">
                <div className="flex h-2.5 rounded-full overflow-hidden bg-[#F4F7F7]">
                  {APARATOS.map(([clave, , , color]) => <div key={clave} style={{ width: `${porciento(aparatos[clave])}%` }} className={color} />)}
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-1 mt-3">
                  {APARATOS.filter(([clave]) => aparatos[clave] > 0).map(([clave, nombre, Icono, color]) => (
                    <span key={clave} className="inline-flex items-center gap-2 text-[15px] md:text-[13px] text-[#1A3D3D] font-semibold">
                      <span className={`w-2.5 h-2.5 rounded-full ${color}`} /><Icono className="w-4 h-4 text-[#666666]" />{nombre} {porciento(aparatos[clave])}%
                    </span>
                  ))}
                </div>
              </div>
            )}
            <p className="border-t border-gray-100 px-5 py-3 text-[15px] md:text-[12px] text-[#666666]">Sin contar robots (buscadores y programas automáticos).</p>
          </div>

          <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-5">
            <h2 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[18px] mb-3">Páginas más visitadas</h2>
            {paginas.length === 0 ? <p className="text-[15px] md:text-[13px] text-[#666666]">Nada que mostrar.</p> : (
              <ol className="md:columns-2 md:gap-4">
                {paginas.slice(0, 12).map((f) => (
                  <li key={f.nombre} className="relative break-inside-avoid mb-2 rounded-xl bg-[#F4F7F7] overflow-hidden">
                    {/* El fondo pintado muestra cuánto pesa cada página */}
                    <span className="absolute inset-y-0 left-0 bg-[#DDEBE8]" style={{ width: `${(f.valor / maximo) * 100}%` }} aria-hidden="true" />
                    <span className="relative flex items-center justify-between gap-3 px-3 py-2.5 text-[15px] md:text-[14px] text-[#1A3D3D]">
                      <span className="truncate font-medium" title={f.nombre}>{f.nombre}</span>
                      <strong className="shrink-0">{numero(f.valor)}</strong>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </>
      )}
    </div>
  );
}
