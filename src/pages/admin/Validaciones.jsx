import React, { useState, useEffect } from 'react';
import {
  CheckCircle, XCircle, User, Calendar, Mail, AlertTriangle, Hash, MapPin, FileText, ExternalLink, X, Megaphone, MessageCircle, Image as ImageIcon, GraduationCap
} from 'lucide-react';
import { armarLinkWhatsapp } from '../../utils/whatsapp';
import { armarLinkPerfil } from '../../components/CompartirPerfil';
import PiezaBienvenida, { cargarDatosPieza } from '../../components/PiezaBienvenida';
import { db, storage, auth } from '../../firebase';
import { collection, getDocs, getDoc, getCountFromServer, doc, query, where, writeBatch, serverTimestamp } from 'firebase/firestore';
import { textoComoVolvio } from '../../data/pasosOnboarding';
import { refrescarParaHacer } from '../../utils/paraHacer';
import { ref, getDownloadURL } from 'firebase/storage';
// Dirección del archivo que hace el trabajo pesado de pdf.js (es solo un link, no carga nada)
import { leerContactoProfesional } from '../../utils/contactoPrivado';
import VisorPdf from '../../components/VisorPdf';

import CirculoCarga from '../../components/CirculoCarga';
import { tituloPuesto, linkOferta } from '../../utils/bolsa';


// Motivos frecuentes: al tocarlos se completan solos en el cuadro de texto (después se pueden editar)
const MOTIVOS_RAPIDOS = [
  'No pudimos encontrar tu matrícula en el colegio profesional.',
  'La foto de tu título o carnet no se lee bien. Subila de nuevo con mejor luz.',
  'Los datos que cargaste no coinciden con tu título.'
];

// Cuántos socios vitalicios hay como máximo (cuenta a todos los que ya lo son)
const LIMITE_SOCIOS_VITALICIOS = 75;
// Las primeras 30 clínicas que se aprueben entran como socias vitalicias
const LIMITE_SOCIAS_CLINICAS = 30;

// Convierte la fecha que guarda Firestore en un texto legible
const formatearFecha = (marca) => {
  const fecha = marca?.toDate ? marca.toDate() : null;
  return fecha ? fecha.toLocaleDateString('es-AR') : '—';
};

// Si el mail no salió, armamos un motivo corto con lo que contestó /api/enviar-mail
// (código, mensaje y, si vino de Brevo, su detalle). Así se ve en el panel por qué falló.
const motivoDelFallo = async (respuesta) => {
  const datos = await respuesta.json().catch(() => ({}));
  const partes = [datos.codigo || `error_${respuesta.status}`, datos.error, datos.detalle].filter(Boolean);
  return partes.join(' · ').slice(0, 260);
};

export default function Validaciones() {
  const [pendientes, setPendientes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  const [procesando, setProcesando] = useState(null);
  const [abriendoTitulo, setAbriendoTitulo] = useState(null);
  const [tituloVisor, setTituloVisor] = useState(null);
  const [mailsFallidos, setMailsFallidos] = useState([]);
  const [reenviando, setReenviando] = useState(null);
  // Avisos de WhatsApp pendientes de enviar (uno por cada persona recién aprobada con número)
  const [avisosWp, setAvisosWp] = useState([]);
  // Ofertas que se publicaron al aprobar a quien las cargó (para verlas y compartirlas en redes)
  const [ofertasPublicadas, setOfertasPublicadas] = useState([]);
  // Piezas de bienvenida para redes de quienes recién aprobaste, y la que está abierta ahora
  const [piezasBienvenida, setPiezasBienvenida] = useState([]);
  const [piezaAbierta, setPiezaAbierta] = useState(null);

  // Ventana para escribir el motivo del rechazo: guarda a quién se está rechazando
  const [modalRechazo, setModalRechazo] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [errorModal, setErrorModal] = useState('');

  // ----- Carga: todas las solicitudes de verificación que están pendientes -----
  useEffect(() => {
    const cargarPendientes = async () => {
      // Primero completamos los mails que falten. A quienes ya estaban aprobados no les llegó
      // el aviso, así que aparecen arriba con el botón "Reenviar mail"
      try {
        const token = await auth.currentUser.getIdToken();
        const respuesta = await fetch('/api/enviar-mail', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ tipo: 'completar_mails' })
        });
        if (respuesta.ok) {
          const { completadas = [] } = await respuesta.json();
          setMailsFallidos(completadas.filter((c) => c.estado === 'activo').map((c) => ({
            uid: c.uid,
            nombre: c.nombreCompleto || c.email,
            tipo: 'aprobación',
            motivo: `faltaba el mail en la cuenta; ya se completó (${c.email})`,
            cuerpo: { tipo: 'aprobacion', email: c.email, nombre: c.nombre || c.nombreCompleto, rol: c.rol }
          })));
        }
      } catch (error) {
        console.error('No se pudieron completar los mails:', error);
      }

      try {
        const consulta = query(collection(db, 'verificaciones'), where('estado', '==', 'pendiente'));
        const snap = await getDocs(consulta);

        // Por cada solicitud traemos también los datos de la cuenta (email, link del perfil)
        const lista = await Promise.all(snap.docs.map(async (d) => {
          const verificacion = d.data();
          let usuario = {};
          try {
            const snapUsuario = await getDoc(doc(db, 'usuarios', d.id));
            if (snapUsuario.exists()) usuario = snapUsuario.data();
          } catch (e) {
            console.error('No se pudo leer el usuario', d.id, e);
          }
          return {
            uid: d.id,
            ...verificacion,
            email: usuario.email || '',
            slug: usuario.slug || '',
            nombrePila: usuario.nombre || '',
            comoLlego: verificacion.datosEnviados?.comoLlego || usuario.comoLlego || '',
            // Si había dejado el alta a medias y volvió por un recordatorio
            volvioPor: usuario.volvioPor || '',
            nombre: verificacion.datosEnviados?.nombreCompleto || usuario.nombreCompleto || usuario.nombre || 'Sin nombre'
          };
        }));

        // Las más viejas primero, para que nadie espere de más
        lista.sort((a, b) => (a.enviadoEn?.seconds || 0) - (b.enviadoEn?.seconds || 0));
        setPendientes(lista);
      } catch (error) {
        console.error('Error cargando pendientes:', error);
        setErrorCarga('No pudimos cargar las solicitudes. Revisá tu conexión y recargá la página.');
      } finally {
        setIsLoading(false);
      }
    };
    cargarPendientes();
  }, []);

  // ----- Ver el título: el archivo es privado, así que pedimos un link temporal -----
  const handleVerTitulo = async (req) => {
    if (!req.tituloPath) return;
    setAbriendoTitulo(req.uid);
    try {
      const url = await getDownloadURL(ref(storage, req.tituloPath));
      setTituloVisor({ url, nombre: req.nombre, esPdf: /\.pdf$/i.test(req.tituloPath), esAlumnx: req.tipo === 'alumnx' });
    } catch (error) {
      console.error('Error abriendo el título:', error);
      alert('No pudimos abrir el archivo del título.');
    } finally {
      setAbriendoTitulo(null);
    }
  };

  // ----- Aprobar: todo junto o nada (si algo falla, no queda a medias) -----
  const handleAprobar = async (req) => {
    const esAlumnx = req.tipo === 'alumnx';
    if (!window.confirm(esAlumnx
      ? `¿Aprobar a ${req.nombre}? Va a poder postularse en la Bolsa y su perfil se va a ver con el link.`
      : `¿Aprobar a ${req.nombre}? Su perfil va a quedar visible en la cartilla.`)) return;
    setProcesando(req.uid);
    try {
      // Alumnos/as: sin cupo de socios ni número de fundador; solo se activa la cuenta y el perfil
      if (esAlumnx) {
        const loteAlumnx = writeBatch(db);
        loteAlumnx.update(doc(db, 'verificaciones', req.uid), { estado: 'verificado', motivoRechazo: '', revisadoEn: serverTimestamp() });
        loteAlumnx.update(doc(db, 'usuarios', req.uid), { estado: 'activo' });
        loteAlumnx.set(doc(db, 'alumnos', req.uid), { visible: true }, { merge: true });
        await loteAlumnx.commit();
      } else {
      // ¿Todavía hay lugar entre los primeros socios vitalicios?
      // Profesionales y clínicas tienen cupos separados
      const esClinica = req.tipo === 'clinica';
      const limiteSocios = esClinica ? LIMITE_SOCIAS_CLINICAS : LIMITE_SOCIOS_VITALICIOS;
      const cuentaSocios = await getCountFromServer(query(
        collection(db, 'usuarios'),
        where('socioVitalicio', '==', true),
        where('rol', '==', esClinica ? 'clinica' : 'profesional')
      ));
      const totalSocios = cuentaSocios.data().count;
      const esSocio = totalSocios < limiteSocios;
      // El número de fundador/a es el que sigue en la fila (si ya hay 7, esta persona es la 8)
      const numeroFundador = totalSocios + 1;

      const lote = writeBatch(db);
      lote.update(doc(db, 'verificaciones', req.uid), { estado: 'verificado', motivoRechazo: '', revisadoEn: serverTimestamp() });
      lote.update(doc(db, 'usuarios', req.uid), { estado: 'activo', ...(esSocio ? { socioVitalicio: true } : {}) });
      lote.set(
                doc(db, esClinica ? 'clinicas' : 'profesionales', req.uid),
        { visible: true, ...(esSocio ? { socioVitalicio: true, planActual: 'pro', numeroFundador } : {}) },
        { merge: true }
      );
      await lote.commit();
      }
    } catch (error) {
      console.error('Error aprobando:', error);
      alert('Hubo un error al aprobar. No se cambió nada, probá de nuevo.');
      setProcesando(null);
      return;
    }

    // Bolsa de Trabajo: lo que publicó mientras esperaba la verificación se publica ahora, por 30 días.
    // A las ofertas nuevas les sale el aviso por mail a los profesionales que coinciden.
    try {
      const [ofertasEnEspera, disponible] = await Promise.all([
        getDocs(query(collection(db, 'ofertasEmpleo'), where('creadorId', '==', req.uid), where('estado', '==', 'esperando'))),
        getDoc(doc(db, 'profesionalesDisponibles', req.uid))
      ]);
      const activar = { estado: 'activo', vencimientoMillis: Date.now() + 30 * 24 * 60 * 60 * 1000, publicadaEn: serverTimestamp() };
      const loteBolsa = writeBatch(db);
      ofertasEnEspera.docs.forEach((d) => loteBolsa.update(d.ref, activar));
      const disponibleEnEspera = disponible.exists() && disponible.data().estado === 'esperando';
      if (disponibleEnEspera) loteBolsa.update(disponible.ref, activar);
      if (ofertasEnEspera.size || disponibleEnEspera) await loteBolsa.commit();
      if (ofertasEnEspera.size) {
        setOfertasPublicadas((prev) => [...prev, ...ofertasEnEspera.docs.map((d) => ({ id: d.id, nombre: req.nombre, puesto: tituloPuesto(d.data()) }))]);
      }

      if (ofertasEnEspera.size) {
        const tokenBolsa = await auth.currentUser.getIdToken();
        await Promise.all(ofertasEnEspera.docs.map((d) => fetch('/api/aviso-oferta', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenBolsa}` },
          body: JSON.stringify({ ofertaId: d.id })
        }).catch((e) => console.error('No se pudo pedir el aviso de la oferta', d.id, e))));
      }
    } catch (error) {
      console.error('Error publicando lo que tenía en espera en la Bolsa:', error);
    }

    // Mail de aviso (si falla, la aprobación igual queda hecha)
    try {
      const token = await auth.currentUser.getIdToken();
      const respuesta = await fetch('/api/enviar-mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          tipo: 'aprobacion',
          email: req.email,
          nombre: req.nombrePila || req.nombre,
          rol: req.tipo
        })
      });
      if (!respuesta.ok) throw new Error(await motivoDelFallo(respuesta));
    } catch (error) {
      console.error('Error enviando el mail de aprobación:', error);
      setMailsFallidos((prev) => [...prev, {
        uid: req.uid,
        nombre: req.nombre,
        tipo: 'aprobación',
        motivo: error?.message || 'sin_conexion',
        cuerpo: { tipo: 'aprobacion', email: req.email, nombre: req.nombrePila || req.nombre, rol: req.tipo }
      }]);
    }

    // A los alumnos/as no se les ofrece aviso por WhatsApp (les llega el mail)

    // Aviso por WhatsApp de profesionales y clínicas
    if (!esAlumnx) try {
      const esClin = req.tipo === 'clinica';
      const snapPerfil = await getDoc(doc(db, esClin ? 'clinicas' : 'profesionales', req.uid));
      const perfilAprobado = snapPerfil.exists() ? snapPerfil.data() : {};
      if (!esClin) Object.assign(perfilAprobado, await leerContactoProfesional(req.uid, perfilAprobado, { uid: 'JDiu4lkVyJXeoyZ3eAxuBfvc5bZ2' }));
      const numero = esClin ? perfilAprobado.whatsapp : perfilAprobado.whatsappNum;
      if (numero && req.slug && perfilAprobado.whatsappVisibilidad !== 'nadie') {
        const link = armarLinkPerfil(esClin ? 'clinica' : 'profesional', req.slug);
        const primerNombre = (req.nombrePila || req.nombre || '').split(' ')[0];
        const nombreClinica = perfilAprobado.nombre || req.nombre;
        const texto = esClin
          ? `Hola equipo de ${nombreClinica}! Soy Belén, del Portal Veterinario 🐾 Ya revisé el perfil de ${nombreClinica} y está publicado en la cartilla: ${link}. Para que los encuentren más fácil les recomiendo sumar el link en dos lugares: en su ficha de Google (la que aparece en Maps y en el buscador) y en la bio de su Instagram. Así cualquier tutor o colega ve toda la info al día y los puede contactar desde ahí. Si tienen dudas de cómo hacerlo, escribanme y los ayudo. Gracias por ser parte!`
          : `Hola ${primerNombre}! Soy Belén, del Portal Veterinario 🐾 Ya revisé tu perfil y está publicado en la cartilla: ${link}. Un consejo para que te encuentren más fácil: poné el link en la bio de tu Instagram. Así quien te busca ve todo lo que ofrecés y te puede contactar desde ahí. Si tenés dudas de cómo hacerlo, escribime y te ayudo. Gracias por ser parte!`;
        setAvisosWp((prev) => [...prev, { uid: req.uid, nombre: req.nombre, url: armarLinkWhatsapp(numero, texto) }]);
      }
    } catch (error) {
      console.error('No se pudo armar el aviso de WhatsApp:', error);
    }

    // Pieza de bienvenida para las redes: solo si la persona cargó su Instagram (es para etiquetarla). No se publica nada solo
    // (no va para alumnos/as: la pieza es de la Cartilla)
    if (!esAlumnx) try {
      const tipoPieza = req.tipo === 'clinica' ? 'clinica' : 'profesional';
      const datosPieza = await cargarDatosPieza(req.uid, tipoPieza);
      if (datosPieza.instagram) setPiezasBienvenida((prev) => [...prev, { uid: req.uid, nombre: req.nombre, tipo: tipoPieza }]);
    } catch (error) {
      console.error('No se pudo revisar el Instagram para la pieza de bienvenida:', error);
    }

    setPendientes((prev) => prev.filter((u) => u.uid !== req.uid));
    refrescarParaHacer(); // el numerito del menú se vuelve a contar
    setProcesando(null);
  };

  const reenviarMail = async (item) => {
    setReenviando(item.uid);
    try {
      const token = await auth.currentUser.getIdToken();
      const respuesta = await fetch('/api/enviar-mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(item.cuerpo)
      });
      if (!respuesta.ok) throw new Error(await motivoDelFallo(respuesta));
      setMailsFallidos((prev) => prev.filter((m) => m.uid !== item.uid));
    } catch (error) {
      console.error('Error reenviando el mail:', error);
      // Actualizamos el motivo que se ve en el cartel (el botón de reenviar sigue ahí)
      const motivo = error?.message || 'sin_conexion';
      setMailsFallidos((prev) => prev.map((m) => (m.uid === item.uid ? { ...m, motivo } : m)));
      alert(`El mail sigue sin salir. Motivo: ${motivo}`);
    } finally {
      setReenviando(null);
    }
  };

  // ----- Rechazar: abre la ventana para escribir el motivo -----
  const abrirRechazo = (req) => {
    setModalRechazo({ uid: req.uid, nombre: req.nombre, nombrePila: req.nombrePila, email: req.email, tipo: req.tipo });
    setMotivo('');
    setErrorModal('');
  };

  const cerrarRechazo = () => {
    if (procesando) return;
    setModalRechazo(null);
    setMotivo('');
    setErrorModal('');
  };

  const confirmarRechazo = async () => {
    const motivoLimpio = motivo.trim();
    if (motivoLimpio.length < 10) {
      setErrorModal('Escribí un motivo de al menos 10 letras: es lo que va a leer la persona.');
      return;
    }
    setProcesando(modalRechazo.uid);
    try {
      // El perfil sigue oculto (visible: false) y no se borra ningún dato
      await writeBatch(db)
        .update(doc(db, 'verificaciones', modalRechazo.uid), {
          estado: 'rechazado',
          motivoRechazo: motivoLimpio,
          revisadoEn: serverTimestamp()
        })
        .commit();

      // Mail con el motivo (si falla, el rechazo igual queda guardado y la persona lo ve al entrar)
      try {
        const token = await auth.currentUser.getIdToken();
        const respuesta = await fetch('/api/enviar-mail', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            tipo: 'rechazo',
            email: modalRechazo.email,
            nombre: modalRechazo.nombrePila || modalRechazo.nombre,
            motivo: motivoLimpio,
            rol: modalRechazo.tipo
          })
        });
        if (!respuesta.ok) throw new Error(await motivoDelFallo(respuesta));
      } catch (errorMail) {
        console.error('Error enviando el mail de rechazo:', errorMail);
        setMailsFallidos((prev) => [...prev, {
          uid: modalRechazo.uid,
          nombre: modalRechazo.nombre,
          tipo: 'rechazo',
          motivo: errorMail?.message || 'sin_conexion',
          cuerpo: { tipo: 'rechazo', email: modalRechazo.email, nombre: modalRechazo.nombrePila || modalRechazo.nombre, motivo: motivoLimpio, rol: modalRechazo.tipo }
        }]);
      }

      setPendientes((prev) => prev.filter((u) => u.uid !== modalRechazo.uid));
      refrescarParaHacer();
      setModalRechazo(null);
      setMotivo('');
    } catch (error) {
      console.error('Error rechazando:', error);
      setErrorModal('Hubo un error al rechazar. No se cambió nada, probá de nuevo.');
    } finally {
      setProcesando(null);
    }
  };

  return (
    <div className="animate-in fade-in duration-500 pb-10">

      {/* Ventana para ver el título o carnet */}
      {tituloVisor && (
        <div className="fixed inset-0 bg-[#1A3D3D]/40 backdrop-blur-md z-[200] flex items-center justify-center p-4" onClick={() => setTituloVisor(null)}>
          <div className="bg-white rounded-[32px] w-full max-w-3xl max-h-[90vh] shadow-2xl overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-gray-100 flex justify-between items-center gap-4">
              <h3 className="font-['Montserrat'] font-black text-lg text-[#1A3D3D] truncate">{tituloVisor.esAlumnx ? 'Comprobante de' : 'Título de'} {tituloVisor.nombre}</h3>
              <div className="flex items-center gap-2 shrink-0">
                <a href={tituloVisor.url} target="_blank" rel="noreferrer" className="px-4 py-2 rounded-xl bg-[#F4F7F7] text-[#1A3D3D] text-[15px] md:text-[12px] font-bold hover:bg-gray-200 transition-colors flex items-center gap-1.5">
                  <ExternalLink className="w-4 h-4" /> Abrir aparte
                </a>
                <button type="button" onClick={() => setTituloVisor(null)} className="p-2.5 bg-gray-100 rounded-full hover:bg-red-100 hover:text-red-500 transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="bg-[#F4F7F7] p-4 overflow-auto flex-1 flex items-center justify-center">
              {tituloVisor.esPdf ? (
                <VisorPdf url={tituloVisor.url} />
              ) : (
                <img src={tituloVisor.url} alt="Título o carnet" className="max-w-full max-h-[70vh] object-contain rounded-2xl" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Ventana para escribir el motivo del rechazo */}
      {modalRechazo && (
        <div className="fixed inset-0 bg-[#1A3D3D]/40 backdrop-blur-md z-[200] flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-gray-100 flex justify-between items-start gap-4">
              <div>
                <h3 className="font-['Montserrat'] font-black text-xl text-[#1A3D3D]">Rechazar a {modalRechazo.nombre}</h3>
                <p className="text-[15px] md:text-[14px] text-[#666666] mt-1 leading-relaxed">
                  La persona va a ver este mensaje en su pantalla y podrá corregir sus datos y volver a enviarlos. No se borra nada.
                </p>
              </div>
              <button type="button" onClick={cerrarRechazo} className="p-2.5 bg-gray-100 rounded-full hover:bg-red-100 hover:text-red-500 transition-colors shrink-0">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6">
              <div className="flex flex-wrap gap-2 mb-4">
                {MOTIVOS_RAPIDOS.map((texto) => (
                  <button
                    key={texto}
                    type="button"
                    onClick={() => { setMotivo(texto); setErrorModal(''); }}
                    className="border border-gray-200 bg-white text-[#666666] rounded-xl px-3 py-2 text-[15px] md:text-[13px] font-medium text-left transition-all duration-300 ease-in-out hover:border-[#2D6A6A]"
                  >
                    {texto}
                  </button>
                ))}
              </div>

              <label htmlFor="motivo-rechazo" className="block text-[15px] font-semibold text-[#1A3D3D] mb-2">Motivo</label>
              <textarea
                id="motivo-rechazo"
                rows={4}
                value={motivo}
                onChange={(e) => { setMotivo(e.target.value); setErrorModal(''); }}
                placeholder="Contale qué tiene que corregir"
                className="w-full bg-[#F4F7F7] border border-transparent rounded-2xl px-5 py-4 text-[16px] font-medium text-[#1A3D3D] outline-none transition-all duration-300 ease-in-out focus:bg-white focus:border-[#2D6A6A] focus:ring-4 focus:ring-[#2D6A6A]/10 placeholder:text-gray-400 resize-none"
              />
              <p className="min-h-[20px] text-[15px] md:text-sm font-medium text-red-500 mt-2" role="alert">{errorModal}</p>
            </div>

            <div className="p-6 pt-0 flex justify-end gap-3">
              <button type="button" onClick={cerrarRechazo} disabled={!!procesando} className="px-6 py-3 rounded-xl text-[#666666] font-bold hover:bg-gray-100 transition-colors text-[15px] md:text-[14px] disabled:opacity-60">
                Cancelar
              </button>
              <button aria-busy={procesando}
                type="button"
                onClick={confirmarRechazo}
                disabled={!!procesando}
                className="px-6 py-3 rounded-xl bg-red-500 text-white font-bold text-[15px] md:text-[14px] hover:bg-red-600 transition-all shadow-md flex items-center gap-2 disabled:opacity-60"
              >
                {procesando ? <CirculoCarga className="w-4 h-4" /> : <XCircle className="w-4 h-4" />} Rechazar y avisar
              </button>
            </div>
          </div>
        </div>
      )}

      {mailsFallidos.length > 0 && (
        <div className="bg-[#FF9800]/10 border border-[#FF9800]/30 rounded-[24px] p-5 mb-6 flex flex-col gap-3">
          {mailsFallidos.map((item) => (
            <div key={item.uid} className="flex items-center justify-between gap-4 flex-wrap">
              <div className="min-w-0 flex-1">
                <p className="text-[#e68900] text-[15px] md:text-[14px] font-medium">
                  No salió el mail de {item.tipo} a <span className="font-bold">{item.nombre}</span>.
                </p>
                {/* Por qué falló (lo que contestó el servidor o Brevo) */}
                {item.motivo && <p className="text-[#8a5200] text-[15px] md:text-[13px] mt-1 break-words">Motivo: {item.motivo}</p>}
              </div>
              <button aria-busy={reenviando === item.uid}
                type="button"
                onClick={() => reenviarMail(item)}
                disabled={reenviando === item.uid}
                className="px-4 py-2 rounded-xl bg-white border border-[#FF9800]/30 text-[#e68900] text-[15px] md:text-[13px] font-bold hover:bg-[#FF9800]/20 transition-colors flex items-center gap-2 disabled:opacity-60"
              >
                {reenviando === item.uid && <CirculoCarga className="w-4 h-4" />} Reenviar mail
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Aviso por WhatsApp a quienes recién aprobaste */}
      {avisosWp.length > 0 && (
        <div className="mb-6 flex flex-col gap-3">
          {avisosWp.map((aviso) => (
            <div key={aviso.uid} className="bg-[#25D366]/10 border border-[#25D366]/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[15px] md:text-[14px] font-medium text-[#1A3D3D] leading-snug">
                Aprobaste a <span className="font-bold">{aviso.nombre}</span>. ¿Querés avisarle por WhatsApp?
              </p>
              <div className="flex items-center gap-2">
                <a
                  href={aviso.url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setAvisosWp((prev) => prev.filter((a) => a.uid !== aviso.uid))}
                  className="px-4 py-2 rounded-xl bg-[#25D366] text-white text-[15px] md:text-[13px] font-bold hover:bg-[#20b858] transition-colors flex items-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" /> Avisarle
                </a>
                <button
                  type="button"
                  onClick={() => setAvisosWp((prev) => prev.filter((a) => a.uid !== aviso.uid))}
                  className="px-3 py-2 rounded-xl text-[15px] md:text-[13px] font-bold text-[#666666] hover:bg-white transition-colors"
                >
                  Ahora no
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Ofertas que quedaron publicadas al aprobar: para verlas y compartirlas en redes */}
      {ofertasPublicadas.length > 0 && (
        <div className="mb-6 flex flex-col gap-3">
          {ofertasPublicadas.map((o) => (
            <div key={o.id} className="bg-[#2D6A6A]/10 border border-[#2D6A6A]/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[15px] md:text-[14px] font-medium text-[#1A3D3D] leading-snug">
                <span className="font-bold">{o.nombre}</span> publicó una búsqueda en la Bolsa: <span className="font-bold">{o.puesto}</span>. ¿La compartís en redes?
              </p>
              <div className="flex items-center gap-2">
                <a
                  href={linkOferta(o.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-xl bg-[#2D6A6A] text-white text-[15px] md:text-[13px] font-bold hover:bg-[#1A3D3D] transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4" /> Ver publicación
                </a>
                <button
                  type="button"
                  onClick={() => setOfertasPublicadas((prev) => prev.filter((x) => x.id !== o.id))}
                  className="px-3 py-2 rounded-xl text-[15px] md:text-[13px] font-bold text-[#666666] hover:bg-white transition-colors"
                >
                  Listo
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pieza de bienvenida para tus redes */}
      {piezasBienvenida.length > 0 && (
        <div className="mb-6 flex flex-col gap-3">
          {piezasBienvenida.map((pieza) => (
            <div key={pieza.uid} className="bg-[#2D6A6A]/10 border border-[#2D6A6A]/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[15px] md:text-[14px] font-medium text-[#1A3D3D] leading-snug">
                Ya tenés lista la pieza de bienvenida de <span className="font-bold">{pieza.nombre}</span> para tus redes.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setPiezaAbierta(pieza); setPiezasBienvenida((prev) => prev.filter((a) => a.uid !== pieza.uid)); }}
                  className="px-4 py-2 rounded-xl bg-[#2D6A6A] text-white text-[15px] md:text-[13px] font-bold hover:bg-[#1A3D3D] transition-colors flex items-center gap-2"
                >
                  <ImageIcon className="w-4 h-4" /> Ver pieza
                </button>
                <button
                  type="button"
                  onClick={() => setPiezasBienvenida((prev) => prev.filter((a) => a.uid !== pieza.uid))}
                  className="px-3 py-2 rounded-xl text-[15px] md:text-[13px] font-bold text-[#666666] hover:bg-white transition-colors"
                >
                  Ahora no
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <PiezaBienvenida
        abierto={!!piezaAbierta}
        onCerrar={() => setPiezaAbierta(null)}
        uid={piezaAbierta?.uid}
        tipo={piezaAbierta?.tipo}
        nombre={piezaAbierta?.nombre}
      />

      {/* Encabezado */}
      <div className="mb-8">
        <h1 className="text-[28px] font-black font-['Montserrat'] text-[#1A3D3D] tracking-tight mb-2 flex items-center gap-3">
          Validaciones Pendientes
          {pendientes.length > 0 && (
            <span className="bg-[#FF9800]/20 text-[#e68900] text-[15px] md:text-[14px] px-3 py-1 rounded-xl font-bold">
              {pendientes.length}
            </span>
          )}
        </h1>
        <p className="text-[#666666] text-[15px] font-medium">
          Revisá la matrícula y el título de cada solicitud antes de darle acceso completo.
        </p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <CirculoCarga className="w-8 h-8" marca />
        </div>
      ) : errorCarga ? (
        <div className="bg-red-50 border border-red-100 rounded-[32px] p-8 text-center text-red-500 font-medium">
          {errorCarga}
        </div>
      ) : pendientes.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {pendientes.map((req) => {
            const datos = req.datosEnviados || {};
            const ocupado = procesando === req.uid;

            return (
              <div key={req.uid} className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden flex flex-col">
                <div className="p-6 md:p-8 flex-1">

                  {/* Encabezado de tarjeta */}
                  <div className="flex items-start justify-between gap-3 mb-5">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${req.tipo === 'alumnx' ? 'bg-rose-50 text-rose-500' : 'bg-[#2D6A6A]/10 text-[#2D6A6A]'}`}>
                        {req.tipo === 'alumnx' ? <GraduationCap className="w-7 h-7" /> : <User className="w-7 h-7" />}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[18px] leading-tight mb-1 break-words">
                          {req.nombre}
                        </h3>
                        <span className="inline-block bg-[#F4F7F7] text-[#666666] text-[15px] md:text-[12px] font-bold px-2.5 py-1 rounded-lg uppercase tracking-[0.08em] md:tracking-widest">
                          {req.tipo === 'clinica' ? 'Nueva clínica' : req.tipo === 'alumnx' ? 'Estudiante' : 'Nuevo profesional'}
                        </span>
                      </div>
                    </div>
                    <p className="text-[#666666] text-[15px] md:text-[12px] font-semibold flex items-center gap-1.5 shrink-0">
                      <Calendar className="w-3.5 h-3.5" /> {formatearFecha(req.enviadoEn)}
                    </p>
                  </div>

                  {/* Email */}
                  <div className="flex items-center gap-3 border-b border-gray-50 pb-3 mb-4">
                    <Mail className="w-4 h-4 text-[#666666] shrink-0" />
                    <span className="text-[#666666] text-[15px] md:text-[13px] font-medium w-20 shrink-0">Email:</span>
                    <span className="text-[#1A3D3D] text-[15px] md:text-[14px] font-bold break-all">{req.email || '—'}</span>
                  </div>

                  {/* Datos que mandó (para chequear en el colegio profesional) */}
                  <div className="space-y-2 bg-[#F4F7F7] rounded-2xl p-4">
                    {req.tipo === 'clinica' && (
                      <div className="flex items-center gap-3 bg-white rounded-xl px-4 py-3">
                        <User className="w-4 h-4 text-[#2D6A6A] shrink-0" />
                        <span className="text-[#666666] text-[15px] md:text-[12px] font-medium w-24 shrink-0">Director/a:</span>
                        <span className="text-[#1A3D3D] text-[15px] md:text-[13px] font-bold">{datos.directorNombre || '—'}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-3 bg-white rounded-xl px-4 py-3">
                      <Megaphone className="w-4 h-4 text-[#2D6A6A] shrink-0" />
                      <span className="text-[#666666] text-[15px] md:text-[12px] font-medium w-24 shrink-0">Llegó por:</span>
                      <span className="text-[#1A3D3D] text-[15px] md:text-[13px] font-bold">{req.comoLlego || '—'}</span>
                    </div>
                    {textoComoVolvio(req.volvioPor) && (
                      <span className="self-start inline-flex items-center px-3 py-1 rounded-lg text-[15px] md:text-[12px] font-bold bg-[#2D6A6A]/10 text-[#2D6A6A]">
                        {textoComoVolvio(req.volvioPor)}
                      </span>
                    )}
                    {req.tipo === 'alumnx' ? (
                      <div className="flex items-center gap-3 bg-white rounded-xl px-4 py-3">
                        <GraduationCap className="w-4 h-4 text-[#2D6A6A] shrink-0" />
                        <span className="text-[#666666] text-[15px] md:text-[12px] font-medium w-24 shrink-0">Facultad:</span>
                        <span className="text-[#1A3D3D] text-[15px] md:text-[13px] font-bold">{datos.universidad || '—'}</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3 bg-white rounded-xl px-4 py-3">
                        <Hash className="w-4 h-4 text-[#2D6A6A] shrink-0" />
                        <span className="text-[#666666] text-[15px] md:text-[12px] font-medium w-24 shrink-0">Matrícula:</span>
                        <span className="text-[#1A3D3D] text-[15px] md:text-[13px] font-bold">
                          {datos.tipoMatricula} {datos.matricula || '—'}
                        </span>
                      </div>
                    )}

                    {datos.matricula2 && (
                      <div className="flex items-center gap-3 bg-white rounded-xl px-4 py-3">
                        <Hash className="w-4 h-4 text-[#2D6A6A] shrink-0" />
                        <span className="text-[#666666] text-[15px] md:text-[12px] font-medium w-24 shrink-0">2ª matrícula:</span>
                        <span className="text-[#1A3D3D] text-[15px] md:text-[13px] font-bold">
                          {datos.tipoMatricula2} {datos.matricula2}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-3 bg-white rounded-xl px-4 py-3">
                      <MapPin className="w-4 h-4 text-[#2D6A6A] shrink-0" />
                      <span className="text-[#666666] text-[15px] md:text-[12px] font-medium w-24 shrink-0">Provincia:</span>
                      <span className="text-[#1A3D3D] text-[15px] md:text-[13px] font-bold">{datos.provincia || '—'}</span>
                    </div>

                    {/* Título o carnet */}
                    {req.tituloPath ? (
                      <button aria-busy={abriendoTitulo === req.uid}
                        type="button"
                        onClick={() => handleVerTitulo(req)}
                        disabled={abriendoTitulo === req.uid}
                        className="w-full bg-white border border-gray-200 text-[#1A3D3D] py-3 rounded-xl font-bold text-[15px] md:text-[12px] uppercase tracking-[0.08em] md:tracking-widest hover:border-[#2D6A6A] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        {abriendoTitulo === req.uid
                          ? <CirculoCarga className="w-4 h-4" marca />
                          : <FileText className="w-4 h-4 text-[#2D6A6A]" />}
                        {req.tipo === 'alumnx' ? 'Ver comprobante de cursada' : 'Ver título o carnet'}
                      </button>
                    ) : (
                      <div className="bg-[#FF9800]/10 border border-[#FF9800]/30 rounded-xl p-3 flex items-center gap-3">
                        <AlertTriangle className="w-5 h-5 text-[#FF9800] shrink-0" />
                        <p className="text-[#e68900] text-[15px] md:text-[13px] font-medium">{req.tipo === 'alumnx' ? 'No subió el comprobante de cursada.' : 'No subió el título o carnet.'}</p>
                      </div>
                    )}

                    {/* Perfil que armó mientras espera */}
                    {req.slug && (
                      <a
                        href={`/${req.tipo === 'clinica' ? 'clinica' : req.tipo === 'alumnx' ? 'alumno' : 'profesional'}/${req.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full bg-white border border-gray-200 text-[#1A3D3D] py-3 rounded-xl font-bold text-[15px] md:text-[12px] uppercase tracking-[0.08em] md:tracking-widest hover:border-[#2D6A6A] transition-all flex items-center justify-center gap-2"
                      >
                        <ExternalLink className="w-4 h-4 text-[#2D6A6A]" /> Ver el perfil que armó
                      </a>
                    )}
                  </div>
                </div>

                {/* Botones aprobar / rechazar */}
                <div className="bg-[#F4F7F7] p-4 flex items-center gap-3 border-t border-gray-100">
                  <button
                    onClick={() => abrirRechazo(req)}
                    disabled={ocupado}
                    className="flex-1 bg-white border border-red-200 text-red-600 py-3.5 rounded-xl font-bold text-[15px] md:text-[12px] uppercase tracking-[0.08em] md:tracking-widest hover:bg-red-50 transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" /> Rechazar
                  </button>
                  <button aria-busy={ocupado}
                    onClick={() => handleAprobar(req)}
                    disabled={ocupado}
                    className="flex-1 bg-[#2D6A6A] text-white py-3.5 rounded-xl font-black text-[15px] md:text-[12px] uppercase tracking-[0.15em] hover:bg-[#1A3D3D] hover:-translate-y-0.5 transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {ocupado ? <CirculoCarga className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />} Aprobar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-gray-100 rounded-[32px] p-16 text-center flex flex-col items-center justify-center shadow-sm mt-6">
          <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mb-6">
            <CheckCircle className="w-10 h-10 text-green-500" />
          </div>
          <h3 className="text-[#1A3D3D] text-[22px] font-black font-['Montserrat'] mb-2">¡Todo al día!</h3>
          <p className="text-[#666666] text-[15px] font-medium max-w-md">
            No tenés solicitudes pendientes de validación.
          </p>
        </div>
      )}
    </div>
  );
}