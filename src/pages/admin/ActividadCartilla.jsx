import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, where, orderBy, limit, getDocs, doc, getDoc, Timestamp } from 'firebase/firestore';
import { Eye, MousePointerClick, Search, UserX, SearchX, RefreshCw, Video } from 'lucide-react';
import { db } from '../../firebase';
import ESPECIALIDADES from '../../data/especialidades.json';

import CirculoCarga from '../../components/CirculoCarga';
import { CelularVsCompu, Embudo, HuecosCartilla, ResumenParaRedes } from '../../components/admin/BloquesCartilla';
import { calcularHuecos, armarResumenParaRedes, contarConsultaVirtual } from '../../utils/cartillaMetricas';
// Actividad de la Cartilla: quién contacta a los perfiles y qué se busca.
// Sale de la medición anónima (src/utils/medicion.js). No hay datos personales:
// "sin sesión" = alguien que no inició sesión, que casi seguro es un tutor/a.

const PERIODOS = [{ dias: 7, label: '7 días' }, { dias: 30, label: '30 días' }, { dias: 90, label: '90 días' }];
const NOMBRES_CANAL = { whatsapp: 'WhatsApp', mail: 'Mail', telefono: 'Teléfono', instagram: 'Instagram', mapa: 'Cómo llegar (mapa)', web: 'Sitio web' };
const NOMBRES_ORIGEN = { cartilla: 'Desde la Cartilla', directo: 'Link directo', sitio: 'Otra página del Portal', google: 'Google', instagram: 'Instagram', facebook: 'Facebook', whatsapp: 'WhatsApp', otro: 'Otro sitio' };
// Nombre lindo de cada grupo de la Cartilla (ej. consulta_general → Consulta y Medicina General)
const NOMBRE_GRUPO = Object.fromEntries(ESPECIALIDADES.map((g) => [g.id, g.grupo]));
const TIPOS = [{ id: 'profesional', titulo: 'Profesionales' }, { id: 'clinica', titulo: 'Clínicas' }];
const MAXIMO = 3000; // tope de registros leídos por período (sobra para el volumen actual)

// Cuenta cuántas veces aparece cada valor y devuelve los más frecuentes
const ranking = (valores, cuantos = 8) => {
  const cuenta = new Map();
  valores.filter(Boolean).forEach((v) => cuenta.set(v, (cuenta.get(v) || 0) + 1));
  return [...cuenta.entries()].sort((a, b) => b[1] - a[1]).slice(0, cuantos);
};

function Tarjeta({ Icono, titulo, valor, ayuda }) {
  return (
    <div className="bg-white p-6 rounded-[24px] border border-gray-100 shadow-sm">
      <div className="flex items-center gap-2 text-[#666666] mb-2">
        <Icono className="w-4 h-4" />
        <h3 className="text-[12px] font-bold uppercase tracking-widest">{titulo}</h3>
      </div>
      <p className="text-[#1A3D3D] text-[32px] font-black font-['Montserrat'] leading-none">{valor}</p>
      {ayuda && <p className="text-[#666666] text-[13px] font-medium mt-2">{ayuda}</p>}
    </div>
  );
}

// Los 10 perfiles que más aparecen (contactos o aperturas) de un tipo ('profesional' o 'clinica')
const perfilesTop = (lista, tipo) => ranking(lista.filter((c) => c.tipoPerfil === tipo).map((c) => `${tipo}|${c.perfilId}`), 10);

// Lista con barritas proporcionales
function Ranking({ titulo, filas, vacio = 'Todavía no hay datos.' }) {
  const maximo = Math.max(1, ...filas.map(([, n]) => n));
  return (
    <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6">
      <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[16px] mb-4">{titulo}</h3>
      {filas.length === 0 ? (
        <p className="text-[14px] text-[#666666]">{vacio}</p>
      ) : (
        <ul className="space-y-3">
          {filas.map(([etiqueta, n], i) => (
            <li key={`${i}-${etiqueta}`}>
              <div className="flex justify-between gap-3 text-[14px] mb-1">
                <span className="text-[#1A3D3D] font-medium truncate">{etiqueta}</span>
                <span className="text-[#666666] font-semibold shrink-0">{n}</span>
              </div>
              <div className="h-2 rounded-full bg-[#F4F7F7]">
                <div className="h-2 rounded-full bg-[#2D6A6A]" style={{ width: `${Math.round((n / maximo) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function ActividadCartilla() {
  const [dias, setDias] = useState(30);
  const [contactos, setContactos] = useState([]);
  const [busquedas, setBusquedas] = useState([]);
  const [aperturas, setAperturas] = useState(null); // veces que se abrió cada perfil (null = no se pudo leer)
  const [pasos, setPasos] = useState([]); // recorrido por la Cartilla (entrada, busco, abrio_perfil, contacto)
  const [nombres, setNombres] = useState({}); // id del perfil -> nombre
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    let cancelado = false;
    (async () => {
      setCargando(true);
      setError('');
      try {
        const desde = Timestamp.fromMillis(Date.now() - dias * 24 * 60 * 60 * 1000);
        const leer = (coleccion) => getDocs(query(collection(db, coleccion), where('fecha', '>=', desde), orderBy('fecha', 'desc'), limit(MAXIMO)));
        // Los pasos del recorrido son nuevos: si las reglas todavía no los permiten, el resto de la pantalla sigue andando
        const [snapC, snapB, snapP, snapA] = await Promise.all([leer('contactos'), leer('busquedasCartilla'), leer('pasosCartilla').catch(() => null), leer('aperturasPerfil').catch(() => null)]);
        if (cancelado) return;
        setPasos(snapP ? snapP.docs.map((d) => d.data()) : []);
        const listaC = snapC.docs.map((d) => d.data());
        setContactos(listaC);
        setBusquedas(snapB.docs.map((d) => d.data()));
        const listaA = snapA ? snapA.docs.map((d) => d.data()) : null;
        setAperturas(listaA);

        // Nombres de los perfiles más contactados y más vistos (son públicos)
        const ids = [...new Set(TIPOS.flatMap(({ id }) => [...perfilesTop(listaC, id), ...perfilesTop(listaA || [], id)]).map(([clave]) => clave))];
        const pares = await Promise.all(ids.map(async (clave) => {
          const [tipo, id] = clave.split('|');
          try {
            const snap = await getDoc(doc(db, tipo === 'clinica' ? 'clinicas' : 'profesionales', id));
            const p = snap.data() || {};
            return [clave, `${p.nombre || ''} ${tipo === 'clinica' ? '' : (p.apellido || '')}`.trim() || 'Perfil sin nombre'];
          } catch {
            return [clave, 'Perfil'];
          }
        }));
        if (!cancelado) setNombres(Object.fromEntries(pares));
      } catch (e) {
        console.error('No se pudo leer la actividad:', e);
        if (!cancelado) setError('No pudimos cargar la actividad. Si es la primera vez, revisá que las reglas nuevas de Firestore estén pegadas.');
      } finally {
        if (!cancelado) setCargando(false);
      }
    })();
    return () => { cancelado = true; };
  }, [dias, recarga]);

  const resumen = useMemo(() => {
    const sinSesion = contactos.filter((c) => !c.conSesion);
    const busquedasConTexto = busquedas.map((b) => b.texto).filter(Boolean);
    return {
      sinSesion: sinSesion.length,
      perfilesContactados: new Set(contactos.map((c) => c.perfilId)).size,
      porCanal: ranking(contactos.map((c) => NOMBRES_CANAL[c.canal] || c.canal)),
      porOrigen: ranking(contactos.map((c) => NOMBRES_ORIGEN[c.desde] || c.desde)),
      porTipo: TIPOS.map(({ id, titulo }) => {
        const delTipo = contactos.filter((c) => c.tipoPerfil === id);
        const vistas = (aperturas || []).filter((a) => a.tipoPerfil === id);
        const conNombre = (lista) => perfilesTop(lista, id).map(([clave, n]) => [nombres[clave] || 'Cargando…', n]);
        return {
          id,
          titulo,
          total: delTipo.length,
          perfiles: new Set(delTipo.map((c) => c.perfilId)).size,
          top: conNombre(contactos),
          aperturas: vistas.length,
          perfilesAbiertos: new Set(vistas.map((a) => a.perfilId)).size,
          topVistos: conNombre(vistas),
          porCanal: ranking(delTipo.map((c) => NOMBRES_CANAL[c.canal] || c.canal))
        };
      }),
      virtual: contarConsultaVirtual(busquedas),
      especialidades: ranking(busquedas.flatMap((b) => (b.especialidades?.length ? b.especialidades : [NOMBRE_GRUPO[b.grupo] || b.grupo]))),
      zonas: ranking(busquedas.flatMap((b) => b.zonas || [])),
      textos: ranking(busquedasConTexto),
      extras: ranking(busquedas.flatMap((b) => b.extras || [])),
      sinResultados: busquedas.filter((b) => b.resultados === 0).slice(0, 15),
      huecos: calcularHuecos(busquedas)
    };
  }, [contactos, busquedas, aperturas, nombres]);

  // Texto con los números del período, para pasarle a Marketing
  const textoRedes = useMemo(() => armarResumenParaRedes({
    dias, busquedas, contactos, pasos,
    especialidades: resumen.especialidades, zonas: resumen.zonas, porCanal: resumen.porCanal, huecos: resumen.huecos
  }), [dias, busquedas, contactos, pasos, resumen]);

  // Texto corto de lo que buscó alguien (para la lista de búsquedas sin resultados)
  const describir = (b) => [b.texto && `"${b.texto}"`, ...(b.especialidades || []), NOMBRE_GRUPO[b.grupo] || b.grupo, ...(b.zonas || []), ...(b.extras || [])].filter(Boolean).join(' · ') || 'Sin filtros';

  return (
    <div className="animate-in fade-in duration-500 pb-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-[28px] font-black font-['Montserrat'] text-[#1A3D3D] tracking-tight mb-2">Actividad de la Cartilla</h1>
          <p className="text-[#666666] text-[15px] font-medium max-w-2xl">
            Quién contacta a los perfiles y qué se busca. Es anónimo: «sin sesión» es alguien que no inició sesión, casi seguro un tutor/a.
          </p>
        </div>
        <div className="flex gap-2 items-center">
          <div className="flex gap-1 bg-white border border-gray-100 shadow-sm p-1.5 rounded-2xl">
            {PERIODOS.map((p) => (
              <button key={p.dias} type="button" onClick={() => setDias(p.dias)}
                className={`px-4 py-2 rounded-xl text-[12px] font-bold uppercase tracking-widest transition-all ${dias === p.dias ? 'bg-[#F4F7F7] text-[#1A3D3D] shadow-sm' : 'text-[#666666] hover:text-[#1A3D3D]'}`}>
                {p.label}
              </button>
            ))}
          </div>
          <button aria-busy={cargando} type="button" onClick={() => setRecarga((n) => n + 1)} aria-label="Actualizar" className="p-3 rounded-xl bg-white border border-gray-100 shadow-sm text-[#1A3D3D] hover:bg-[#F4F7F7]">
            {cargando ? <CirculoCarga className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {cargando && contactos.length === 0 && busquedas.length === 0 ? (
        <div className="flex items-center justify-center py-20 gap-3 text-[#2D6A6A]">
          <CirculoCarga className="w-6 h-6" /> <span className="font-medium">Cargando actividad...</span>
        </div>
      ) : error ? (
        <p className="bg-white rounded-[24px] border border-red-100 p-5 text-[14px] font-medium text-red-600" role="alert">{error}</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <Tarjeta Icono={MousePointerClick} titulo="Contactos" valor={contactos.length} ayuda={`A ${resumen.perfilesContactados} perfiles distintos`} />
            <Tarjeta Icono={UserX} titulo="Sin sesión" valor={resumen.sinSesion} ayuda="Probables tutores/as" />
            <Tarjeta Icono={Search} titulo="Búsquedas" valor={busquedas.length} ayuda="Con algún filtro o texto" />
            <Tarjeta Icono={SearchX} titulo="Sin resultados" valor={busquedas.filter((b) => b.resultados === 0).length} ayuda="Búsquedas que no encontraron nada" />
          </div>

          <div className="bg-[#2D6A6A]/10 rounded-[24px] border-2 border-[#2D6A6A] p-6 flex flex-wrap items-center gap-x-8 gap-y-3">
            <div>
              <div className="flex items-center gap-2 text-[#1A3D3D] mb-2">
                <Video className="w-5 h-5" />
                <h2 className="text-[13px] font-bold uppercase tracking-widest">Consulta virtual</h2>
              </div>
              <p className="text-[#1A3D3D] text-[32px] font-black font-['Montserrat'] leading-none">{resumen.virtual.total}</p>
              <p className="text-[#666666] text-[13px] font-medium mt-2">Búsquedas que la pidieron</p>
            </div>
            <ul className="text-[14px] text-[#1A3D3D] font-medium space-y-1">
              <li>Con el filtro: <strong>{resumen.virtual.conFiltro}</strong></li>
              <li>Escrita en el buscador: <strong>{resumen.virtual.escrita}</strong></li>
              <li>Sin resultados: <strong>{resumen.virtual.sinResultados}</strong></li>
              <li>Sin sesión: <strong>{resumen.virtual.sinSesion}</strong></li>
            </ul>
          </div>

          <h2 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[18px] mb-3 mt-8">Quién entra y cómo recorre la Cartilla</h2>
          <div className="grid lg:grid-cols-2 gap-4">
            <CelularVsCompu pasos={pasos} busquedas={busquedas} contactos={contactos} />
            <Embudo pasos={pasos} llegoAlTope={pasos.length >= MAXIMO} />
          </div>

          <h2 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[18px] mb-3 mt-10">Contactos a los perfiles</h2>
          <div className="grid lg:grid-cols-2 gap-4 mb-4">
            {resumen.porTipo.map((t) => (
              <div key={t.id} className="space-y-4">
                <Tarjeta Icono={Eye} titulo={`Aperturas de ${t.titulo.toLowerCase()}`} valor={aperturas ? `${t.aperturas}${aperturas.length >= MAXIMO ? '+' : ''}` : '—'} ayuda={aperturas ? `De ${t.perfilesAbiertos} ${t.perfilesAbiertos === 1 ? 'perfil distinto' : 'perfiles distintos'}` : 'Falta pegar la regla nueva en Firebase'} />
                <Ranking titulo={`Perfiles más vistos (${t.titulo.toLowerCase()})`} filas={t.topVistos} vacio="Sin aperturas en este período." />
                <Tarjeta Icono={MousePointerClick} titulo={`Contactos a ${t.titulo.toLowerCase()}`} valor={t.total} ayuda={`A ${t.perfiles} ${t.perfiles === 1 ? 'perfil distinto' : 'perfiles distintos'}`} />
                <Ranking titulo={`${t.titulo} más contactad${t.id === 'clinica' ? 'as' : 'os'}`} filas={t.top} vacio="Sin contactos en este período." />
                <Ranking titulo={`Cómo contactan a ${t.titulo.toLowerCase()}`} filas={t.porCanal} />
              </div>
            ))}
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            <Ranking titulo="Por canal" filas={resumen.porCanal} />
            <Ranking titulo="De dónde venían" filas={resumen.porOrigen} />
          </div>

          <h2 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[18px] mb-3 mt-10">Qué se busca en la Cartilla</h2>
          <div className="grid lg:grid-cols-2 gap-4">
            <Ranking titulo="Especialidades" filas={resumen.especialidades} />
            <Ranking titulo="Zonas" filas={resumen.zonas} />
            <Ranking titulo="Texto escrito en el buscador" filas={resumen.textos} />
            <Ranking titulo="Otros filtros" filas={resumen.extras} />
          </div>

          <div className="mt-4"><HuecosCartilla huecos={resumen.huecos} /></div>

          <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6 mt-4">
            <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[16px] mb-1">Búsquedas sin resultados</h3>
            <p className="text-[13px] text-[#666666] mb-4">Lo que alguien buscó y no encontró: muestra dónde faltan profesionales.</p>
            {resumen.sinResultados.length === 0 ? (
              <p className="text-[14px] text-[#666666]">Ninguna en este período.</p>
            ) : (
              <ul className="divide-y divide-gray-50">
                {resumen.sinResultados.map((b, i) => (
                  <li key={i} className="py-2.5 flex justify-between gap-4 text-[14px]">
                    <span className="text-[#1A3D3D] font-medium">{describir(b)}</span>
                    <span className="text-[#666666] shrink-0">{b.fecha?.toDate ? b.fecha.toDate().toLocaleDateString('es-AR') : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <h2 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[18px] mb-3 mt-10">Para compartir con Marketing</h2>
          <ResumenParaRedes texto={textoRedes} />
        </>
      )}
    </div>
  );
}
