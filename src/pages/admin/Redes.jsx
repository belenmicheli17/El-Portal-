// Redes: fotos y videos para compartir a mano (historias de Instagram, estados, etc.).
// Los trae solos la función revisarRedes desde la carpeta de Drive "El Portal · Redes para compartir".
// 10 minutos antes del horario llega un aviso al celu; 24 horas después se borran solos.
import React, { useCallback, useEffect, useState } from 'react';
import { collection, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { refrescarParaHacer } from '../../utils/paraHacer';
import { ref, getDownloadURL } from 'firebase/storage';
import { Share2, Download, Check, Clock, FolderOpen, ChevronDown, ImageOff, Copy } from 'lucide-react';
import { db, storage } from '../../firebase';
import CirculoCarga from '../../components/CirculoCarga';
import { VisorAmpliado } from '../../components/FotoAmpliable';

const CARPETA_DRIVE = 'https://drive.google.com/drive/folders/1ydUOhdR9634djW78_BxI4N2hB6LZJzIH';
const DIA = 24 * 60 * 60 * 1000;

const horaCorta = (fecha) => fecha.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
const claveDia = (fecha) => fecha.toLocaleDateString('es-AR');
const nombreDia = (fecha) => {
  const hoy = new Date();
  const manana = new Date(hoy.getTime() + DIA);
  if (claveDia(fecha) === claveDia(hoy)) return 'Hoy';
  if (claveDia(fecha) === claveDia(manana)) return 'Mañana';
  return fecha.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
};

// Links dentro del texto de las indicaciones (para poder copiarlos de a uno)
const PATRON_LINK = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?¡¿"'])/g;

// Indicaciones de Marketing para una pieza (vienen de un Google Doc «… INDICACIONES …» de la carpeta).
// Desplegable con el texto, un «Copiar» al lado de cada link y «Copiar todo».
function Indicaciones({ texto }) {
  const [abierto, setAbierto] = useState(false);
  const [copiado, setCopiado] = useState(''); // qué se copió último ('todo' o el link)

  const copiar = async (que, contenido) => {
    try {
      await navigator.clipboard.writeText(contenido);
      setCopiado(que);
      setTimeout(() => setCopiado((actual) => (actual === que ? '' : actual)), 2000);
    } catch {
      setCopiado('');
    }
  };

  const botonCopiar = (que, contenido, etiqueta) => (
    <button type="button" onClick={() => copiar(que, contenido)}
      className="inline-flex items-center gap-1 align-middle ml-2 min-h-[44px] rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[15px] font-semibold text-[#2D6A6A] hover:border-[#2D6A6A] transition-colors">
      {copiado === que ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copiado === que ? 'Copiado' : etiqueta}
    </button>
  );

  return (
    <div className="bg-[#F4F7F7] rounded-2xl mb-4">
      <button type="button" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto}
        className="w-full flex items-center justify-between gap-2 px-4 py-3 text-[15px] font-semibold text-[#1A3D3D]">
        Indicaciones
        <ChevronDown className={`w-4 h-4 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>
      {abierto && (
        <div className="px-4 pb-4">
          {/* El texto respeta los renglones del Doc; cada link es tocable y tiene su «Copiar» */}
          <p className="whitespace-pre-wrap break-words text-[16px] leading-relaxed text-[#1A3D3D]">
            {texto.split(PATRON_LINK).map((parte, i) => (i % 2 === 1 ? (
              <span key={i}>
                <a href={parte} target="_blank" rel="noreferrer" className="text-[#2D6A6A] underline break-all">{parte}</a>
                {botonCopiar(`link-${i}`, parte, 'Copiar')}
              </span>
            ) : <span key={i}>{parte}</span>))}
          </p>
          <div className="mt-3">{botonCopiar('todo', texto, 'Copiar todo')}</div>
        </div>
      )}
    </div>
  );
}

// Una publicación: sus archivos y el botón para compartirlos
// onUrl: le avisa a la página la dirección de cada archivo; onAmpliar: abre el visor en grande
// (el visor es de toda la página, para poder pasar de una pieza a otra entre publicaciones)
function Publicacion({ pub, onUrl, onAmpliar, esProxima = false }) {
  const [urls, setUrls] = useState({}); // ruta → dirección del archivo
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState('');
  const fecha = pub.fechaHora.toDate();
  const yaEsHora = Date.now() >= fecha.getTime() - 10 * 60 * 1000;

  useEffect(() => {
    let cancelado = false;
    (pub.archivos || []).forEach((a) => {
      getDownloadURL(ref(storage, a.ruta))
        .then((url) => {
          if (cancelado) return;
          setUrls((prev) => ({ ...prev, [a.ruta]: url }));
          onUrl?.(a.ruta, url);
        })
        .catch(() => { /* si no carga una, se muestra el ícono de imagen rota */ });
    });
    return () => { cancelado = true; };
    // onUrl viene de la página y no cambia: no hace falta repetir la carga si cambia
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pub.archivos]);

  const listos = (pub.archivos || []).every((a) => urls[a.ruta]);
  // Los archivos se preparan apenas cargan (no al tocar el botón): el iPhone solo abre el menú
  // de compartir si sale enseguida del toque, sin esperar descargas en el medio.
  const [archivos, setArchivos] = useState(null);
  useEffect(() => {
    if (!listos) return;
    let cancelado = false;
    Promise.all((pub.archivos || []).map(async (a) => {
      const contenido = await (await fetch(urls[a.ruta])).blob();
      return new File([contenido], a.ruta.split('/').pop(), { type: a.tipo || contenido.type });
    }))
      .then((lista) => { if (!cancelado) setArchivos(lista); })
      .catch(() => { if (!cancelado) setError('No se pudieron preparar los archivos. Recargá la página.'); });
    return () => { cancelado = true; };
  }, [listos, urls, pub.archivos]);

  const compartir = async () => {
    if (!archivos) return;
    setError('');
    try {
      if (navigator.canShare && navigator.canShare({ files: archivos })) {
        // Abre el menú del celu: ahí se elige Instagram → Historia
        setTrabajando(true);
        await navigator.share({ files: archivos });
      } else {
        // En la compu no se puede compartir directo: se descargan
        archivos.forEach((archivo) => {
          const enlace = document.createElement('a');
          enlace.href = URL.createObjectURL(archivo);
          enlace.download = archivo.name;
          enlace.click();
          setTimeout(() => URL.revokeObjectURL(enlace.href), 5000);
        });
      }
    } catch (e) {
      // Si cerró el menú de compartir no es un error
      if (e?.name !== 'AbortError') setError('No se pudo abrir el menú de compartir. Probá de nuevo.');
    } finally {
      setTrabajando(false);
    }
  };

  // Después de marcar, el numerito del menú se vuelve a contar
  const marcarCompartida = () => updateDoc(doc(db, 'redes', pub.id), { compartida: !pub.compartida })
    .then(() => refrescarParaHacer())
    .catch(() => {
      setError('No se pudo guardar. Probá de nuevo.');
    });

  return (
    // Caja propia de cada publicación (van de a dos columnas desde tablet; en celu una por renglón)
    <div className={`bg-white rounded-[24px] border shadow-sm p-4 ${pub.compartida ? 'border-gray-100 opacity-70' : yaEsHora ? 'border-[#2D6A6A]' : 'border-gray-100'}`}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <p className="text-[15px] font-bold text-[#2D6A6A]">{pub.redNombre || 'Historia de Instagram'}</p>
          <p className="flex items-center gap-1.5 text-[#1A3D3D] font-['Montserrat'] font-bold text-[18px] mt-0.5">
            <Clock className="w-4 h-4" /> {horaCorta(fecha)}
          </p>
          {pub.nota && <p className="text-[15px] text-[#666666] mt-1">{pub.nota}</p>}
        </div>
        {/* Marca de la próxima a subir */}
        {esProxima && !pub.compartida && (
          <span className="shrink-0 inline-flex items-center gap-1 text-[14px] font-bold text-white bg-[#2D6A6A] rounded-full px-2.5 py-1">
            <Clock className="w-3.5 h-3.5" /> Próxima
          </span>
        )}
        {pub.compartida && (
          <span className="shrink-0 inline-flex items-center gap-1 text-[14px] font-bold text-[#2D6A6A] bg-[#F4F7F7] rounded-full px-2.5 py-1">
            <Check className="w-3.5 h-3.5" /> Compartida
          </span>
        )}
      </div>

      {/* Miniaturas chicas en fila (pasan de renglón si no entran); tocarlas abre el visor grande */}
      <div className="flex flex-wrap gap-2 mb-4">
        {(pub.archivos || []).map((a) => (
          <div key={a.ruta} className="shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden bg-[#F4F7F7] flex items-center justify-center">
            {!urls[a.ruta] ? (
              <ImageOff className="w-5 h-5 text-gray-300" />
            ) : (
              // Tocar la miniatura la abre en grande (los videos se reproducen con controles)
              <button
                type="button"
                onClick={() => onAmpliar?.(a.ruta)}
                aria-label={`Ver en grande: ${a.nombre || 'archivo para compartir'}`}
                className="w-full h-full cursor-zoom-in focus:outline-none focus-visible:ring-4 focus-visible:ring-[#4DB6AC]/50"
              >
                {(a.tipo || '').startsWith('video/') ? (
                  <video src={urls[a.ruta]} className="w-full h-full object-cover pointer-events-none" muted playsInline />
                ) : (
                  <img src={urls[a.ruta]} alt={a.nombre || 'Archivo para compartir'} className="w-full h-full object-cover" />
                )}
              </button>
            )}
          </div>
        ))}
      </div>

      {pub.indicaciones && <Indicaciones texto={pub.indicaciones} />}

      {error && <p className="text-[15px] font-semibold text-red-600 mb-2" role="alert">{error}</p>}

      {/* Botones compactos, uno arriba del otro (44px de alto para tocarlos cómodo) */}
      <div className="flex flex-col gap-2">
        <button type="button" onClick={compartir} disabled={!archivos || trabajando} aria-busy={trabajando}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-[#2D6A6A] text-white font-bold rounded-xl px-3 py-2 text-[15px] hover:bg-[#1A3D3D] transition-colors disabled:opacity-60">
          {trabajando || !archivos ? <CirculoCarga className="w-4 h-4" /> : typeof navigator !== 'undefined' && navigator.canShare ? <Share2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
          {(pub.archivos || []).length > 1 ? `Compartir las ${pub.archivos.length}` : 'Compartir'}
        </button>
        <button type="button" onClick={marcarCompartida}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 border border-gray-200 text-[#1A3D3D] font-semibold rounded-xl px-3 py-2 text-[15px] hover:border-[#2D6A6A] transition-colors">
          <Check className="w-4 h-4" /> {pub.compartida ? 'Desmarcar' : 'Ya la compartí'}
        </button>
      </div>
    </div>
  );
}

// Cómo salió la última revisión de Drive (lo guarda la función revisarRedes en redes/_estado).
// Si no puede leer la carpeta, o hace rato que no revisa, lo decimos claro en vez de quedar vacío.
// "ahora" viene de afuera (la hora en que llegaron los datos), para no leer el reloj mientras se dibuja
function AvisoDrive({ estado, ahora }) {
  const revisado = estado?.revisadoEn?.toDate ? estado.revisadoEn.toDate() : null;
  const minutos = revisado ? Math.round((ahora - revisado.getTime()) / 60000) : null;
  let titulo = '';
  let texto = '';
  if (!estado) {
    titulo = 'Todavía no se pudo revisar la carpeta de Drive.';
    texto = 'La revisión automática (función «revisarRedes») nunca dejó registro: puede que no esté subida o que todavía no haya corrido. Corre cada 5 minutos.';
  } else if (estado.ok === false) {
    titulo = 'No se pudo leer la carpeta de Drive.';
    texto = estado.error || 'Error desconocido.';
  } else if (minutos !== null && minutos > 20) {
    titulo = 'Hace rato que no se revisa la carpeta de Drive.';
    texto = `La última revisión fue hace ${minutos >= 120 ? `${Math.round(minutos / 60)} horas` : `${minutos} minutos`}. Debería ser cada 5 minutos: puede que la función «revisarRedes» se haya frenado.`;
  }
  const ignorados = estado?.ok ? (estado.ignorados || []) : [];
  if (!titulo && ignorados.length === 0) return null;
  // Archivos con problemas: una sola línea plegable, para que no empuje las publicaciones hacia abajo
  const listaProblemas = ignorados.length > 0 && (
    <details className={`${titulo ? 'mt-2' : 'rounded-2xl px-4 py-2.5 mb-4 bg-[#F4F7F7] text-[#1A3D3D]'} text-[15px]`}>
      <summary className="cursor-pointer font-semibold min-h-[28px]">
        {ignorados.length} {ignorados.length === 1 ? 'archivo con problemas' : 'archivos con problemas'}
      </summary>
      <ul className="mt-2 space-y-1">
        {ignorados.map((a, i) => <li key={`${a.nombre}-${i}`}><span className="font-mono text-[13px] break-all">{a.nombre}</span> — {a.motivo}</li>)}
      </ul>
    </details>
  );
  if (!titulo) return listaProblemas;
  return (
    <div className="rounded-2xl px-4 py-3 mb-4 text-[15px] bg-red-50 text-red-700" role="alert">
      <p className="font-bold">{titulo}</p>
      {texto && <p className="mt-1">{texto}</p>}
      {estado?.ok === false && estado.detalle && <p className="mt-1 font-mono text-[12px] break-all opacity-80">{estado.detalle}</p>}
      {listaProblemas}
    </div>
  );
}

export default function Redes() {
  const [publicaciones, setPublicaciones] = useState(null);
  // Visor en grande: qué archivo se ve (su ruta) y la dirección de cada archivo que ya cargó
  const [ampliado, setAmpliado] = useState(null);
  const [urlsTodas, setUrlsTodas] = useState({});
  const guardarUrl = useCallback((ruta, url) => setUrlsTodas((prev) => (prev[ruta] === url ? prev : { ...prev, [ruta]: url })), []);
  const [estadoDrive, setEstadoDrive] = useState(undefined); // undefined = cargando, null = nunca revisó
  const [leidoEn, setLeidoEn] = useState(0); // cuándo llegaron los datos (para calcular "hace cuánto")
  const [error, setError] = useState('');

  // Se actualiza sola cuando la función trae algo nuevo de Drive
  useEffect(() => onSnapshot(collection(db, 'redes'), (snap) => {
    const ahora = Date.now();
    const estado = snap.docs.find((d) => d.id === '_estado');
    setEstadoDrive(estado ? estado.data() : null);
    setLeidoEn(ahora);
    setPublicaciones(snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((p) => p.fechaHora && p.fechaHora.toMillis() + DIA > ahora)
      .sort((a, b) => a.fechaHora.toMillis() - b.fechaHora.toMillis()));
  }, (e) => {
    console.error('Error cargando redes:', e);
    // Si falla acá, casi siempre es que las reglas de Firestore de "redes" no están publicadas
    setError(e?.code === 'permission-denied'
      ? 'No se pudieron cargar las publicaciones: Firebase no da permiso para leer «redes». Revisá que las reglas de Firestore estén publicadas.'
      : 'No se pudieron cargar las publicaciones.');
    setPublicaciones([]);
  }), []);

  // Agrupadas por día
  const porDia = [];
  (publicaciones || []).forEach((p) => {
    const dia = nombreDia(p.fechaHora.toDate());
    const grupo = porDia.find((g) => g.dia === dia);
    if (grupo) grupo.lista.push(p); else porDia.push({ dia, lista: [p] });
  });

  // La próxima a subir: la primera sin marcar como compartida cuyo horario todavía no pasó hace más de 1 hora
  const idProxima = (publicaciones || []).find((p) => !p.compartida && p.fechaHora.toMillis() > leidoEn - 60 * 60 * 1000)?.id;

  // Todas las piezas que ya cargaron, en el orden de la página (para pasar de una a otra en el visor)
  const piezas = porDia.flatMap((g) => g.lista.flatMap((p) => (p.archivos || [])
    .filter((a) => urlsTodas[a.ruta])
    .map((a) => ({
      ...a,
      src: urlsTodas[a.ruta],
      detalle: `${g.dia} ${horaCorta(p.fechaHora.toDate())} · ${p.redNombre || 'Historia de Instagram'}`
    }))));
  const posicion = piezas.findIndex((a) => a.ruta === ampliado);
  const actual = posicion >= 0 ? piezas[posicion] : null;
  const irA = (paso) => {
    if (piezas.length < 2) return;
    setAmpliado(piezas[(posicion + paso + piezas.length) % piezas.length].ruta);
  };

  return (
    // En pantallas anchas entra más (3 columnas de cajas)
    <div className="max-w-3xl xl:max-w-6xl">
      {/* Título y botón de la carpeta en la misma línea */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[24px]">Redes</h1>
        <a href={CARPETA_DRIVE} target="_blank" rel="noreferrer"
          className="shrink-0 min-h-[44px] inline-flex items-center gap-2 border border-gray-200 bg-white text-[#1A3D3D] font-semibold rounded-xl px-4 py-2 text-[15px] hover:border-[#2D6A6A] transition-colors">
          <FolderOpen className="w-4 h-4" /> Carpeta de Drive
        </a>
      </div>

      {error && <p className="text-[13px] font-semibold text-red-600 mb-4" role="alert">{error}</p>}
      {!error && estadoDrive !== undefined && <AvisoDrive estado={estadoDrive} ahora={leidoEn} />}

      {publicaciones === null ? (
        <div className="flex justify-center py-16"><CirculoCarga className="w-10 h-10" /></div>
      ) : porDia.length === 0 ? (
        <p className="text-[14px] text-[#666666] bg-white rounded-[24px] border border-gray-100 p-6">No hay nada para compartir por ahora.</p>
      ) : (
        <div className="space-y-6">
          {porDia.map((g) => (
            <section key={g.dia}>
              <h2 className="text-[15px] font-bold uppercase tracking-widest text-[#666666] mb-2 first-letter:uppercase">{g.dia}</h2>
              {/* Una caja por publicación: 1 columna en celu (en 360px dos quedaban muy apretadas), 2 desde tablet, 3 en pantallas anchas */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
                {g.lista.map((p) => <Publicacion key={p.id} pub={p} onUrl={guardarUrl} onAmpliar={setAmpliado} esProxima={p.id === idProxima} />)}
              </div>
            </section>
          ))}
        </div>
      )}
      {actual && (
        <VisorAmpliado
          key="visor-redes"
          src={actual.src}
          alt={actual.nombre || 'Archivo para compartir'}
          esVideo={(actual.tipo || '').startsWith('video/')}
          onCerrar={() => setAmpliado(null)}
          posicion={piezas.length > 1 ? `${posicion + 1} de ${piezas.length}` : ''}
          detalle={actual.detalle}
          onAnterior={piezas.length > 1 ? () => irA(-1) : undefined}
          onSiguiente={piezas.length > 1 ? () => irA(1) : undefined}
        />
      )}
    </div>
  );
}
