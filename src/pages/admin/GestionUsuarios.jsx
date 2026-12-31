import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Search, Edit2, Ban, X, Save, Trash2,
  User, Building, ShieldAlert, Store, Crown, Image as ImageIcon, ExternalLink, GraduationCap, SpellCheck, ChevronDown,
  Mail, MessageCircle, Copy, Check
} from 'lucide-react';
import { db, auth } from '../../firebase';
import PiezaBienvenida, { extraerInstagram } from '../../components/PiezaBienvenida';
import RegistrosAMedias from '../../components/admin/RegistrosAMedias';
import { collection, getDocs, getDoc, doc, updateDoc, deleteDoc, writeBatch, query, where, limit } from 'firebase/firestore';

import CirculoCarga from '../../components/CirculoCarga';
import { estiloRol } from '../../utils/estiloRol';
import { buscarNumeroFundador } from '../../utils/fundadores';
// La fecha puede venir como Timestamp, texto o número: la pasamos a fecha común
const aFecha = (valor) => {
  if (!valor) return null;
  if (typeof valor.toDate === 'function') return valor.toDate();
  if (typeof valor === 'object' && typeof valor.seconds === 'number') return new Date(valor.seconds * 1000);
  const fecha = new Date(valor);
  return isNaN(fecha.getTime()) ? null : fecha;
};

// Fecha de registro en formato dd/mm/aaaa (o una raya si no hay)
const fechaCorta = (valor) => {
  const fecha = aFecha(valor);
  if (!fecha) return '—';
  return fecha.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

export default function GestionUsuarios() {
  const [usuarios, setUsuarios] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  // Si venís desde una tarjeta del Dashboard, la URL trae el rol (ej. ?rol=clinica)
  const [searchParams] = useSearchParams();
  const rolDeLaUrl = searchParams.get('rol');
  const [filtroRol, setFiltroRol] = useState(
    ['profesional', 'clinica', 'proveedor', 'alumnx'].includes(rolDeLaUrl) ? rolDeLaUrl : 'todos'
  );
  const [usuarioEditando, setUsuarioEditando] = useState(null);
  const [guardando, setGuardando] = useState(false);
  // Cambio del mail de acceso desde la ventana de edición
  const [nuevoMailAcceso, setNuevoMailAcceso] = useState('');
  const [cambiandoMail, setCambiandoMail] = useState(false);
  const [avisoMail, setAvisoMail] = useState(null); // { tipo: 'ok' | 'error', texto }
  // Reenvío del mail de aprobación desde la caja de edición
  const [reenviandoAprobacion, setReenviandoAprobacion] = useState(false);
  const [avisoAprobacion, setAvisoAprobacion] = useState(null); // { tipo: 'ok' | 'error', texto }
  // Usuario del que se está armando la pieza de bienvenida para redes
  const [piezaUsuario, setPiezaUsuario] = useState(null);
  // Quiénes cargaron su Instagram (la pieza es solo para etiquetarlos ahí)
  const [uidsConInstagram, setUidsConInstagram] = useState(new Set());
  // Perfiles públicos por cuenta (uid → { nombre, slug, idPerfil }): sirven para buscar por el nombre
  // de la clínica o del perfil, y para mostrar las clínicas de la Cartilla que no tienen cuenta en "usuarios"
  const [perfiles, setPerfiles] = useState({ porUid: new Map(), clinicasSinCuenta: [] });
  // Cuántos usuarios se muestran en la lista: arranca con pocos y se piden más con el botón
  const POR_ETAPA = 25;
  const [cantidadVisible, setCantidadVisible] = useState(POR_ETAPA);
 

  // Cargar usuarios reales de Firestore
  useEffect(() => {
    const fetchUsuarios = async () => {
      try {
        const snap = await getDocs(collection(db, 'usuarios'));
        const data = snap.docs.map(doc => ({ uid: doc.id, ...doc.data() }));
        setUsuarios(data);
      } catch (error) {
        console.error("Error cargando usuarios:", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchUsuarios();

    // Aparte: leemos los perfiles públicos (los mismos que muestra la Cartilla)
    // para saber quién cargó Instagram, el nombre de cada clínica y qué clínicas no tienen cuenta.
    // Ojo: algunas clínicas viejas guardan su documento con el slug como nombre y la cuenta en el campo "uid".
    const fetchPerfiles = async () => {
      try {
        const [snapPro, snapCli, snapUsu] = await Promise.all([
          getDocs(collection(db, 'profesionales')),
          getDocs(collection(db, 'clinicas')),
          getDocs(collection(db, 'usuarios'))
        ]);
        const uidsUsuarios = new Set(snapUsu.docs.map((d) => d.id));
        const conInstagram = new Set();
        const porUid = new Map();
        const clinicasSinCuenta = [];
        snapPro.docs.forEach((d) => {
          const p = d.data();
          if (extraerInstagram(p, false)) conInstagram.add(d.id);
          porUid.set(d.id, { nombre: `${p.nombre || ''} ${p.apellido || ''}`.trim(), slug: p.slug || '', idPerfil: d.id });
        });
        snapCli.docs.forEach((d) => {
          const c = d.data();
          const uid = c.uid || d.id;
          if (extraerInstagram(c, true)) conInstagram.add(uid);
          porUid.set(uid, { nombre: (c.nombre || '').trim(), slug: c.slug || '', idPerfil: d.id });
          // Clínica publicada en la Cartilla pero sin cuenta en "usuarios" (cargada a mano o vieja)
          if (!uidsUsuarios.has(uid) && c.visible !== false && c.nombre?.trim()) {
            clinicasSinCuenta.push({ uid, rol: 'clinica', nombre: c.nombre.trim(), slug: c.slug || '', email: c.email || '', sinCuenta: true, estado: 'activo', idPerfil: d.id });
          }
        });
        setUidsConInstagram(conInstagram);
        setPerfiles({ porUid, clinicasSinCuenta });
      } catch (error) {
        console.error('Error revisando los perfiles públicos:', error);
      }
    };
    fetchPerfiles();
  }, []);

  // Dirección pública del perfil de cada rol
  const urlDelPerfil = (user) => {
    if (!user.slug) return null; // (las clínicas sin cuenta traen el slug de su perfil)
    if (user.rol === 'profesional') return `/profesional/${user.slug}`;
    if (user.rol === 'clinica') return `/clinica/${user.slug}`;
    if (user.rol === 'proveedor') return `/proveedor/${user.slug}`;
    if (user.rol === 'alumnx') return `/alumno/${user.slug}`;
    return null;
  };

  // Búsqueda sin importar tildes ni mayúsculas, por nombre de la cuenta, nombre del perfil
  // (ej. el nombre de la clínica), mail o slug
  const normalizar = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const buscado = normalizar(searchTerm);
  const todasLasCuentas = [...usuarios, ...perfiles.clinicasSinCuenta];
  const usuariosFiltrados = todasLasCuentas.filter(user => {
    const perfil = perfiles.porUid.get(user.uid);
    const textos = [user.nombre, user.nombreCompleto, user.apellido, user.email, user.slug, perfil?.nombre, perfil?.slug];
    const coincideBusqueda = !buscado || textos.some((t) => normalizar(t).includes(buscado));
    const coincideFiltro = filtroRol === 'todos' || user.rol === filtroRol;
    return coincideBusqueda && coincideFiltro;
  }).sort((a, b) => {
    const fechaA = aFecha(a.fechaRegistro);
    const fechaB = aFecha(b.fechaRegistro);
    if (!fechaA && !fechaB) return 0;
    if (!fechaA) return 1;
    if (!fechaB) return -1;
    return fechaB - fechaA;
  });

  // Si cambia la búsqueda o el filtro de rol, la lista vuelve a mostrar solo la primera tanda
  useEffect(() => {
    setCantidadVisible(POR_ETAPA);
  }, [searchTerm, filtroRol]);

  const usuariosVisibles = usuariosFiltrados.slice(0, cantidadVisible);

  // Abre la caja "Editar usuario". La matrícula se busca donde la cargó la persona:
  // 1) su perfil profesional, 2) su ficha de usuario, 3) lo que mandó a verificar.
  const abrirEditor = async (user) => {
    setNuevoMailAcceso('');
    setAvisoMail(null);
    setAvisoAprobacion(null);
    // verificada: la cuenta activa (ficha) o la verificación aprobada; se completa al leer la verificación
    setUsuarioEditando({ ...user, matriculaPerfil: null, verificada: user.estado === 'activo' });
    try {
      const [snapPerfil, snapVerif] = await Promise.all([
        getDoc(doc(db, 'profesionales', user.uid)),
        getDoc(doc(db, 'verificaciones', user.uid)).catch(() => null)
      ]);
      const dePerfil = snapPerfil.exists() ? (snapPerfil.data().matricula || '') : null;
      const deVerificacion = snapVerif?.exists() ? (snapVerif.data().datosEnviados?.matricula || '') : '';
      const matricula = dePerfil || user.matricula || deVerificacion || '';
      const verificada = user.estado === 'activo' || (snapVerif?.exists() && snapVerif.data().estado === 'verificado');
      // Solo completamos si la caja sigue abierta con la misma persona y la admin no escribió nada todavía
      setUsuarioEditando((prev) => (prev && prev.uid === user.uid
        ? { ...prev, matricula: prev.matricula || matricula, matriculaPerfil: dePerfil, verificada }
        : prev));
    } catch (error) {
      console.error('Error buscando la matrícula:', error);
    }
  };

  // Cierra la caja "Editar usuario" (no mientras se está guardando)
  const cerrarEditor = () => {
    if (guardando || cambiandoMail) return;
    setUsuarioEditando(null);
  };

  // Con la caja abierta: se cierra con Escape y la página de atrás no se mueve
  const editorAbierto = !!usuarioEditando;
  useEffect(() => {
    if (!editorAbierto) return undefined;
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const conEscape = (e) => { if (e.key === 'Escape') cerrarEditor(); };
    window.addEventListener('keydown', conEscape);
    return () => {
      document.body.style.overflow = antes;
      window.removeEventListener('keydown', conEscape);
    };
    // cerrarEditor cambia en cada render; alcanza con mirar si la caja está abierta y si se está guardando
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorAbierto, guardando, cambiandoMail]);

  // Reenvía el mail de aprobación (igual que Validaciones). Si falla, muestra el motivo que devuelve la API.
  const handleReenviarAprobacion = async () => {
    const u = usuarioEditando;
    if (!window.confirm(`¿Reenviar el mail de aprobación a ${u.nombre || u.email} (${u.email})?`)) return;
    setReenviandoAprobacion(true);
    setAvisoAprobacion(null);
    try {
      const idToken = await auth.currentUser.getIdToken();
      const respuesta = await fetch('/api/enviar-mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ tipo: 'aprobacion', email: u.email, nombre: u.nombre || u.nombreCompleto || '', rol: u.rol })
      });
      if (respuesta.ok) {
        setAvisoAprobacion({ tipo: 'ok', texto: 'Mail enviado.' });
        return;
      }
      const datos = await respuesta.json().catch(() => ({}));
      const motivo = [datos.codigo || `error_${respuesta.status}`, datos.error, datos.detalle].filter(Boolean).join(' · ').slice(0, 260);
      setAvisoAprobacion({ tipo: 'error', texto: `No se pudo enviar. Motivo: ${motivo}` });
    } catch (error) {
      console.error('Error reenviando el mail de aprobación:', error);
      setAvisoAprobacion({ tipo: 'error', texto: `No se pudo enviar. Motivo: ${error?.message || 'sin conexión'}` });
    } finally {
      setReenviandoAprobacion(false);
    }
  };

  // Cambia el mail con el que la persona entra (sistema de acceso + documento). Lo hace nuestra función en el servidor.
  const handleCambiarMailAcceso = async () => {
    const nuevo = nuevoMailAcceso.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(nuevo)) { setAvisoMail({ tipo: 'error', texto: 'Revisá el mail: parece que falta algo.' }); return; }
    if (!window.confirm(`¿Cambiar el mail de acceso de ${usuarioEditando.nombre || usuarioEditando.email} a ${nuevo}? Se le cierra la sesión y desde ahora entra con ese mail (misma contraseña).`)) return;
    setCambiandoMail(true);
    setAvisoMail(null);
    try {
      const idToken = await auth.currentUser.getIdToken(true);
      const respuesta = await fetch('/api/cambiar-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ accion: 'admin', uid: usuarioEditando.uid, nuevoEmail: nuevo })
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) {
        setAvisoMail({ tipo: 'error', texto: datos.error === 'mail_en_uso' ? 'Ese mail ya lo usa otra cuenta.' : 'No se pudo cambiar el mail. Probá de nuevo.' });
        return;
      }
      setUsuarios(prev => prev.map(u => u.uid === usuarioEditando.uid ? { ...u, email: nuevo } : u));
      setUsuarioEditando(prev => ({ ...prev, email: nuevo }));
      setNuevoMailAcceso('');
      setAvisoMail({ tipo: 'ok', texto: 'Listo: ya entra con el mail nuevo.' });
    } catch (error) {
      console.error('Error cambiando el mail de acceso:', error);
      setAvisoMail({ tipo: 'error', texto: 'No se pudo cambiar el mail. Probá de nuevo.' });
    } finally {
      setCambiandoMail(false);
    }
  };

  const handleGuardarEdicion = async (e) => {
    e.preventDefault();
    // (matriculaPerfil y verificada son datos de la caja, no se guardan)
    // eslint-disable-next-line no-unused-vars
    const { matriculaPerfil, verificada, ...editado } = usuarioEditando;
    setGuardando(true);
    try {
      const docRef = doc(db, 'usuarios', editado.uid);
      // El rol no se cambia desde acá: solo se guardan los datos con valor (nunca rol, estado, verificación ni alta)
      const datosAGuardar = {};
      if (editado.nombre !== undefined && editado.nombre !== null) datosAGuardar.nombre = editado.nombre;
      const matricula = (editado.matricula || '').trim();
      if (editado.rol === 'profesional' && matricula) datosAGuardar.matricula = matricula;
      if (editado.rol === 'clinica' && editado.direccion) datosAGuardar.direccion = editado.direccion;
      if (editado.rol === 'proveedor' && editado.cuit) datosAGuardar.cuit = editado.cuit;
      if (editado.rol === 'alumnx' && editado.universidad) datosAGuardar.universidad = editado.universidad;
      // Ficha de usuario y, si la matrícula cambió, también el perfil profesional (es la que se ve en el sitio)
      const lote = writeBatch(db);
      lote.update(docRef, datosAGuardar);
      if (editado.rol === 'profesional' && matricula && matriculaPerfil !== null && matricula !== matriculaPerfil) {
        lote.update(doc(db, 'profesionales', editado.uid), { matricula });
      }
      await lote.commit();
      setUsuarios(prev => prev.map(u => u.uid === editado.uid ? { ...u, ...editado, ...datosAGuardar } : u));
      setUsuarioEditando(null);
    } catch (error) {
      console.error("Error guardando:", error);
      alert("Hubo un error al guardar.");
    } finally {
      setGuardando(false);
    }
  };

  // Alumno/a que se recibió: la cuenta pasa a profesional y vuelve a hacer el cuestionario con su matrícula
  const handlePasarAProfesional = async (user) => {
    if (!window.confirm(`¿Pasar a ${user.nombre} a cuenta profesional? Va a completar el cuestionario de profesionales con su matrícula y vas a tener que verificarla de nuevo. Su perfil de estudiante se oculta (no se borra).`)) return;
    try {
      const lote = writeBatch(db);
      lote.update(doc(db, 'usuarios', user.uid), {
        rol: 'profesional', estado: 'pendiente', onboardingCompleto: false, onboardingPaso: 0, pideSerProfesional: false
      });
      lote.set(doc(db, 'alumnos', user.uid), { visible: false }, { merge: true });
      // La verificación de estudiante se borra para que arranque una nueva con la matrícula
      lote.delete(doc(db, 'verificaciones', user.uid));
      await lote.commit();
      setUsuarios(prev => prev.map(u => u.uid === user.uid ? { ...u, rol: 'profesional', estado: 'pendiente', pideSerProfesional: false } : u));
    } catch (error) {
      console.error('Error pasando a profesional:', error);
      alert('Hubo un error. No se cambió nada, probá de nuevo.');
    }
  };

  const handleSuspender = async (uid, nombre) => {
    if (!window.confirm(`¿Suspender temporalmente a ${nombre}? Podrás reactivarla después.`)) return;
    try {
      await updateDoc(doc(db, 'usuarios', uid), { estado: 'suspendido' });
      setUsuarios(prev => prev.map(u => u.uid === uid ? { ...u, estado: 'suspendido' } : u));
    } catch (error) {
      console.error("Error suspendiendo:", error);
      alert("Hubo un error al suspender.");
    }
  };

  const handleEliminar = async (uid, nombre) => {
    if (!window.confirm(`⚠️ ¿Eliminar definitivamente a ${nombre}? Esta acción NO se puede deshacer.`)) return;
    try {
      await deleteDoc(doc(db, 'usuarios', uid));
      setUsuarios(prev => prev.filter(u => u.uid !== uid));
    } catch (error) {
      console.error("Error eliminando:", error);
      alert("Hubo un error al eliminar.");
    }
  };

  const handleReactivar = async (uid, nombre) => {
    if (!window.confirm(`¿Reactivar la cuenta de ${nombre}?`)) return;
    try {
      await updateDoc(doc(db, 'usuarios', uid), { estado: 'activo' });
      setUsuarios(prev => prev.map(u => u.uid === uid ? { ...u, estado: 'activo' } : u));
    } catch (error) {
      console.error("Error reactivando:", error);
      alert("Hubo un error al reactivar.");
    }
  };

  const handleToggleSocio = async (uid, nombre, esSocioActual) => {
    try {
      const rolUsuario = usuarios.find(u => u.uid === uid)?.rol;
      const llevaSello = rolUsuario === 'profesional' || rolUsuario === 'clinica';
      // Al dar el sello se le asigna el menor número libre
      let numeroFundador = null;
      if (llevaSello && !esSocioActual) {
        numeroFundador = await buscarNumeroFundador(rolUsuario, uid);
        if (numeroFundador === null) {
          alert('No quedan lugares de socios fundadores.');
          return;
        }
      }
      await updateDoc(doc(db, 'usuarios', uid), { socioVitalicio: !esSocioActual });
      // El sello que se ve en el perfil público sale de profesionales/clinicas: lo cambiamos ahí también
      if (llevaSello) {
        const coleccionPerfil = rolUsuario === 'clinica' ? 'clinicas' : 'profesionales';
        let refPerfil = doc(db, coleccionPerfil, uid);
        if (!(await getDoc(refPerfil)).exists() && rolUsuario === 'clinica') {
          // Clínicas viejas: el documento se llama como el slug y guarda al dueño en "uid"
          const viejas = await getDocs(query(collection(db, 'clinicas'), where('uid', '==', uid), limit(1)));
          refPerfil = viejas.empty ? null : viejas.docs[0].ref;
        }
        if (refPerfil && (await getDoc(refPerfil)).exists()) await updateDoc(refPerfil, {
          socioVitalicio: !esSocioActual,
          // Fundadores: número y acceso completo. Al quitar el sello no se toca el plan
          ...(numeroFundador ? { numeroFundador, planActual: 'pro' } : {})
        });
      }
      setUsuarios(prev => prev.map(u => u.uid === uid ? { ...u, socioVitalicio: !esSocioActual } : u));
    } catch (error) {
      console.error("Error actualizando el sello de socio fundador:", error);
    }
  };

    const iconoPorRol = (rol) => {
    if (rol === 'clinica') return <Building className="w-5 h-5 text-[#4DB6AC]" />;
    if (rol === 'proveedor') return <Store className="w-5 h-5 text-purple-400" />;
    if (rol === 'alumnx') return <GraduationCap className="w-5 h-5 text-rose-400" />;
    return <User className="w-5 h-5 text-[#2D6A6A]" />;
  };

  return (
    <div className="animate-in fade-in duration-500 pb-10">
      <div className="mb-8">
        <h1 className="text-[28px] font-black font-['Montserrat'] text-[#1A3D3D] tracking-tight mb-2">
          Directorio de Usuarios
        </h1>
        <p className="text-[#666666] text-[15px] font-medium">
          Buscá, editá roles o gestioná cuentas de la plataforma.
        </p>
      </div>

      {/* Herramientas de uso ocasional: las tres juntas en una sola caja, cada una se despliega adentro */}
      <div className="bg-white rounded-[20px] border border-gray-100 shadow-sm mb-6 divide-y divide-gray-100">
        {/* Quienes empezaron el alta y no la terminaron (en qué paso quedaron) */}
        <RegistrosAMedias usuarios={usuarios} cargando={isLoading} />

        {/* Corrección de textos de los perfiles (tildes, repetidos), todo junto */}
        <RevisarTextos />

        {/* Empresas anotadas en la lista de espera de la cartilla de proveedores */}
        <ListaEsperaProveedores abrirAlEntrar={searchParams.get('ver') === 'lista-espera'} />
      </div>

      <div className="bg-white rounded-[24px] p-4 border border-gray-100 shadow-sm flex flex-col md:flex-row gap-4 mb-8">
        <div className="flex-1 relative flex items-center bg-[#F4F7F7] rounded-2xl px-4 py-3">
          <Search className="text-[#666666] w-5 h-5 shrink-0" />
          <input 
            type="text" 
            placeholder="Buscar por nombre..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-transparent border-none pl-3 text-[15px] font-medium focus:outline-none text-[#333333] placeholder:text-[#666666]/60" 
          />
        </div>
        <div className="flex gap-2 bg-[#F4F7F7] p-1.5 rounded-2xl shrink-0 overflow-x-auto">
          {['todos', 'profesional', 'clinica', 'proveedor', 'alumnx'].map(rol => (
            <button
              key={rol}
              onClick={() => setFiltroRol(rol)}
              className={`px-4 py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-widest transition-all whitespace-nowrap ${filtroRol === rol ? 'bg-white text-[#1A3D3D] shadow-sm' : 'text-[#666666] hover:text-[#1A3D3D]'}`}
            >
              {rol === 'alumnx' ? 'Alumnos' : rol}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-20 gap-3 text-[#2D6A6A]">
            <CirculoCarga className="w-6 h-6" />
            <span className="font-medium">Cargando usuarios...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F7F7] border-b border-gray-100">
                  <th className="px-6 py-5 text-[11px] font-bold text-[#666666] uppercase tracking-widest">Usuario</th>
                  <th className="px-6 py-5 text-[11px] font-bold text-[#666666] uppercase tracking-widest">Rol</th>
                  <th className="px-6 py-5 text-[11px] font-bold text-[#666666] uppercase tracking-widest whitespace-nowrap">Fecha de registro</th>
                  {/* El slug solo se ve en pantallas grandes, donde hay lugar */}
                  <th className="hidden xl:table-cell px-6 py-5 text-[11px] font-bold text-[#666666] uppercase tracking-widest">Slug</th>
                  <th className="px-6 py-5 text-[11px] font-bold text-[#666666] uppercase tracking-widest text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {usuariosFiltrados.length > 0 ? usuariosVisibles.map((user) => (
                  <tr key={user.uid} className="hover:bg-[#F4F7F7]/50 transition-colors">
                    <td className="px-6 py-5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#E8EFEF] flex items-center justify-center shrink-0">
                          {iconoPorRol(user.rol)}
                        </div>
                        <div>
                          <p className="text-[#1A3D3D] font-bold text-[14px]">{user.nombre || perfiles.porUid.get(user.uid)?.nombre || 'Sin nombre'}</p>
                          {/* Si el perfil público tiene otro nombre (ej. el de la clínica), lo mostramos */}
                          {perfiles.porUid.get(user.uid)?.nombre && user.nombre && normalizar(perfiles.porUid.get(user.uid).nombre) !== normalizar(user.nombre) && (
                            <p className="text-[#2D6A6A] text-[12px] font-semibold">{perfiles.porUid.get(user.uid).nombre}</p>
                          )}
                          <p className="text-[#666666] text-[12px] font-medium">{user.email || '—'}</p>
                          {user.sinCuenta && (
                            <span className="inline-flex mt-1 items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#FF9800]/10 text-[#C77700]" title="Está en la Cartilla pero no tiene cuenta en usuarios">Sin cuenta</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-5">
                      <span className={`inline-flex items-center px-3 py-1 rounded-lg text-[11px] font-bold uppercase tracking-widest whitespace-nowrap ${estiloRol(user.rol).clase}`}>
                        {estiloRol(user.rol).texto}
                      </span>
                    </td>
                    <td className="px-6 py-5">
                      <p className="text-[#666666] text-[13px] font-medium whitespace-nowrap">{fechaCorta(user.fechaRegistro)}</p>
                    </td>
                    <td className="hidden xl:table-cell px-6 py-5">
                      <p className="text-[#666666] text-[13px] font-medium">{user.slug || '—'}</p>
                    </td>
                    <td className="px-6 py-5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {/* Alumno/a que avisó que se recibió */}
                        {user.rol === 'alumnx' && user.pideSerProfesional && (
                          <button
                            onClick={() => handlePasarAProfesional(user)}
                            className="text-[11px] font-bold uppercase tracking-widest bg-rose-50 text-rose-500 px-2.5 py-1 rounded-lg hover:bg-rose-100 transition-all"
                            title="Avisó que ya se recibió"
                          >
                            Pasar a profesional
                          </button>
                        )}
                        {/* Badge de estado */}
                        {user.estado === 'suspendido' && (
                          <span className="text-[11px] font-bold uppercase tracking-widest bg-[#FF9800]/10 text-[#FF9800] px-2.5 py-1 rounded-lg">
                            Suspendido
                          </span>
                        )}
                        {user.estado === 'baja' && (
                          <span className="text-[11px] font-bold uppercase tracking-widest bg-red-50 text-red-500 px-2.5 py-1 rounded-lg">
                            Baja
                          </span>
                        )}
                     
                        {/* Botón ver perfil: lo abre en otra pestaña */}
                        {urlDelPerfil(user) && (
                          <a
                            href={urlDelPerfil(user)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 text-[#666666] hover:text-[#2D6A6A] hover:bg-[#2D6A6A]/10 rounded-xl transition-all"
                            title="Ver perfil en otra pestaña"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                        {/* Botón pieza de bienvenida (solo profesionales y clínicas ya aprobados que cargaron su Instagram) */}
                        {(user.rol === 'profesional' || user.rol === 'clinica') && !['pendiente', 'suspendido', 'baja'].includes(user.estado) && uidsConInstagram.has(user.uid) && (
                          <button
                            onClick={() => setPiezaUsuario(user)}
                            className="p-2 text-[#666666] hover:text-[#2D6A6A] hover:bg-[#2D6A6A]/10 rounded-xl transition-all"
                            title="Armar pieza de bienvenida para redes"
                          >
                            <ImageIcon className="w-4 h-4" />
                          </button>
                        )}
                        {/* Lo que cambia la cuenta (socio, editar, suspender, eliminar): solo si tiene cuenta en usuarios */}
                        {!user.sinCuenta && (<>
                        {/* Botón corona: socio fundador (proveedores y estudiantes no llevan sello, solo acceso sin costo) */}
                        <button
                          onClick={() => handleToggleSocio(user.uid, user.nombre, !!user.socioVitalicio)}
                          className={`p-2 rounded-xl transition-all ${user.socioVitalicio ? 'text-yellow-500 bg-yellow-50 hover:bg-yellow-100' : 'text-[#666666] hover:text-yellow-500 hover:bg-yellow-50'}`}
                          title={['profesional', 'clinica'].includes(user.rol)
                            ? (user.socioVitalicio ? 'Quitar sello de socio fundador' : 'Dar sello de socio fundador')
                            : (user.socioVitalicio ? 'Quitar acceso sin costo' : 'Dar acceso sin costo')}
                        >
                          <Crown className="w-4 h-4" />
                        </button>
                        {/* Botón editar */}
                        <button
                          onClick={() => abrirEditor(user)}
                          className="p-2 text-[#666666] hover:text-[#2D6A6A] hover:bg-[#2D6A6A]/10 rounded-xl transition-all"
                          title="Editar usuario"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {/* Botón suspender / reactivar */}
                        {user.estado === 'suspendido' ? (
                          <button
                            onClick={() => handleReactivar(user.uid, user.nombre)}
                            className="p-2 text-green-500 hover:bg-green-50 rounded-xl transition-all"
                            title="Reactivar cuenta"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            onClick={() => handleSuspender(user.uid, user.nombre)}
                            className="p-2 text-[#666666] hover:text-[#FF9800] hover:bg-[#FF9800]/10 rounded-xl transition-all"
                            title="Suspender temporalmente"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        )}
                        {/* Botón eliminar definitivo */}
                        <button
                          onClick={() => handleEliminar(user.uid, user.nombre)}
                          className="p-2 text-[#666666] hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                          title="Eliminar usuario definitivamente"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        </>)}
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan="5" className="px-6 py-12 text-center text-[#666666]">
                      <Search className="w-8 h-8 mx-auto text-gray-300 mb-3" />
                      <p className="text-[15px] font-medium">No se encontraron usuarios.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {/* Pedir más usuarios de a tandas */}
            {usuariosFiltrados.length > cantidadVisible && (
              <div className="flex flex-col items-center gap-2 py-6 border-t border-gray-50">
                <p className="text-[12px] text-[#666666] font-medium">
                  Mostrando {usuariosVisibles.length} de {usuariosFiltrados.length}
                </p>
                <button
                  onClick={() => setCantidadVisible((n) => n + POR_ETAPA)}
                  className="px-6 py-3 rounded-xl bg-[#F4F7F7] text-[#1A3D3D] text-[12px] font-bold uppercase tracking-widest hover:bg-[#2D6A6A] hover:text-white transition-all"
                >
                  Ver más usuarios
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <PiezaBienvenida
        abierto={!!piezaUsuario}
        onCerrar={() => setPiezaUsuario(null)}
        uid={piezaUsuario?.uid}
        idPerfil={piezaUsuario ? (perfiles.porUid.get(piezaUsuario.uid)?.idPerfil || piezaUsuario.uid) : undefined}
        tipo={piezaUsuario?.rol}
        nombre={piezaUsuario?.nombre}
      />

      {/* MODAL DE EDICIÓN */}
      {usuarioEditando && (
        // Tocar afuera de la caja la cierra (igual que las otras ventanas del sitio)
        <div
          className="fixed inset-0 bg-[#1A3D3D]/40 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) cerrarEditor(); }}
        >
          {/* Alto máximo: si no entra en la pantalla, se scrollea por dentro y el título queda fijo arriba */}
          <div role="dialog" aria-modal="true" aria-labelledby="titulo-editar-usuario" className="bg-white rounded-[32px] shadow-2xl w-full max-w-lg max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="bg-[#F4F7F7] px-8 py-6 border-b border-gray-100 flex items-center justify-between shrink-0">
              <h3 id="titulo-editar-usuario" className="font-['Montserrat'] font-black text-[#1A3D3D] text-[18px] flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-[#2D6A6A]" /> Editar Usuario
              </h3>
              <button type="button" onClick={cerrarEditor} aria-label="Cerrar" className="text-[#666666] hover:text-[#1A3D3D] p-1">
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <form onSubmit={handleGuardarEdicion} className="p-8 space-y-6 overflow-y-auto overscroll-contain flex-1 min-h-0">
              <div>
                <label className="block text-[11px] font-bold text-[#666666] uppercase tracking-widest mb-2">Nombre</label>
                <input 
                  type="text" 
                  value={usuarioEditando.nombre || ''} 
                  onChange={e => setUsuarioEditando({...usuarioEditando, nombre: e.target.value})}
                  className="w-full bg-[#F4F7F7] border border-gray-200 rounded-2xl px-5 py-3.5 text-[15px] focus:outline-none focus:border-[#2D6A6A]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#666666] uppercase tracking-widest mb-2">Rol</label>
{/* El rol solo se muestra: no se cambia desde acá */}
                <span className={`inline-flex items-center px-3 py-1 rounded-lg text-[11px] font-bold uppercase tracking-widest whitespace-nowrap ${estiloRol(usuarioEditando.rol).clase}`}>
                  {estiloRol(usuarioEditando.rol).texto}
                </span>
              </div>

              {/* Campos extra según rol */}
              {usuarioEditando.rol === 'profesional' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#666666] uppercase tracking-widest mb-2">Matrícula</label>
                  <input 
                    type="text"
                    value={usuarioEditando.matricula || ''}
                    onChange={e => setUsuarioEditando({...usuarioEditando, matricula: e.target.value})}
                    className="w-full bg-[#F4F7F7] border border-gray-200 rounded-2xl px-5 py-3.5 text-[15px] focus:outline-none focus:border-[#2D6A6A]"
                    placeholder="Ej: 12345"
                  />
                </div>
              )}
              {usuarioEditando.rol === 'clinica' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#666666] uppercase tracking-widest mb-2">Dirección</label>
                  <input 
                    type="text"
                    value={usuarioEditando.direccion || ''}
                    onChange={e => setUsuarioEditando({...usuarioEditando, direccion: e.target.value})}
                    className="w-full bg-[#F4F7F7] border border-gray-200 rounded-2xl px-5 py-3.5 text-[15px] focus:outline-none focus:border-[#2D6A6A]"
                    placeholder="Ej: Av. Corrientes 1234, CABA"
                  />
                </div>
              )}
              {usuarioEditando.rol === 'proveedor' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#666666] uppercase tracking-widest mb-2">CUIT</label>
                  <input 
                    type="text"
                    value={usuarioEditando.cuit || ''}
                    onChange={e => setUsuarioEditando({...usuarioEditando, cuit: e.target.value})}
                    className="w-full bg-[#F4F7F7] border border-gray-200 rounded-2xl px-5 py-3.5 text-[15px] focus:outline-none focus:border-[#2D6A6A]"
                    placeholder="Ej: 30-12345678-9"
                  />
                </div>
              )}
              {usuarioEditando.rol === 'alumnx' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#666666] uppercase tracking-widest mb-2">Universidad</label>
                  <input 
                    type="text"
                    value={usuarioEditando.universidad || ''}
                    onChange={e => setUsuarioEditando({...usuarioEditando, universidad: e.target.value})}
                    className="w-full bg-[#F4F7F7] border border-gray-200 rounded-2xl px-5 py-3.5 text-[15px] focus:outline-none focus:border-[#2D6A6A]"
                    placeholder="Ej: UBA, UNLP..."
                  />
                </div>
              )}

              {/* Mail de acceso: lo cambia la admin directo (por ejemplo si se equivocó al registrarse) */}
              <div className="pt-6 border-t border-gray-100">
                <label className="block text-[11px] font-bold text-[#666666] uppercase tracking-widest mb-2">Mail de acceso</label>
                <p className="text-[13px] text-[#1A3D3D] font-semibold mb-3 break-all">{usuarioEditando.email || '—'}</p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    value={nuevoMailAcceso}
                    onChange={e => { setNuevoMailAcceso(e.target.value); setAvisoMail(null); }}
                    className="flex-1 min-w-0 bg-[#F4F7F7] border border-gray-200 rounded-2xl px-5 py-3.5 text-[15px] focus:outline-none focus:border-[#2D6A6A]"
                    placeholder="Mail nuevo"
                  />
                  <button
                    type="button"
                    onClick={handleCambiarMailAcceso}
                    disabled={cambiandoMail || !nuevoMailAcceso.trim()}
                    className="px-5 py-3 bg-white border border-[#2D6A6A] text-[#2D6A6A] font-bold text-[12px] uppercase tracking-widest hover:bg-[#2D6A6A] hover:text-white rounded-2xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {cambiandoMail && <CirculoCarga className="w-4 h-4" />}
                    Cambiar mail
                  </button>
                </div>
                {avisoMail && (
                  <p className={`text-[12px] font-semibold mt-2 ${avisoMail.tipo === 'ok' ? 'text-green-600' : 'text-red-500'}`}>{avisoMail.texto}</p>
                )}
                <p className="text-[11px] text-[#666666] mt-2 font-medium">Se cambia en el acceso y en su ficha. A la persona se le cierra la sesión y entra con el mail nuevo y la misma contraseña.</p>
              </div>

              {/* Imagen de bienvenida para redes (historia de Instagram): también desde acá, con o sin Instagram cargado */}
              {['profesional', 'clinica'].includes(usuarioEditando.rol) && (
                <div className="pt-6 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => setPiezaUsuario(usuarioEditando)}
                    className="px-4 py-2.5 bg-white border border-[#2D6A6A] text-[#2D6A6A] font-bold text-[12px] uppercase tracking-widest hover:bg-[#2D6A6A] hover:text-white rounded-xl transition-all flex items-center gap-2"
                  >
                    <ImageIcon className="w-4 h-4" /> Armar imagen de bienvenida
                  </button>
                  {!uidsConInstagram.has(usuarioEditando.uid) && (
                    <p className="text-[12px] text-[#666666] mt-2 font-medium">No cargó Instagram: la imagen sale igual, sin @ para etiquetar.</p>
                  )}
                </div>
              )}

              {/* Reenviar el mail de aprobación (por si no le llegó). Solo se puede mandar a cuentas ya verificadas */}
              {['profesional', 'clinica', 'alumnx'].includes(usuarioEditando.rol) && (
                <div className="pt-6 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={handleReenviarAprobacion}
                    disabled={reenviandoAprobacion || !usuarioEditando.email || !usuarioEditando.verificada}
                    aria-busy={reenviandoAprobacion}
                    className="px-4 py-2.5 bg-white border border-[#2D6A6A] text-[#2D6A6A] font-bold text-[12px] uppercase tracking-widest hover:bg-[#2D6A6A] hover:text-white rounded-xl transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {reenviandoAprobacion && <CirculoCarga className="w-4 h-4" />}
                    Reenviar mail de aprobación
                  </button>
                  {!usuarioEditando.verificada && (
                    <p className="text-[12px] text-[#666666] mt-2 font-medium">Esta cuenta todavía no está verificada</p>
                  )}
                  {avisoAprobacion && (
                    <p role="status" className={`text-[12px] font-semibold mt-2 break-words ${avisoAprobacion.tipo === 'ok' ? 'text-green-600' : 'text-red-500'}`}>{avisoAprobacion.texto}</p>
                  )}
                </div>
              )}

              <div className="pt-6 border-t border-gray-100 flex justify-end gap-3">
                <button 
                  type="button" 
                  onClick={cerrarEditor}
                  className="px-6 py-3 text-[#666666] font-bold text-[12px] uppercase tracking-widest hover:bg-gray-100 rounded-xl transition-all"
                >
                  Cancelar
                </button>
                <button aria-busy={guardando} 
                  type="submit"
                  disabled={guardando}
                  className="px-6 py-3 bg-[#2D6A6A] text-white font-bold text-[12px] uppercase tracking-widest hover:bg-[#1A3D3D] rounded-xl transition-all shadow-md flex items-center gap-2 disabled:opacity-60"
                >
                  {guardando ? <CirculoCarga className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// Palabras que suelen escribirse sin tilde (se comparan en minúscula)
const TILDES = {
  clinica: 'clínica', clinico: 'clínico', clinicas: 'clínicas', medica: 'médica', medico: 'médico',
  nutricion: 'nutrición', radiologia: 'radiología', cardiologia: 'cardiología', dermatologia: 'dermatología',
  nefrourologia: 'nefrourología', nefrologia: 'nefrología', urologia: 'urología', neonatologia: 'neonatología',
  pediatria: 'pediatría', anestesiologia: 'anestesiología', diagnostico: 'diagnóstico', compania: 'compañía',
  cirugia: 'cirugía', oftalmologia: 'oftalmología', odontologia: 'odontología', etologia: 'etología',
  oncologia: 'oncología', endocrinologia: 'endocrinología', traumatologia: 'traumatología', fisiatria: 'fisiatría',
  ecografia: 'ecografía', otologia: 'otología', gastroenterologia: 'gastroenterología', endoscopia: 'endoscopía',
  reproduccion: 'reproducción', rehabilitacion: 'rehabilitación', neurologia: 'neurología', imagenes: 'imágenes',
  infectologia: 'infectología', hematologia: 'hematología', citologia: 'citología', patologia: 'patología',
  geriatria: 'geriatría', acupuntura: 'acupuntura', homeopatia: 'homeopatía', ozonoterapia: 'ozonoterapia',
  felinos: 'felinos', exoticos: 'exóticos', exotico: 'exótico', medicina: 'medicina', integrativa: 'integrativa',
  fisioterapia: 'fisioterapia', alimentacion: 'alimentación', produccion: 'producción', fauna: 'fauna'
};

// Pone tildes, saca palabras repetidas seguidas y deja todo prolijo
const corregirEspecialidad = (texto = '') => {
  let t = String(texto).trim().replace(/\s+/g, ' ');
  if (!t) return t;
  // Si está todo en mayúsculas, lo pasamos a minúsculas para después capitalizar
  if (t === t.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{3,}/.test(t)) t = t.toLowerCase();
  // Tildes palabra por palabra, respetando si arrancaba con mayúscula
  t = t.replace(/[A-Za-zÁÉÍÓÚáéíóúÑñÜü]+/g, (palabra) => {
    const arreglada = TILDES[palabra.toLowerCase()];
    if (!arreglada) return palabra;
    return palabra[0] === palabra[0].toUpperCase() ? arreglada[0].toUpperCase() + arreglada.slice(1) : arreglada;
  });
  // Frases repetidas seguidas: "de animales de animales" → "de animales"
  t = t.replace(/\b((?:\S+\s+){1,3}?\S+)\s+\1\b/gi, '$1');
  // Barras con espacios desparejos: "blandos/ Clínica" → "blandos / clínica"
  // Solo cuando hay letras de los dos lados ("Guardia 24/7" queda igual)
  t = t.replace(/([A-Za-zÁÉÍÓÚáéíóúÑñÜü])\s*\/\s*(?=[A-Za-zÁÉÍÓÚáéíóúÑñÜü])/g, '$1 / ');
  // Sin punto al final
  t = t.replace(/[.\s]+$/, '');
  // Primera letra en mayúscula
  return t.charAt(0).toUpperCase() + t.slice(1);
};

// Nombres y apellidos: saca palabras repetidas ("Mattiaccio Mattiaccio") y espacios de más
const corregirNombre = (texto = '') => {
  const t = String(texto).trim().replace(/\s+/g, ' ');
  return t.replace(/\b(\S+)(\s+\1\b)+/gi, '$1');
};

const CAMPOS_TEXTO = [
  { campo: 'especialidad', etiqueta: 'Especialidad', corregir: corregirEspecialidad },
  { campo: 'nombre', etiqueta: 'Nombre', corregir: corregirNombre },
  { campo: 'apellido', etiqueta: 'Apellido', corregir: corregirNombre }
];

// Revisa los textos que escribió cada profesional (especialidad, nombre y apellido) y propone
// una versión corregida: tildes, mayúsculas, palabras repetidas y puntos sueltos. Se aplica todo junto.
function RevisarTextos() {
  const [abierto, setAbierto] = useState(false);
  const [propuestas, setPropuestas] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState('');

  const cargar = async () => {
    setCargando(true);
    setAviso('');
    try {
      const snap = await getDocs(collection(db, 'profesionales'));
      const lista = [];
      snap.docs.forEach((d) => {
        const p = d.data();
        const quien = `${p.nombre || ''} ${p.apellido || ''}`.trim() || d.id;
        CAMPOS_TEXTO.forEach(({ campo, etiqueta, corregir }) => {
          const actual = typeof p[campo] === 'string' ? p[campo] : '';
          if (!actual.trim()) return;
          const propuesta = corregir(actual);
          if (propuesta !== actual) lista.push({ clave: `${d.id}-${campo}`, id: d.id, quien, campo, etiqueta, actual, propuesta, elegida: true });
        });
      });
      lista.sort((a, b) => a.quien.localeCompare(b.quien));
      setPropuestas(lista);
    } catch (e) {
      console.error('Error cargando perfiles:', e);
      setAviso('No se pudieron cargar los perfiles. Probá de nuevo.');
    } finally {
      setCargando(false);
    }
  };

  const abrir = () => {
    setAbierto(!abierto);
    if (!abierto) cargar();
  };

  const elegidas = propuestas.filter((p) => p.elegida && p.propuesta.trim());
  const cambiar = (clave, cambios) => setPropuestas((prev) => prev.map((p) => (p.clave === clave ? { ...p, ...cambios } : p)));

  // Guarda todas las correcciones elegidas de una sola vez
  const aplicar = async () => {
    if (!elegidas.length) return;
    if (!window.confirm(`¿Aplicar ${elegidas.length} correcciones en los perfiles?`)) return;
    setGuardando(true);
    try {
      for (let i = 0; i < elegidas.length; i += 400) {
        const tanda = writeBatch(db);
        elegidas.slice(i, i + 400).forEach((p) => tanda.update(doc(db, 'profesionales', p.id), { [p.campo]: p.propuesta.trim() }));
        await tanda.commit();
      }
      setAviso(`Listo: se corrigieron ${elegidas.length} textos.`);
      await cargar();
    } catch (e) {
      console.error('Error aplicando correcciones:', e);
      setAviso('Algo falló al guardar. Probá de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    // Versión compacta: solo el título; al tocarla se despliega la lista de correcciones
    <div className="px-4 py-3">
      <button type="button" onClick={abrir} aria-expanded={abierto} className="w-full flex items-center gap-3 text-left">
        <div className="w-8 h-8 rounded-lg bg-[#2D6A6A]/10 flex items-center justify-center shrink-0"><SpellCheck className="w-4 h-4 text-[#2D6A6A]" /></div>
        <h3 className="flex-1 min-w-0 font-['Montserrat'] font-bold text-[#1A3D3D] text-[14px]">Revisar textos de perfiles</h3>
        <ChevronDown className={`w-4 h-4 text-[#2D6A6A] shrink-0 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>

      {abierto && (
        <div className="mt-4">
          {aviso && <p className="mb-3 bg-[#E3F1EF] text-[#1A3D3D] text-[13px] font-semibold rounded-xl px-4 py-3">{aviso}</p>}
          {cargando ? (
            <div className="flex justify-center py-8"><CirculoCarga className="w-6 h-6" marca /></div>
          ) : propuestas.length === 0 ? (
            <p className="text-[14px] text-[#666666] text-center py-6">No hay textos para corregir. Todo prolijo.</p>
          ) : (
            <>
              <div className="border border-gray-100 rounded-2xl divide-y divide-gray-100 max-h-[480px] overflow-y-auto">
                {propuestas.map((p) => (
                  <label key={p.clave} className="flex items-start gap-3 p-3 cursor-pointer">
                    <input type="checkbox" checked={p.elegida} onChange={(e) => cambiar(p.clave, { elegida: e.target.checked })} className="mt-1.5 w-4 h-4 accent-[#2D6A6A]" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-bold text-[#2D6A6A]">{p.quien} · {p.etiqueta}</p>
                      <p className="text-[13px] text-[#999999] line-through mt-0.5 break-words">{p.actual}</p>
                      <input type="text" value={p.propuesta} onChange={(e) => cambiar(p.clave, { propuesta: e.target.value })} className="mt-1 w-full text-[14px] text-[#1A3D3D] font-medium border border-gray-200 focus:border-[#2D6A6A] outline-none rounded-lg px-3 py-2" />
                    </div>
                  </label>
                ))}
              </div>
              <div className="flex justify-end mt-3">
                <button aria-busy={guardando} type="button" onClick={aplicar} disabled={!elegidas.length || guardando} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white text-[13px] font-bold disabled:opacity-40">
                  {guardando ? <CirculoCarga className="w-4 h-4" /> : <Save className="w-4 h-4" />} Aplicar {elegidas.length || ''}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------
// LISTA DE ESPERA DE PROVEEDORES
// Las anotaciones se guardan en "reportes" con lugar 'lista-espera-proveedores' y en "detalle"
// el texto «nombre · rubro · contacto» (las viejas pueden traer al final Instagram o web).
// ------------------------------------------------------------

// Separa el texto guardado en nombre, rubro y contacto (WhatsApp +549… o mail)
function leerAnotacion(detalle = '') {
  const partes = String(detalle).split(' · ').map((t) => t.trim()).filter(Boolean);
  const posContacto = partes.findIndex((t) => /^\+549\d{10}$/.test(t) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t));
  if (posContacto === -1) return { nombre: partes[0] || '', rubro: partes.slice(1).join(' · '), contacto: '', via: '' };
  const contacto = partes[posContacto];
  return {
    nombre: posContacto > 0 ? partes[0] : '',
    rubro: posContacto > 1 ? partes.slice(1, posContacto).join(' · ') : '',
    contacto,
    via: contacto.includes('@') ? 'mail' : 'whatsapp',
    // Las anotaciones viejas traían Instagram o web después del contacto
    referencia: partes.slice(posContacto + 1).join(' · ')
  };
}

// +5492994123456 → "+54 9 299 412-3456" (más fácil de leer)
const mostrarWhatsapp = (n) => {
  const d = n.replace(/^\+549/, '');
  return `+54 9 ${d.slice(0, d.length - 7)} ${d.slice(-7, -4)}-${d.slice(-4)}`;
};

const fechaAnotacion = (marca) => (marca?.toDate ? marca.toDate().toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

// Una empresa anotada: nombre, rubro, fecha y su contacto (WhatsApp con link wa.me, o mail)
function Fila({ f }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
      <div className="flex-1 min-w-[200px]">
        <p className="text-[14px] font-bold text-[#1A3D3D] break-words">{f.nombre || 'Sin nombre'}</p>
        <p className="text-[13px] text-[#666666]">{f.rubro || 'Sin rubro'} · {fechaAnotacion(f.fecha)}</p>
        {f.referencia && <p className="text-[12px] text-[#666666] break-words">Ref: {f.referencia}</p>}
      </div>
      {f.via === 'whatsapp' ? (
        <a href={`https://wa.me/${f.contacto.replace(/\D/g, '')}`} target="_blank" rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2D6A6A] hover:underline">
          <MessageCircle className="w-4 h-4" /> {mostrarWhatsapp(f.contacto)}
        </a>
      ) : f.via === 'mail' ? (
        <a href={`mailto:${f.contacto}`} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2D6A6A] hover:underline break-all">
          <Mail className="w-4 h-4 shrink-0" /> {f.contacto}
        </a>
      ) : null}
    </li>
  );
}

function ListaEsperaProveedores({ abrirAlEntrar = false }) {
  const [abierto, setAbierto] = useState(abrirAlEntrar);
  const [lista, setLista] = useState(null); // null = todavía no se cargó
  const [error, setError] = useState('');
  const [copiado, setCopiado] = useState(''); // 'numeros' | 'mails' | ''

  const cargar = async () => {
    setError('');
    try {
      const snap = await getDocs(query(collection(db, 'reportes'), where('lugar', '==', 'lista-espera-proveedores')));
      const filas = snap.docs
        .map((d) => ({ id: d.id, fecha: d.data().fecha, ...leerAnotacion(d.data().detalle) }))
        // Ordenadas por nombre (y las sin nombre al final)
        .sort((a, b) => (a.nombre || '~').localeCompare(b.nombre || '~', 'es'));
      setLista(filas);
    } catch (e) {
      console.error('Error cargando la lista de espera:', e);
      setError('No se pudo cargar la lista de espera. Probá de nuevo.');
      setLista([]);
    }
  };

  const abrir = () => {
    setAbierto(!abierto);
    if (!abierto) cargar();
  };

  // Si se llega desde el aviso al celu (?ver=lista-espera), el bloque arranca abierto y cargado
  useEffect(() => {
    if (abrirAlEntrar) cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const porWhatsapp = (lista || []).filter((f) => f.via === 'whatsapp');
  const porMail = (lista || []).filter((f) => f.via === 'mail');
  const sinContacto = (lista || []).filter((f) => !f.via);

  // Todos los mails en copia oculta (CCO), para que no se vean entre ellos
  // (los mails ya están limpios al guardarse: van tal cual, sin codificar la @)
  const mailATodos = `mailto:?bcc=${porMail.map((f) => f.contacto).join(',')}`;

  // Copia la lista (uno por renglón) y muestra «Copiados» un ratito
  const copiar = async (que, texto) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(que);
      setTimeout(() => setCopiado(''), 2500);
    } catch {
      setError('No se pudo copiar. Probá de nuevo.');
    }
  };


  const claseBoton = 'inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white text-[13px] font-bold transition-colors';

  return (
    // Cerrado por defecto: solo el título; al tocarlo se despliega la lista
    <div className="px-4 py-3">
      <button type="button" onClick={abrir} aria-expanded={abierto} className="w-full flex items-center gap-3 text-left">
        <div className="w-8 h-8 rounded-lg bg-[#2D6A6A]/10 flex items-center justify-center shrink-0"><Store className="w-4 h-4 text-[#2D6A6A]" /></div>
        <h3 className="flex-1 min-w-0 font-['Montserrat'] font-bold text-[#1A3D3D] text-[14px]">
          Lista de espera de proveedores{lista ? ` · ${lista.length}` : ''}
        </h3>
        <ChevronDown className={`w-4 h-4 text-[#2D6A6A] shrink-0 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>

      {abierto && (
        <div className="mt-4 space-y-5">
          {error && <p className="bg-red-50 text-red-700 text-[13px] font-semibold rounded-xl px-4 py-3" role="alert">{error}</p>}
          {lista === null ? (
            <div className="flex justify-center py-8"><CirculoCarga className="w-6 h-6" marca /></div>
          ) : lista.length === 0 ? (
            !error && <p className="text-[14px] text-[#666666] text-center py-6">Todavía no se anotó nadie.</p>
          ) : (
            <>
              {/* Grupo WhatsApp */}
              <section>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h4 className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-widest text-[#666666]"><MessageCircle className="w-4 h-4" /> WhatsApp · {porWhatsapp.length}</h4>
                  {porWhatsapp.length > 0 && (
                    <button type="button" onClick={() => copiar('numeros', porWhatsapp.map((f) => f.contacto).join('\n'))} className={claseBoton}>
                      {copiado === 'numeros' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copiado === 'numeros' ? 'Copiados' : 'Copiar todos los números'}
                    </button>
                  )}
                </div>
                {porWhatsapp.length === 0 ? <p className="text-[13px] text-[#666666]">Nadie eligió WhatsApp.</p> : (
                  <ul className="border border-gray-100 rounded-2xl divide-y divide-gray-100">{porWhatsapp.map((f) => <Fila key={f.id} f={f} />)}</ul>
                )}
              </section>

              {/* Grupo Mail */}
              <section>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h4 className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-widest text-[#666666]"><Mail className="w-4 h-4" /> Mail · {porMail.length}</h4>
                  {porMail.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => copiar('mails', porMail.map((f) => f.contacto).join(', '))} className={claseBoton}>
                        {copiado === 'mails' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copiado === 'mails' ? 'Copiados' : 'Copiar todos los mails'}
                      </button>
                      <a href={mailATodos} className={claseBoton}><Mail className="w-4 h-4" /> Escribirles a todos</a>
                    </div>
                  )}
                </div>
                {porMail.length === 0 ? <p className="text-[13px] text-[#666666]">Nadie eligió mail.</p> : (
                  <ul className="border border-gray-100 rounded-2xl divide-y divide-gray-100">{porMail.map((f) => <Fila key={f.id} f={f} />)}</ul>
                )}
              </section>

              {/* Anotaciones viejas o raras sin un contacto que se entienda */}
              {sinContacto.length > 0 && (
                <section>
                  <h4 className="text-[12px] font-bold uppercase tracking-widest text-[#666666] mb-2">Sin contacto claro · {sinContacto.length}</h4>
                  <ul className="border border-gray-100 rounded-2xl divide-y divide-gray-100">{sinContacto.map((f) => <Fila key={f.id} f={f} />)}</ul>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
