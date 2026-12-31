// Redes: fotos y videos para compartir a mano (historias de Instagram, estados, etc.).
// Los trae solos la función revisarRedes desde la carpeta de Drive "El Portal · Redes para compartir".
// 10 minutos antes del horario llega un aviso al celu; 24 horas después se borran solos.
import React, { useCallback, useEffect, useState } from 'react';
import { collection, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { refrescarParaHacer } from '../../utils/paraHacer';
import { ref, getDownloadURL } from 'firebase/storage';
import { httpsCallable } from 'firebase/functions';
import { Share2, Download, Check, Clock, FolderOpen, ChevronDown, ImageOff, Copy } from 'lucide-react';
import { db, storage, functions } from '../../firebase';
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
function Indicaciones({ texto, abiertoAlEmpezar = false }) {
  const [abierto, setAbierto] = useState(abiertoAlEmpezar);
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

// Un momento de publicación (misma fecha y hora): todas sus piezas juntas, aunque sean de redes distintas.
// Cada pieza tiene sus redes como etiquetas y su botón para compartir/descargar; abajo las indicaciones
// y «Ya la subí». onUrl: le avisa a la página la dirección de cada archivo; onAmpliar: abre el visor grande.
function Momento({ m, onUrl, onAmpliar, esProxima = false }) {
  const [urls, setUrls] = useState({}); // ruta → dirección del archivo
  const [listos, setListos] = useState({}); // ruta → archivo ya preparado para compartir
  const [trabajando, setTrabajando] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const yaEsHora = Date.now() >= m.fechaHora.toMillis() - 10 * 60 * 1000;
  const rutas = m.archivos.map((a) => a.ruta).join('|');

  // Dirección de cada archivo y, apenas carga, el archivo listo: el iPhone solo abre el menú
  // de compartir si sale enseguida del toque, sin esperar descargas en el medio
  useEffect(() => {
    let cancelado = false;
    m.archivos.forEach((a) => {
      getDownloadURL(ref(storage, a.ruta))
        .then(async (url) => {
          if (cancelado) return;
          setUrls((prev) => ({ ...prev, [a.ruta]: url }));
          onUrl?.(a.ruta, url);
          const contenido = await (await fetch(url)).blob();
          if (!cancelado) setListos((prev) => ({ ...prev, [a.ruta]: new File([contenido], a.ruta.split('/').pop(), { type: a.tipo || contenido.type }) }));
        })
        .catch(() => { /* si no carga una, se muestra el ícono de imagen rota */ });
    });
    return () => { cancelado = true; };
    // onUrl viene de la página y no cambia; alcanza con repetir si cambian los archivos
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rutas]);

  const compartir = async (a) => {
    const archivo = listos[a.ruta];
    if (!archivo) return;
    setError('');
    try {
      if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
        // Abre el menú del celu: ahí se elige Instagram → Historia, WhatsApp → Estado, etc.
        setTrabajando(a.ruta);
        await navigator.share({ files: [archivo] });
      } else {
        // En la compu no se puede compartir directo: se descarga
        const enlace = document.createElement('a');
        enlace.href = URL.createObjectURL(archivo);
        enlace.download = archivo.name;
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(enlace.href), 5000);
      }
    } catch (e) {
      // Si cerró el menú de compartir no es un error
      if (e?.name !== 'AbortError') setError('No se pudo abrir el menú de compartir. Probá de nuevo.');
    } finally {
      setTrabajando('');
    }
  };

  // «Ya la subí» / «Deshacer»: se marca en todos los documentos del momento (las reglas solo dejan cambiar «compartida»).
  // Después de marcar, el numerito del menú se vuelve a contar.
  const marcarSubida = async (valor) => {
    setGuardando(true);
    setError('');
    try {
      await Promise.all(m.ids.map((id) => updateDoc(doc(db, 'redes', id), { compartida: valor })));
      refrescarParaHacer();
    } catch {
      setError('No se pudo guardar. Probá de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const puedeCompartir = typeof navigator !== 'undefined' && navigator.canShare;

  return (
    // Caja propia de cada momento (1 columna en celu, 2 en tablet, 3 en pantallas anchas)
    <div className={`bg-white rounded-[24px] border shadow-sm p-4 ${m.subida ? 'border-gray-100' : yaEsHora || esProxima ? 'border-[#2D6A6A]' : 'border-gray-100'}`}>
      {/* Arriba: hora y tema */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[#1A3D3D] font-['Montserrat'] font-bold text-[18px]">
            <Clock className="w-4 h-4" /> {horaCorta(m.fechaHora.toDate())}
          </p>
          {m.tema && <p className="text-[15px] text-[#666666] mt-0.5 break-words">{m.tema}</p>}
        </div>
        {esProxima && !m.subida && (
          <span className="shrink-0 inline-flex items-center gap-1 text-[15px] md:text-[14px] font-bold text-white bg-[#2D6A6A] rounded-full px-2.5 py-1">
            <Clock className="w-3.5 h-3.5" /> Próxima
          </span>
        )}
        {m.subida && (
          <span className="shrink-0 inline-flex items-center gap-1 text-[15px] md:text-[14px] font-bold text-[#2D6A6A] bg-[#F4F7F7] rounded-full px-2.5 py-1">
            <Check className="w-3.5 h-3.5" /> Subida
          </span>
        )}
      </div>

      {/* Cada pieza: número (si hay varias), miniatura, sus redes y su botón */}
      <ol className="space-y-3 mb-3">
        {m.archivos.map((a, i) => (
          <li key={a.ruta} className="flex items-start gap-3">
            {m.archivos.length > 1 && <span className="shrink-0 w-6 pt-1 text-[15px] font-bold text-[#666666]">{i + 1}.</span>}
            <div className="shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden bg-[#F4F7F7] flex items-center justify-center">
              {!urls[a.ruta] ? (
                <ImageOff className="w-5 h-5 text-gray-300" />
              ) : (
                // Tocar la miniatura la abre en grande (los videos se reproducen con controles)
                <button type="button" onClick={() => onAmpliar?.(a.ruta)} aria-label={`Ver en grande: ${a.nombre || 'archivo para compartir'}`}
                  className="w-full h-full cursor-zoom-in focus:outline-none focus-visible:ring-4 focus-visible:ring-[#4DB6AC]/50">
                  {(a.tipo || '').startsWith('video/') ? (
                    <video src={urls[a.ruta]} className="w-full h-full object-cover pointer-events-none" muted playsInline />
                  ) : (
                    <img src={urls[a.ruta]} alt={a.nombre || 'Archivo para compartir'} className="w-full h-full object-cover" />
                  )}
                </button>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap gap-1.5 mb-2">
                {a.redesNombres.map((r) => (
                  <span key={r} className="text-[15px] md:text-[14px] font-bold text-[#2D6A6A] bg-[#F4F7F7] rounded-full px-2.5 py-0.5">{r}</span>
                ))}
              </div>
              <button type="button" onClick={() => compartir(a)} disabled={!listos[a.ruta] || trabajando === a.ruta} aria-busy={trabajando === a.ruta}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-[#2D6A6A] text-white font-bold rounded-xl px-3 py-2 text-[15px] hover:bg-[#1A3D3D] transition-colors disabled:opacity-60">
                {trabajando === a.ruta || !listos[a.ruta] ? <CirculoCarga className="w-4 h-4" /> : puedeCompartir ? <Share2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                {puedeCompartir ? 'Compartir' : 'Descargar'}
              </button>
            </div>
          </li>
        ))}
      </ol>

      {/* Indicaciones a la vista (plegadas solo si son largas) */}
      {m.indicaciones && <Indicaciones texto={m.indicaciones} abiertoAlEmpezar={m.indicaciones.length <= 400} />}

      {error && <p className="text-[15px] font-semibold text-red-600 mb-2" role="alert">{error}</p>}

      <button type="button" onClick={() => marcarSubida(!m.subida)} disabled={guardando} aria-busy={guardando}
        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 border border-gray-200 text-[#1A3D3D] font-semibold rounded-xl px-3 py-2 text-[15px] hover:border-[#2D6A6A] transition-colors disabled:opacity-60">
        {guardando ? <CirculoCarga className="w-4 h-4" /> : <Check className="w-4 h-4" />} {m.subida ? 'Deshacer (no la subí)' : 'Ya la subí'}
      </button>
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
        {ignorados.map((a, i) => <li key={`${a.nombre}-${i}`}><span className="font-mono text-[15px] md:text-[13px] break-all">{a.nombre}</span> — {a.motivo}</li>)}
      </ul>
    </details>
  );
  if (!titulo) return listaProblemas;
  return (
    <div className="rounded-2xl px-4 py-3 mb-4 text-[15px] bg-red-50 text-red-700" role="alert">
      <p className="font-bold">{titulo}</p>
      {texto && <p className="mt-1">{texto}</p>}
      {estado?.ok === false && estado.detalle && <p className="mt-1 font-mono text-[15px] md:text-[12px] break-all opacity-80">{estado.detalle}</p>}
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

  // Al abrir o refrescar la página se revisa la carpeta de Drive en el momento
  useEffect(() => {
    httpsCallable(functions, 'actualizarRedes')()
      .catch((e) => console.error('No se pudo revisar Drive ahora:', e));
  }, []);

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

  // Un momento = misma fecha y hora (las publicaciones viejas estaban separadas por red: «fecha_hora_red»;
  // se juntan igual por los primeros 15 caracteres, «AAAA-MM-DD_HHMM»)
  const momentos = [];
  (publicaciones || []).forEach((p) => {
    const clave = p.id.slice(0, 15);
    let m = momentos.find((x) => x.clave === clave);
    if (!m) { m = { clave, fechaHora: p.fechaHora, ids: [], archivos: [], tema: '', indicaciones: '', subida: true }; momentos.push(m); }
    m.ids.push(p.id);
    if (!p.compartida) m.subida = false;
    if (!m.tema && p.nota) m.tema = p.nota;
    if (!m.indicaciones && p.indicaciones) m.indicaciones = p.indicaciones;
    (p.archivos || []).forEach((a) => {
      if (m.archivos.some((x) => x.ruta === a.ruta)) return;
      m.archivos.push({ ...a, redesNombres: a.redesNombres?.length ? a.redesNombres : [p.redNombre || 'Historia de Instagram'] });
    });
  });
  // Piezas numeradas en orden por nombre
  momentos.forEach((m) => m.archivos.sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es', { numeric: true })));

  // Pendientes agrupadas por día; las ya subidas van aparte, al final
  const pendientes = momentos.filter((m) => !m.subida);
  const subidas = momentos.filter((m) => m.subida);
  const porDia = [];
  pendientes.forEach((m) => {
    const dia = nombreDia(m.fechaHora.toDate());
    const grupo = porDia.find((g) => g.dia === dia);
    if (grupo) grupo.lista.push(m); else porDia.push({ dia, lista: [m] });
  });

  // La próxima a subir: la primera pendiente cuyo horario no pasó hace más de 1 hora
  const claveProxima = pendientes.find((m) => m.fechaHora.toMillis() > leidoEn - 60 * 60 * 1000)?.clave;

  // Todas las piezas que ya cargaron, en el orden de la página (para pasar de una a otra en el visor)
  const piezas = [...pendientes, ...subidas].flatMap((m) => m.archivos
    .filter((a) => urlsTodas[a.ruta])
    .map((a) => ({
      ...a,
      src: urlsTodas[a.ruta],
      detalle: `${nombreDia(m.fechaHora.toDate())} ${horaCorta(m.fechaHora.toDate())} · ${a.redesNombres.join(' + ')}`
    })));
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

      {error && <p className="text-[15px] md:text-[13px] font-semibold text-red-600 mb-4" role="alert">{error}</p>}
      {!error && estadoDrive !== undefined && <AvisoDrive estado={estadoDrive} ahora={leidoEn} />}

      {publicaciones === null ? (
        <div className="flex justify-center py-16"><CirculoCarga className="w-10 h-10" /></div>
      ) : momentos.length === 0 ? (
        <p className="text-[15px] text-[#666666] bg-white rounded-[24px] border border-gray-100 p-6">No hay nada para compartir por ahora.</p>
      ) : (
        <div className="space-y-6">
          {porDia.map((g) => (
            <section key={g.dia}>
              <h2 className="text-[15px] font-bold uppercase tracking-widest text-[#666666] mb-2 first-letter:uppercase">{g.dia}</h2>
              {/* Una caja por publicación: 1 columna en celu (en 360px dos quedaban muy apretadas), 2 desde tablet, 3 en pantallas anchas */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
                {g.lista.map((m) => <Momento key={m.clave} m={m} onUrl={guardarUrl} onAmpliar={setAmpliado} esProxima={m.clave === claveProxima} />)}
              </div>
            </section>
          ))}
          {porDia.length === 0 && <p className="text-[15px] text-[#666666] bg-white rounded-[24px] border border-gray-100 p-6">Ya subiste todo.</p>}

          {/* Ya subidas: plegadas al final (cada una con «Deshacer») */}
          {subidas.length > 0 && (
            <details className="bg-[#F4F7F7] rounded-2xl px-4 py-3">
              <summary className="cursor-pointer text-[15px] font-bold text-[#1A3D3D] min-h-[28px]">Ya subidas · {subidas.length}</summary>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 items-start mt-3">
                {subidas.map((m) => <Momento key={m.clave} m={m} onUrl={guardarUrl} onAmpliar={setAmpliado} />)}
              </div>
            </details>
          )}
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
