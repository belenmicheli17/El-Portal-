import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { db, storage, registrarEvento } from '../firebase';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytesResumable, uploadString, getDownloadURL, deleteObject } from 'firebase/storage';
import { direccionCorta, vieneDeBolsa, olvidarVieneDeBolsa, rutaFormularioBolsa } from '../utils/bolsa';
import { guardarContactoProfesional, leerContactoProfesional } from '../utils/contactoPrivado';
import { BotonCompartirPerfil, armarClaseBoton } from '../components/CompartirPerfil';
import {
  Camera, Check, Search, MapPin, Trash2, X, Plus, Clock,
  Stethoscope, Home, Crop, ChevronRight, FileCheck, Upload, CheckCircle2,
  Building2, MessageCircle, LogOut, AlertCircle, ChevronDown,
  AlertTriangle, ArrowUp, ArrowDown, Image as ImageIcon
} from 'lucide-react';
import especialidadesData from '../data/especialidades.json';
import provincias from '../data/provincias.js';
import animalesData from '../data/animales.json';
import { generarSlugUnico } from '../utils/slugUnico';
import { SelectorServicios, normalizarServicios } from '../components/editor/EditorComponents';
import CirculoCarga from '../components/CirculoCarga';
import CartelAvisoVerificacion from '../components/CartelAvisoVerificacion';
import TarjetaAvisosAlta from '../components/TarjetaAvisosAlta';
import AyudaSobreMi from '../components/AyudaSobreMi';
import { esIOS, estaInstalada } from '../utils/instalarApp';
import AvisoCampo from '../components/AvisoCampo';
import { irAlCampo } from '../utils/irAlCampo';
import { PROFESIONAL, pasoParaRetomarCon } from '../data/pasosOnboarding';
import { coincideBusqueda } from '../utils/busquedaTolerante';
import ZonaArrastre, { OArrastrar } from '../components/ZonaArrastre';

// Para cada mensaje de error, a qué campo llevar la pantalla (selector o texto de la etiqueta)
const CAMPO_DEL_ERROR = [
  ['nombre y apellido', 'Nombre'],
  ['segunda matrícula', 'Número de matrícula'],
  ['matrícula', '#ob-mat'],
  ['foto de tu título', 'Foto de tu título'],
  ['especialidad principal', '#ob-esp'],
  ['al menos un servicio', 'Servicios que ofrecés'],
  ['logro', ''],
  ['whatsapp', 'Tu WhatsApp'],
  ['forma de atención', 'Cómo y dónde atendés'],
  ['lista de google', 'Atiendo en consultorio'],
  ['email', '#ob-email'],
  ['presentación', '#ob-bio']
];
const dondeDelError = (mensaje) => (CAMPO_DEL_ERROR.find(([pista]) => String(mensaje).toLowerCase().includes(pista)) || [])[1] || '';

// ==========================================
// CONSTANTES DEL CUESTIONARIO
// ==========================================
// El orden, la versión y los nombres de los pasos viven en src/data/pasosOnboarding.js
// (así el panel admin usa los mismos nombres para «Registros a medias»)
const { TOTAL_PASOS, ORDEN, TITULOS } = PROFESIONAL;
const VERSION_ORDEN = PROFESIONAL.VERSION_ORDEN;
// Dónde retoma alguien que dejó el cuestionario a medias
const pasoParaRetomar = (usuario) => pasoParaRetomarCon(PROFESIONAL, usuario);

const SUBTITULOS = [
  'Empecemos por lo básico. Así te van a ver los tutores.',
  'Verificamos tu matrícula para que los tutores confíen en tu perfil.',
  'Contanos a qué te dedicás. Lo podés cambiar cuando quieras.',
  'Tus títulos, posgrados y logros. Le dan confianza a tutores y colegas.',
  'Sumá los lugares donde atendés. Los tutores te encuentran por zona.',
  'Elegí cómo y quién puede contactarte.',
  'Una presentación corta, con tus palabras.',
  'Fotos de tu lugar de trabajo, congresos o equipo. Podés sumar más después.',
  'Mostrá casos que hayas resuelto. Podés sumar más después.'
];

// Desde este paso en adelante se puede "Completar después"
const PRIMER_PASO_OPCIONAL = 7;
const LIMITE_GALERIA = 15;
const LIMITE_CASOS = 6;
const LIMITE_FOTOS_CASO = 6;

// Opciones de la pregunta "¿Cómo llegaste hasta acá?"
const OPCIONES_LLEGADA = [
  'Me escribieron del Portal', 'Un colega me lo recomendó',  'Instagram', 'Facebook', 'Google',
  'Congreso, curso o evento', 'Publicidad', 'Otro'
];

// Estilos reutilizables (mismos que el manual de marca: inputs Ceniza, rounded-2xl, ring esmeralda)
const CLASE_INPUT = "w-full bg-[#F4F7F7] border border-transparent rounded-2xl px-5 py-4 text-[17px] font-medium text-[#1A3D3D] outline-none transition-all duration-300 ease-in-out focus:bg-white focus:border-[#2D6A6A] focus:ring-4 focus:ring-[#2D6A6A]/10 placeholder:text-gray-400";
const CLASE_LABEL = "block text-[15px] font-semibold text-[#1A3D3D] mt-5 mb-2";
// Igual que el input pero SIN ancho completo: para el selector corto de MP / MN
const CLASE_SELECT_CORTO = "w-24 shrink-0 bg-[#F4F7F7] border border-transparent rounded-2xl px-4 py-4 text-[17px] font-bold text-[#1A3D3D] outline-none transition-all duration-300 ease-in-out focus:bg-white focus:border-[#2D6A6A] focus:ring-4 focus:ring-[#2D6A6A]/10";
const CLASE_AYUDA = "text-[15px] md:text-sm text-[#666666] mt-2 leading-normal";
// Asterisco rojo para marcar los campos obligatorios
const Obligatorio = () => <span className="text-red-500" aria-hidden="true"> *</span>;
const CLASE_BTN_PRIMARIO = "bg-[#2D6A6A] text-white rounded-xl px-4 md:px-7 py-4 text-[15px] md:text-[13px] font-bold uppercase tracking-[0.15em] shadow-md transition-all duration-300 ease-in-out hover:bg-[#1A3D3D] hover:-translate-y-1 hover:shadow-xl disabled:opacity-60 disabled:hover:translate-y-0 disabled:cursor-not-allowed flex items-center justify-center gap-2";
const CLASE_BTN_VOLVER = "bg-white text-[#666666] border border-gray-200 rounded-xl px-4 md:px-5 py-4 text-[15px] md:text-[13px] font-bold uppercase tracking-[0.15em] transition-all duration-300 ease-in-out hover:border-[#2D6A6A] hover:text-[#1A3D3D] disabled:opacity-60";
const CLASE_BTN_TEXTO = "text-[#2D6A6A] text-[15px] md:text-[12px] font-bold uppercase tracking-[0.12em] px-2 py-3 transition-all duration-300 ease-in-out hover:text-[#1A3D3D] disabled:opacity-60";
const CLASE_BTN_SECUNDARIO = "bg-white text-[#1A3D3D] border border-gray-200 rounded-xl px-4 py-3 text-[15px] md:text-[12px] font-bold uppercase tracking-[0.12em] transition-all duration-300 ease-in-out hover:border-[#2D6A6A] disabled:opacity-60";
const CLASE_CHIP = "border rounded-xl px-3.5 py-2.5 text-[15px] font-medium transition-all duration-300 ease-in-out";

// TikTok: se guarda la URL completa, igual que Instagram
const tiktokAURL = (usuario) => {
  const limpio = String(usuario || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?tiktok\.com\/@?/i, '').replace(/\/.*$/, '');
  return limpio ? `https://www.tiktok.com/@${limpio}` : '';
};
// Y al revés: de la URL guardada vuelve a quedar solo el usuario
const tiktokAUsuario = (valor) => String(valor || '').replace(/^https?:\/\/(www\.)?tiktok\.com\/@?/i, '').replace(/\/.*$/, '').replace(/^@/, '');

// Estado inicial de todo lo que se carga en el cuestionario
const ESTADO_INICIAL = {
  nombre: '', apellido: '', foto: '', fotosPerfil: [], tituloGenero: '',
  tipo: 'MP', mat: '', m2: false, mat2: '',
  prov: provincias[0] || 'Buenos Aires',
  tituloPath: '', tituloNombre: '',
  esp: '', servicios: {},    // mismo formato que el editor: { grupoId: { activo, subOpcionesSeleccionadas, desc, serviciosPersonalizados } }
  trayectoria: [],           // [{ id, titulo, desc, extra }]
  dom: false, wa: '',        // wa: solo los dígitos, sin el 54
  zonas: [],                 // mismo formato que el editor: [{ id, nombre, clinicas: [...] }]
  email: '', emailV: 'todos', waV: 'todos',
  ig: '', tiktok: '', linkedin: '', facebook: '', bio: '',
  galeria: [],               // [{ id, url, epigrafe, storagePath, esSensible }]
  casos: [],                 // [{ id, nombre, patologia, desc, fotos: [url] }]
  animalesExoticos: [], animalesCampo: [],
  comoLlego: '', comoLlegoOtro: ''
};

// ==========================================
// FUNCIONES AUXILIARES
// ==========================================

// Saca acentos y pasa a minúsculas (para buscar sin que importen las tildes)
const normalizar = (texto) => String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Cuenta solo los números de un texto
const contarDigitos = (texto) => String(texto || '').replace(/\D/g, '').length;

// Pone mayúscula inicial en cada palabra, dejando "de", "del", "la" en minúscula
const capitalizarNombre = (texto) => texto.replace(/\S+/g, (palabra, indice) => {
  const minuscula = palabra.toLowerCase();
  if (indice > 0 && ['de', 'del', 'la', 'las', 'los', 'y', 'da', 'di', 'van', 'von'].includes(minuscula)) return minuscula;
  return palabra.charAt(0).toUpperCase() + palabra.slice(1);
});

// Arma la dirección amigable del perfil a partir del nombre (igual que el editor)
const generarSlug = (texto) => texto
  .toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/(^-|-$)+/g, '');

// El mockup usa "Solo colegas"; en la base de datos el editor guarda "registrados"
const visibilidadADB = (valor) => (valor === 'colegas' ? 'registrados' : valor);
const visibilidadAPantalla = (valor) => (valor === 'registrados' ? 'colegas' : valor === 'nadie' ? 'nadie' : 'todos');

// Instagram: el editor guarda la URL completa
const instagramAURL = (usuario) => {
  const limpio = (usuario || '').trim().replace(/^@/, '');
  return limpio ? `https://instagram.com/${limpio}` : '';
};
const instagramAUsuario = (valor) => {
  if (!valor) return '';
  if (valor.startsWith('http')) return valor.replace(/\/+$/, '').split('/').pop().replace(/^@/, '');
  return valor.replace(/^@/, '');
};

// LinkedIn y Facebook: se guarda el link completo (si falta el https://, se lo agregamos)
const normalizarLink = (valor) => {
  const v = String(valor || '').trim();
  if (!v) return '';
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
};

// Recorta la foto al centro, en cuadrado, y la achica para que pese poco
const prepararFotoCuadrada = (archivo, lado = 400) => new Promise((resolve, reject) => {
  const lector = new FileReader();
  lector.onerror = reject;
  lector.onload = (evento) => {
    const imagen = new Image();
    imagen.onerror = reject;
    imagen.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = lado;
      canvas.height = lado;
      const ctx = canvas.getContext('2d');
      const ladoOrigen = Math.min(imagen.width, imagen.height);
      const sx = (imagen.width - ladoOrigen) / 2;
      const sy = (imagen.height - ladoOrigen) / 2;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, lado, lado);
      ctx.drawImage(imagen, sx, sy, ladoOrigen, ladoOrigen, 0, 0, lado, lado);
      resolve(canvas.toDataURL('image/jpeg', 0.88));
    };
    imagen.src = evento.target.result;
  };
  lector.readAsDataURL(archivo);
});

// Achica una foto (sin recortarla) para que no pese de más: máximo 1400 px de lado
const prepararFotoGrande = (archivo, maximo = 1400) => new Promise((resolve, reject) => {
  const lector = new FileReader();
  lector.onerror = reject;
  lector.onload = (evento) => {
    const imagen = new Image();
    imagen.onerror = reject;
    imagen.onload = () => {
      let ancho = imagen.width;
      let alto = imagen.height;
      if (ancho > maximo) { alto = (alto * maximo) / ancho; ancho = maximo; }
      if (alto > maximo) { ancho = (ancho * maximo) / alto; alto = maximo; }
      const canvas = document.createElement('canvas');
      canvas.width = ancho;
      canvas.height = alto;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, ancho, alto);
      ctx.drawImage(imagen, 0, 0, ancho, alto);
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    imagen.src = evento.target.result;
  };
  lector.readAsDataURL(archivo);
});

// Carga Google Maps (Places) una sola vez. Si ya está cargado en la página, lo reutiliza.
const cargarGoogleMaps = () => new Promise((resolve, reject) => {
  if (window.google?.maps?.places) { resolve(); return; }

  const scriptExistente = document.querySelector('script[src*="maps.googleapis.com/maps/api/js"]');
  if (!scriptExistente) {
    const clave = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    if (!clave) { reject(new Error('Falta VITE_GOOGLE_MAPS_API_KEY')); return; }
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${clave}&libraries=places&language=es`;
    script.async = true;
    script.onerror = () => reject(new Error('No se pudo cargar Google Maps'));
    document.head.appendChild(script);
  }

  // Esperamos hasta 15 segundos a que Google termine de cargar
  let intentos = 0;
  const reloj = setInterval(() => {
    intentos += 1;
    if (window.google?.maps?.places) { clearInterval(reloj); resolve(); }
    else if (intentos > 75) { clearInterval(reloj); reject(new Error('Google Maps tardó demasiado')); }
  }, 200);
});

// De los datos que devuelve Google, saca la localidad para armar la zona automática
const zonaDesdeComponentes = (componentes = []) => {
  const buscar = (tipo) => componentes.find((c) => c.types.includes(tipo))?.long_name;
  return buscar('locality') || buscar('administrative_area_level_2') || buscar('administrative_area_level_1') || '';
};

// Del mismo dato de Google saca el barrio: si Google lo tiene (ej: Palermo) usa ese,
// y si no, usa la localidad (ej: Castelar). Es lo que va en el campo "barrio" del editor.
const barrioDesdeComponentes = (componentes = []) => {
  const buscar = (tipo) => componentes.find((c) => c.types.includes(tipo))?.long_name;
  return buscar('sublocality_level_1') || buscar('sublocality') || buscar('neighborhood') || buscar('locality') || '';
};


// Guarda solo los campos indicados y reemplaza su contenido completo (así no quedan restos viejos)
const guardarCampos = (coleccion, uid, datos) =>
  setDoc(doc(db, coleccion, uid), datos, { mergeFields: Object.keys(datos) });

// ==========================================
// COMPONENTES CHICOS
// ==========================================

// Barra de pasos: círculos unidos por una línea con flechita. Solo el paso actual muestra su nombre.
// Si se pasa "onIrAPaso" (al corregir una solicitud rechazada), cada círculo se puede tocar.
function BarraPasos({ paso, onIrAPaso }) {
  const nombres = ORDEN.map((etapa) => ['Datos', 'Matrícula', 'Especialidad', 'Trayectoria', 'Dónde atendés', 'Contacto', 'Sobre vos', 'Galería', 'Casos'][etapa]);

  return (
    <div className="flex items-start mb-8 md:mb-14 md:pt-7">
      {nombres.map((nombre, i) => {
        const completado = paso >= TOTAL_PASOS || i < paso;
        const activo = i === paso && paso < TOTAL_PASOS;
        return (
          <React.Fragment key={nombre}>
            <div
              className={`relative shrink-0 ${onIrAPaso ? 'cursor-pointer' : ''}`}
              onClick={onIrAPaso ? () => onIrAPaso(i) : undefined}
              role={onIrAPaso ? 'button' : undefined}
              aria-label={onIrAPaso ? `Ir al paso ${i + 1}` : undefined}
            >
              <div
                className={`w-7 h-7 md:w-9 md:h-9 rounded-full border-2 md:border-4 border-white flex items-center justify-center text-[11px] md:text-[13px] font-bold transition-all duration-300 ${
                  activo ? 'bg-[#1A3D3D] text-white scale-110 shadow-lg shadow-[#1A3D3D]/30'
                  : completado ? 'bg-[#2D6A6A] text-white'
                  : 'bg-white text-gray-400 ring-2 ring-inset ring-gray-200'
                }`}
              >
                {completado ? <Check className="w-3.5 h-3.5 md:w-4 md:h-4" strokeWidth={3} /> : i + 1}
              </div>
              <span className={`hidden md:block absolute left-1/2 -translate-x-1/2 w-28 text-center text-[15px] md:text-[12px] font-bold leading-tight transition-colors duration-300 ${i % 2 === 0 ? 'bottom-full mb-2' : 'top-full mt-2'} ${activo || completado ? 'text-[#1A3D3D]' : 'text-gray-400'}`}>
                {nombre}
              </span>
            </div>

            {/* Línea que une un paso con el siguiente (se pinta de esmeralda al avanzar) */}
            {i < TOTAL_PASOS - 1 && (
              <div className="flex-1 min-w-0 h-7 md:h-9 flex items-center">
                <div className="w-full h-1 bg-gray-200 overflow-hidden">
                  <div className="h-full bg-[#2D6A6A] transition-all duration-500" style={{ width: i < paso ? '100%' : '0%' }} />
                </div>
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

// Tarjeta en vivo (versión provisoria, parecida a la de la cartilla)
function TarjetaViva({ datos, paso }) {
  const nombreCompleto = `${datos.nombre.trim()} ${datos.apellido.trim()}`.trim();

  const pasosCompletos = [
    datos.nombre.trim() && datos.apellido.trim(),
    contarDigitos(datos.mat) >= 3 && datos.tituloPath,
    datos.esp.trim(),
    datos.trayectoria.some((t) => t.titulo.trim()),
    datos.dom || datos.virtual || datos.zonas.length > 0,
    datos.email.trim() || datos.wa.trim() || datos.ig.trim(),
    datos.bio.trim().length >= 30,
    datos.galeria.length > 0,
    datos.casos.length > 0
  ].filter(Boolean).length;
  const porcentaje = Math.round((pasosCompletos / TOTAL_PASOS) * 100);

  return (
    <div>
      <p className="text-[18px] font-bold text-[#1A3D3D] mb-5">Así te van a ver los tutores</p>
      <article className="relative bg-white border border-gray-100 rounded-[24px] px-4 pt-5 pb-4 text-center shadow-sm">
        {datos.dom && (
          <div className="absolute -top-3.5 right-3.5 w-10 h-10 rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
            <Home className="w-5 h-5" strokeWidth={1.5} />
          </div>
        )}
        {datos.foto ? (
          <img src={datos.foto} alt="Tu foto" className="w-14 h-14 rounded-full object-cover mx-auto" />
        ) : (
          <div className="w-14 h-14 rounded-full bg-[#FFF5EE] border border-[#FFE4D6] text-[#df803b] flex items-center justify-center mx-auto">
            <Stethoscope className="w-6 h-6" strokeWidth={1.5} />
          </div>
        )}
        <p className={`font-['Montserrat'] font-extrabold text-[15px] leading-tight mt-2.5 mb-2 break-words ${nombreCompleto ? 'text-[#1A3D3D]' : 'text-[#B4BCBC]'}`}>
          {nombreCompleto || 'Tu nombre'}
        </p>
        <div className="bg-[#F4F7F7] rounded-xl px-2.5 py-2">
          <span className={`text-[15px] md:text-[13px] font-semibold leading-snug ${datos.esp.trim() ? 'text-[#2D6A6A]' : 'text-[#B4BCBC]'}`}>
            {datos.esp.trim() || 'Tu especialidad'}
          </span>
        </div>
        <div className="flex justify-center items-center border-t border-gray-50 mt-2.5 pt-2.5">
          <span className="flex items-center gap-1 text-[15px] md:text-[12px] font-bold text-[#1A3D3D]">
            <MapPin className="w-3.5 h-3.5 text-[#666666]" strokeWidth={1.5} /> {datos.prov}
          </span>
        </div>

        {/* La barra de progreso va adentro de la tarjeta */}
        <div className="border-t border-gray-100 mt-3 pt-3 text-left">
          <div className="flex justify-between text-[15px] md:text-[13px] font-semibold text-[#1A3D3D] mb-1.5">
            <span>Tu perfil</span><span>{porcentaje}%</span>
          </div>
          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-[#4DB6AC] transition-all duration-500" style={{ width: `${porcentaje}%` }} />
          </div>
        </div>
      </article>

      <div className="mt-6 bg-yellow-50 border border-yellow-200 text-yellow-700 rounded-xl px-3 py-2.5 text-[15px] md:text-[13px] font-medium leading-snug flex gap-2">
        <Clock className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{paso >= TOTAL_PASOS ? 'Estamos verificando tu matrícula (24 a 48 hs)' : 'Vas a ver tu perfil público cuando verifiquemos tu matrícula'}</span>
      </div>
    </div>
  );
}

// Campo de WhatsApp con el +54 fijo
function CampoWhatsapp({ id, valor, onCambio }) {
  return (
    <div className="flex items-center bg-[#F4F7F7] rounded-2xl overflow-hidden border border-transparent transition-all duration-300 focus-within:bg-white focus-within:border-[#2D6A6A] focus-within:ring-4 focus-within:ring-[#2D6A6A]/10">
      <span className="px-4 py-4 text-[17px] font-bold text-[#1A3D3D] bg-[#E8EFEF] select-none">+54</span>
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        value={valor}
        onChange={(e) => onCambio(e.target.value.replace(/\D/g, ''))}
        placeholder="911 2345 6789"
        className="flex-1 bg-transparent px-4 py-4 text-[17px] font-medium text-[#1A3D3D] outline-none placeholder:text-gray-400"
      />
    </div>
  );
}

// Selector "¿Quién lo puede ver?" (Todos / Solo colegas / Nadie)
function SelectorVisibilidad({ valor, onCambio }) {
  const opciones = [['todos', 'Todos'], ['colegas', 'Solo colegas'], ['nadie', 'Nadie']];
  const explicacion = {
    todos: 'Cualquier visitante lo puede ver.',
    colegas: 'Solo lo ven colegas con cuenta verificada.',
    nadie: 'No se muestra en tu perfil.'
  };
  return (
    <div>
      <p className="text-[15px] md:text-[13px] font-semibold text-[#666666] mt-3 mb-2">¿Quién lo puede ver?</p>
      <div className="flex gap-2 flex-wrap">
        {opciones.map(([clave, texto]) => (
          <button
            key={clave}
            type="button"
            onClick={() => onCambio(clave)}
            className={`${CLASE_CHIP} ${valor === clave ? 'bg-[#2D6A6A] border-[#2D6A6A] text-white' : 'bg-white border-gray-200 text-[#666666] hover:border-[#2D6A6A]'}`}
          >
            {texto}
          </button>
        ))}
      </div>
      <p className={CLASE_AYUDA}>{explicacion[valor]}</p>
    </div>
  );
}

// Qué significa cada opción de visibilidad (se muestra debajo del campo)
const EXPLICACION_VISIBILIDAD = {
  todos: 'Cualquier visitante lo puede ver.',
  colegas: 'Solo lo ven colegas con cuenta verificada.',
  nadie: 'No se muestra en tu perfil.'
};

// Nombre del campo con los cartelitos "Todo público / Colegas / Nadie".
// En PC van a la derecha del nombre, en la misma línea. En celular van debajo del nombre.
// sinNadie: el mail solo puede ser «Todo público» o «Colegas» (decisión de Belén)
function EtiquetaConVisibilidad({ id, texto, valor, onCambio, sinNadie = false }) {
  const opciones = [['todos', 'Todo público'], ['colegas', 'Colegas'], ...(sinNadie ? [] : [['nadie', 'Nadie']])];
  return (
    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 mt-5 mb-2">
      <label htmlFor={id} className="text-[15px] font-semibold text-[#1A3D3D]">{texto}</label>
      <div className="flex gap-1.5 flex-wrap">
        {opciones.map(([clave, nombre]) => (
          <button
            key={clave}
            type="button"
            onClick={() => onCambio(clave)}
            className={`border rounded-lg px-3 py-1.5 text-[15px] md:text-[13px] font-semibold transition-all duration-300 ease-in-out ${valor === clave ? 'bg-[#2D6A6A] border-[#2D6A6A] text-white' : 'bg-white border-gray-200 text-[#666666] hover:border-[#2D6A6A]'}`}
          >
            {nombre}
          </button>
        ))}
      </div>
    </div>
  );
}

// Buscador de servicios (usa las opciones reales de especialidades.json)
function BuscadorServicios({ seleccion, onAlternar, onAgregarPropio }) {
  const [busqueda, setBusqueda] = useState('');
  const [textoPropio, setTextoPropio] = useState('');
  // Si el desplegable "Ver todos los servicios" está abierto
  const [verTodos, setVerTodos] = useState(false);

  const todasLasOpciones = especialidadesData.flatMap((grupo) =>
    grupo.opciones.map((opcion) => ({ nombre: opcion, grupoId: grupo.id, grupoNombre: grupo.grupo }))
  );

  const textoBuscado = normalizar(busqueda.trim());
  const resultados = textoBuscado.length >= 2
    ? todasLasOpciones.filter((o) => coincideBusqueda(busqueda, o.nombre) || coincideBusqueda(busqueda, o.grupoNombre)).slice(0, 6)
    : [];

  const estaElegido = (nombre) => seleccion.some((s) => s.nombre === nombre);

  return (
    <div>
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-gray-400 pointer-events-none" />
        <input
          type="text"
          value={busqueda}
          onChange={(e) => { setBusqueda(e.target.value); setTextoPropio(''); }}
          placeholder="Buscá: oncología, ecografía…"
          autoComplete="off"
          className={`${CLASE_INPUT} pl-11`}
        />
      </div>

      {/* Paso extra: si agrega un servicio propio, elige a qué grupo pertenece */}
      {textoPropio ? (
        <div className="border border-gray-200 rounded-2xl p-4 mt-3">
          <p className="text-[15px] font-semibold text-[#1A3D3D] mb-1">¿En qué grupo va "{textoPropio}"?</p>
          <p className="text-[15px] md:text-sm text-[#666666] mb-3">Así los tutores lo encuentran cuando filtran.</p>
          <div className="flex flex-wrap gap-2">
            {especialidadesData.map((grupo) => (
              <button
                key={grupo.id}
                type="button"
                onClick={() => { onAgregarPropio(textoPropio, grupo.id); setTextoPropio(''); setBusqueda(''); }}
                className={`${CLASE_CHIP} bg-white border-gray-200 text-[#666666] hover:border-[#2D6A6A]`}
              >
                {grupo.grupo}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setTextoPropio('')} className={`${CLASE_BTN_TEXTO} mt-2`}>Cancelar</button>
        </div>
      ) : textoBuscado.length >= 2 && (
        <div className="border border-gray-200 rounded-2xl overflow-hidden mt-3">
          {resultados.length === 0 && (
            <p className="text-[15px] md:text-sm text-[#666666] px-4 py-3">No encontramos ese servicio entre los predefinidos.</p>
          )}
          {resultados.map((o) => {
            const elegido = estaElegido(o.nombre);
            return (
              <button
                key={`${o.grupoId}-${o.nombre}`}
                type="button"
                onClick={() => onAlternar(o)}
                className={`w-full flex items-center justify-between gap-3 text-left px-4 py-3 border-b border-gray-100 transition-colors ${elegido ? 'bg-[#2D6A6A]/5' : 'bg-white hover:bg-[#F4F7F7]'}`}
              >
                <span>
                  <span className="block text-[15px] font-semibold text-[#1A3D3D]">{o.nombre}</span>
                  <span className="block text-[15px] md:text-[13px] text-gray-400 mt-0.5">{o.grupoNombre}</span>
                </span>
                <span className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 ${elegido ? 'bg-[#1A3D3D] border-[#1A3D3D] text-white' : 'border-gray-300 bg-white'}`}>
                  {elegido && <Check className="w-3 h-3" strokeWidth={3} />}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setTextoPropio(busqueda.trim().charAt(0).toUpperCase() + busqueda.trim().slice(1))}
            className="w-full text-left px-4 py-3 text-[15px] md:text-[14px] font-semibold text-[#2D6A6A] bg-white hover:bg-[#F4F7F7] flex items-center gap-2"
          >
            <Plus className="w-4 h-4" /> Agregar "{busqueda.trim()}" como servicio propio
          </button>
        </div>
      )}

      {/* Desplegable con todos los servicios, agrupados como en el editor */}
      <button
        type="button"
        onClick={() => setVerTodos(!verTodos)}
        className="mt-3 flex items-center gap-1.5 text-[15px] md:text-[14px] font-semibold text-[#2D6A6A] hover:text-[#1A3D3D] transition-colors"
      >
        {verTodos ? 'Ocultar la lista' : 'Ver todos los servicios'}
        <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${verTodos ? 'rotate-180' : ''}`} />
      </button>

      {verTodos && (
        <div className="border border-gray-200 rounded-2xl p-4 mt-3 flex flex-col gap-5 max-h-[420px] overflow-y-auto">
          {especialidadesData.map((grupo) => (
            <div key={grupo.id}>
              <p className="text-[15px] md:text-[12px] font-bold text-gray-400 uppercase tracking-[0.08em] md:tracking-widest mb-2">{grupo.grupo}</p>
              <div className="flex flex-wrap gap-2">
                {grupo.opciones.map((opcion) => {
                  const elegido = estaElegido(opcion);
                  return (
                    <button
                      key={opcion}
                      type="button"
                      onClick={() => onAlternar({ nombre: opcion, grupoId: grupo.id, grupoNombre: grupo.grupo })}
                      className={`${CLASE_CHIP} ${elegido ? 'bg-[#2D6A6A] border-[#2D6A6A] text-white' : 'bg-white border-gray-200 text-[#666666] hover:border-[#2D6A6A]'}`}
                    >
                      {opcion}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {seleccion.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-3">
          {seleccion.map((s) => (
            <button
              key={`${s.grupoId}-${s.nombre}`}
              type="button"
              onClick={() => onAlternar(s)}
              className={`${CLASE_CHIP} bg-[#2D6A6A] border-[#2D6A6A] text-white flex items-center gap-1.5`}
            >
              {s.nombre} <X className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Buscador de lugares con Google Maps (guarda el placeId, igual que el editor)
function BuscadorLugares({ onElegir, texto, setTexto }) {
  const inputRef = useRef(null);
  const onElegirRef = useRef(onElegir);
  onElegirRef.current = onElegir; // siempre apunta a la versión más nueva de la función
  const [estadoMapa, setEstadoMapa] = useState('cargando'); // 'cargando' | 'listo' | 'error'

  useEffect(() => {
    let cancelado = false;
    let autocomplete = null;

    cargarGoogleMaps()
      .then(() => {
        if (cancelado || !inputRef.current) return;
        autocomplete = new window.google.maps.places.Autocomplete(inputRef.current, {
          componentRestrictions: { country: 'ar' },
          fields: ['name', 'formatted_address', 'place_id', 'address_components', 'formatted_phone_number']
        });
        autocomplete.addListener('place_changed', () => {
          const lugar = autocomplete.getPlace();
          if (!lugar || !lugar.place_id) return;
          onElegirRef.current({
            nombre: lugar.name || '',
            direccion: lugar.formatted_address || '',
            placeId: lugar.place_id,
            zona: zonaDesdeComponentes(lugar.address_components),
            barrio: barrioDesdeComponentes(lugar.address_components),
            telefono: lugar.formatted_phone_number || ''
          });
          setTexto('');
          if (inputRef.current) inputRef.current.value = '';
        });
        setEstadoMapa('listo');
      })
      .catch((error) => {
        console.error('Error cargando Google Maps:', error);
        if (!cancelado) setEstadoMapa('error');
      });

    return () => {
      cancelado = true;
      if (autocomplete && window.google?.maps?.event) window.google.maps.event.clearInstanceListeners(autocomplete);
    };
  }, []);

  return (
    <div>
      <style>{`.pac-container { border-radius: 16px; margin-top: 6px; font-family: Inter, sans-serif; z-index: 10000; }`}</style>
      <div className="relative">
        <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-gray-400 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
          placeholder="Buscá por nombre o dirección"
          autoComplete="off"
          className={`${CLASE_INPUT} pl-11`}
        />
      </div>
      {estadoMapa === 'error' ? (
        <p className="text-[15px] md:text-sm text-red-500 font-medium mt-2">No pudimos cargar Google Maps. Probá recargar la página; si seguís sin poder, escribinos a portalveterinario.ar@gmail.com y te ayudamos.</p>
      ) : (
        <p className={CLASE_AYUDA}>Elegí una opción de la lista para confirmar la dirección con Google.</p>
      )}
    </div>
  );
}

// Recortador de foto (el mismo del editor profesional): se arrastra para mover y hay zoom
function RecortadorFoto({ imagen, onAplicar, onCancelar }) {
  const [zoom, setZoom] = useState(1);
  const [posicion, setPosicion] = useState({ x: 0, y: 0 });
  const [arrastrando, setArrastrando] = useState(false);
  const [inicioArrastre, setInicioArrastre] = useState({ x: 0, y: 0 });
  const [escalaBase, setEscalaBase] = useState(1);
  const imgRef = useRef(null);

  const TAMANO = 256;

  // Cuando la imagen carga, calculamos la escala para que cubra todo el círculo
  const alCargarImagen = (e) => {
    const img = e.target;
    setEscalaBase(Math.max(TAMANO / img.naturalWidth, TAMANO / img.naturalHeight));
    setZoom(1);
    setPosicion({ x: 0, y: 0 });
  };

  const alApretar = (e) => {
    if (e.cancelable !== false) e.preventDefault();
    setArrastrando(true);
    const x = e.touches ? e.touches[0].clientX : e.clientX;
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    setInicioArrastre({ x: x - posicion.x, y: y - posicion.y });
  };

  const alMover = (e) => {
    if (!arrastrando) return;
    const x = e.touches ? e.touches[0].clientX : e.clientX;
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    setPosicion({ x: x - inicioArrastre.x, y: y - inicioArrastre.y });
  };

  const alSoltar = () => setArrastrando(false);

  // Dibuja lo que se ve dentro del círculo en un canvas y lo devuelve como imagen
  const aplicarRecorte = () => {
    const canvas = document.createElement('canvas');
    canvas.width = TAMANO;
    canvas.height = TAMANO;
    const ctx = canvas.getContext('2d');
    const img = imgRef.current;
    const escalaFinal = escalaBase * zoom;
    const ancho = img.naturalWidth * escalaFinal;
    const alto = img.naturalHeight * escalaFinal;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, TAMANO, TAMANO);
    ctx.drawImage(img, (TAMANO - ancho) / 2 + posicion.x, (TAMANO - alto) / 2 + posicion.y, ancho, alto);
    onAplicar(canvas.toDataURL('image/jpeg', 0.9));
  };

  return (
    <div className="flex flex-col items-center w-full overflow-hidden">
      <div
        className="relative bg-gray-100 overflow-hidden cursor-move touch-none shadow-inner max-w-full rounded-full"
        style={{ width: TAMANO, height: TAMANO }}
        onMouseDown={alApretar} onMouseMove={alMover} onMouseUp={alSoltar} onMouseLeave={alSoltar}
        onTouchStart={alApretar} onTouchMove={alMover} onTouchEnd={alSoltar}
      >
        <img
          ref={imgRef}
          src={imagen}
          alt="Foto original"
          draggable={false}
          onLoad={alCargarImagen}
          className="absolute pointer-events-none select-none max-w-none"
          style={{
            transform: `translate3d(calc(-50% + ${posicion.x}px), calc(-50% + ${posicion.y}px), 0) scale(${escalaBase * zoom})`,
            left: '50%', top: '50%', width: 'auto', height: 'auto', transformOrigin: 'center center'
          }}
        />
        <div className="absolute inset-0 pointer-events-none border-4 border-[#2D6A6A]/40 rounded-full" />
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <Crop className="w-10 h-10 text-white opacity-40 drop-shadow-md" />
        </div>
      </div>

      <div className="mt-8 w-full max-w-[256px]">
        <label className="text-[15px] md:text-sm font-bold text-[#666666] uppercase tracking-[0.08em] md:tracking-widest mb-3 flex justify-between">
          <span>Alejar</span><span>Acercar</span>
        </label>
        <input
          type="range" min="1" max="3" step="0.05" value={zoom}
          onChange={(e) => setZoom(parseFloat(e.target.value))}
          className="w-full accent-[#2D6A6A] h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
        />
      </div>

      <div className="flex justify-end gap-3 w-full mt-8 border-t border-gray-100 pt-6">
        <button type="button" onClick={onCancelar} className="px-6 py-3 rounded-xl text-[#666666] font-bold hover:bg-gray-100 transition-colors text-base">Cancelar</button>
        <button type="button" onClick={aplicarRecorte} className="px-8 py-3 rounded-xl bg-[#1A3D3D] text-white font-bold hover:bg-[#2D6A6A] transition-colors shadow-lg flex items-center gap-2 text-base">
          <Check className="w-5 h-5" /> Aplicar
        </button>
      </div>
    </div>
  );
}

// Pantalla final antes de enviar: "¿Cómo llegaste hasta acá?" (obligatoria, no cuenta como paso)
function PantallaComoLlegaste({ datos, cambiar, error, guardando, onVolver, onEnviar }) {
  return (
    <>
      <h1 className="font-['Montserrat'] font-extrabold text-2xl md:text-[28px] leading-tight text-[#1A3D3D] mb-2">
        ¿Cómo llegaste hasta acá?
      </h1>
      <p className="text-[16px] md:text-[17px] leading-relaxed text-[#666666]">Última pregunta antes de enviar. Nos ayuda a saber dónde conocen el Portal.</p>

      <div className="flex flex-wrap gap-2 mt-6">
        {OPCIONES_LLEGADA.map((opcion) => (
          <button
            key={opcion}
            type="button"
            onClick={() => cambiar('comoLlego', opcion)}
            className={`${CLASE_CHIP} ${datos.comoLlego === opcion ? 'bg-[#2D6A6A] border-[#2D6A6A] text-white' : 'bg-white border-gray-200 text-[#666666] hover:border-[#2D6A6A]'}`}
          >
            {opcion}
          </button>
        ))}
      </div>

      {datos.comoLlego === 'Otro' && (
        <input
          value={datos.comoLlegoOtro}
          maxLength={100}
          onChange={(e) => cambiar('comoLlegoOtro', e.target.value)}
          placeholder="Contanos cómo"
          autoComplete="off"
          className={`${CLASE_INPUT} mt-3`}
        />
      )}

      <AvisoCampo mensaje={error} />

      <div className="flex flex-col gap-3 mt-6">
        <button aria-busy={guardando} type="button" onClick={onEnviar} disabled={guardando} className={`${CLASE_BTN_PRIMARIO} w-full`}>
          {guardando && <CirculoCarga className="w-4 h-4" />}
          Enviar a verificación
        </button>
        <button type="button" onClick={onVolver} disabled={guardando} className={`${CLASE_BTN_VOLVER} w-full`}>Volver</button>
      </div>
    </>
  );
}

// ==========================================
// PÁGINA PRINCIPAL: ONBOARDING
// ==========================================
export default function Onboarding() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, refreshUser, logout } = useAuth();

  // Si viene desde la pantalla de rechazo, es un reenvío para corregir datos
  const esCorreccion = location.state?.correccion === true;
  // La admin abre el cuestionario desde el banner de modo prueba solo para mirarlo
  const esVistaPrueba = location.state?.vistaPrueba === true;
  // Vino desde la Bolsa de Trabajo para publicar: al final le ofrecemos marcarse como disponible
  const deBolsa = vieneDeBolsa(location.search);
  const irALaBolsa = () => { olvidarVieneDeBolsa(); navigate(rutaFormularioBolsa('profesional')); };

  const [cargando, setCargando] = useState(true);
  const [paso, setPaso] = useState(0);
  const [datos, setDatos] = useState(ESTADO_INICIAL);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [textoLugar, setTextoLugar] = useState('');
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const [subiendoTitulo, setSubiendoTitulo] = useState(false);
  const [progresoTitulo, setProgresoTitulo] = useState(0);
  const [subiendoGaleria, setSubiendoGaleria] = useState(false);
  const [subiendoCaso, setSubiendoCaso] = useState(null); // id del caso que está subiendo fotos
  const [recorte, setRecorte] = useState({ abierto: false, imagen: null });
  const [motivoRechazo, setMotivoRechazo] = useState('');
  // Si está en la pantalla de la pregunta "¿Cómo llegaste?" (antes de enviar)
  const [enEncuesta, setEnEncuesta] = useState(false);


  const cambiar = (campo, valor) => {
    setDatos((previo) => ({ ...previo, [campo]: valor }));
    setError('');
  };

  // ----- Carga inicial: decide si corresponde el cuestionario y recupera lo que ya se guardó -----
  useEffect(() => {
    if (!currentUser?.uid) return;

    // Solo entra al cuestionario un profesional con onboardingCompleto en false.
    // Los usuarios que ya existían (sin ese campo) pasan directo al ecosistema.
    // (En modo corrección también se puede entrar aunque ya lo haya completado antes)
    if (currentUser.rol !== 'profesional' || (currentUser.onboardingCompleto !== false && !esCorreccion)) {
      navigate('/ecosistema', { replace: true });
      return;
    }

    let cancelado = false;
    const cargarDatos = async () => {
      try {
        const uid = currentUser.uid;
        const [snapPerfil, snapVerificacion] = await Promise.all([
          getDoc(doc(db, 'profesionales', uid)),
          getDoc(doc(db, 'verificaciones', uid)).catch(() => null)
        ]);
        if (cancelado) return;

        const perfil = snapPerfil.exists() ? snapPerfil.data() : {};
        // El mail y el WhatsApp que no son "Todo público" viven en documentos privados (PV-026)
        Object.assign(perfil, await leerContactoProfesional(uid, perfil, currentUser));
        if (cancelado) return;
        const verificacion = snapVerificacion && snapVerificacion.exists() ? snapVerificacion.data() : {};

        // Modo corrección: solo se puede entrar si la solicitud fue rechazada
        if (esCorreccion && !esVistaPrueba && verificacion.estado !== 'rechazado') {
          navigate('/ecosistema', { replace: true });
          return;
        }
        if (esCorreccion) setMotivoRechazo(verificacion.motivoRechazo || '');

            setDatos({
          ...ESTADO_INICIAL,
          nombre: perfil.nombre || currentUser.nombre || '',
          apellido: perfil.apellido || currentUser.apellido || '',
          foto: perfil.foto || '',
          fotosPerfil: perfil.fotosPerfil || [],
          tituloGenero: perfil.tituloGenero || '',
          tipo: perfil.tipoMatricula || 'MP',
          mat: perfil.matricula || '',
          m2: !!perfil.matricula2,
          mat2: perfil.matricula2 || '',
          prov: perfil.provincia || ESTADO_INICIAL.prov,
          tituloPath: verificacion.tituloPath || '',
          tituloNombre: verificacion.tituloNombre || '',
          esp: perfil.especialidad || '',
          servicios: normalizarServicios(perfil.servicios, especialidadesData),
          trayectoria: Array.isArray(perfil.trayectoria)
            ? perfil.trayectoria.map((t) => ({ id: t.id || Date.now() + Math.random(), titulo: t.titulo || '', desc: t.desc || '', extra: t.extra || '' }))
            : [],
          dom: !!perfil.atiendeDomicilio,
          virtual: !!perfil.atiendeVirtual,
          urg: !!perfil.urgenciasDomicilio,
          wa: (perfil.whatsappNum || '').replace(/^\+?54/, ''),
          zonas: Array.isArray(perfil.zonas) ? perfil.zonas : [],
          email: perfil.emailContacto || '',
          emailV: perfil.emailVisibilidad === 'nadie' ? 'colegas' : visibilidadAPantalla(perfil.emailVisibilidad),
          waV: visibilidadAPantalla(perfil.whatsappVisibilidad),
          ig: instagramAUsuario(perfil.instagram),
          tiktok: tiktokAUsuario(perfil.tiktok),
          linkedin: perfil.linkedin || '',
          facebook: perfil.facebook || '',
          bio: perfil.bio || '',
          galeria: Array.isArray(perfil.galeria) ? perfil.galeria : [],
          casos: Array.isArray(perfil.casos)
            ? perfil.casos.map((c) => ({
                id: c.id || Date.now() + Math.random(),
                nombre: c.nombre || '', patologia: c.patologia || '', desc: c.desc || '',
                fotos: Array.isArray(c.fotos) ? c.fotos : []
              }))
            : [],
          animalesExoticos: perfil.animalesExoticos || [],
          animalesCampo: perfil.animalesCampo || [],
          comoLlego: currentUser.comoLlego || '',
          comoLlegoOtro: currentUser.comoLlegoOtro || ''
        });

        // En corrección arranca desde el principio para revisar todo; si no, retoma donde dejó
        setPaso(esCorreccion ? 0 : pasoParaRetomar(currentUser));
      } catch (e) {
        console.error('Error cargando el cuestionario:', e);
      } finally {
        if (!cancelado) setCargando(false);
      }
    };

    cargarDatos();
    return () => { cancelado = true; };
  }, [currentUser?.uid]);

  // Cada vez que cambia el paso (o aparece la pregunta final), volvemos arriba de todo
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [paso, enEncuesta]);

  // ----- Foto de perfil: primero se elige, después se encuadra y recién ahí se sube -----
  const manejarFoto = (evento) => {
    const archivo = evento.target.files[0];
    evento.target.value = null;
    if (!archivo) return;
    if (!archivo.type.startsWith('image/')) { setError('Elegí una imagen (JPG o PNG).'); return; }

    const lector = new FileReader();
    lector.onload = (e) => setRecorte({ abierto: true, imagen: e.target.result });
    lector.readAsDataURL(archivo);
  };

  const subirFotoRecortada = async (imagenRecortada) => {
    setRecorte({ abierto: false, imagen: null });
    setSubiendoFoto(true);
    setError('');
    try {
      const archivoRef = ref(storage, `profesionales/${currentUser.uid}/foto_${Date.now()}.jpg`);
      await uploadString(archivoRef, imagenRecortada, 'data_url');
      const url = await getDownloadURL(archivoRef);
      setDatos((previo) => ({ ...previo, foto: url, fotosPerfil: [...previo.fotosPerfil, url] }));
    } catch (e) {
      console.error('Error subiendo la foto:', e);
      setError('No pudimos subir la foto. Revisá tu conexión y probá de nuevo.');
    } finally {
      setSubiendoFoto(false);
    }
  };

  // ----- Foto del título (va a una carpeta privada de Storage) -----
  const manejarTitulo = async (evento) => {
    const archivo = evento.target.files[0];
    evento.target.value = null;
    if (!archivo) return;
    if (!archivo.type.startsWith('image/') && archivo.type !== 'application/pdf') { setError('Subí una foto (JPG o PNG) o un PDF.'); return; }
 if (archivo.size > 10 * 1024 * 1024) { setError('El archivo no puede pesar más de 10 MB.'); return; }

    setSubiendoTitulo(true);
    setProgresoTitulo(0);
    setError('');

    const extension = (archivo.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
    const rutaNueva = `titulos/${currentUser.uid}/titulo_${Date.now()}.${extension}`;
    const tarea = uploadBytesResumable(ref(storage, rutaNueva), archivo);

    tarea.on(
      'state_changed',
      (instantanea) => setProgresoTitulo(Math.round((instantanea.bytesTransferred / instantanea.totalBytes) * 100)),
      (e) => {
        console.error('Error subiendo el título:', e);
        setError('No pudimos subir el archivo. Revisá tu conexión y probá de nuevo.');
        setSubiendoTitulo(false);
      },
      async () => {
        try {
          // Guardamos solo la RUTA (no un link abierto): el archivo es privado y lo ve nada más el equipo
          await guardarCampos('verificaciones', currentUser.uid, {
            tituloPath: rutaNueva,
            tituloNombre: archivo.name,
            tituloSubidoEn: serverTimestamp()
          });
          // Si ya había un título anterior, lo borramos para no dejar archivos sueltos
          if (datos.tituloPath) deleteObject(ref(storage, datos.tituloPath)).catch(() => {});
          setDatos((previo) => ({ ...previo, tituloPath: rutaNueva, tituloNombre: archivo.name }));
        } catch (e) {
          console.error('Error guardando la ruta del título:', e);
          setError('Se subió el archivo pero no pudimos registrarlo. Probá de nuevo.');
        } finally {
          setSubiendoTitulo(false);
        }
      }
    );
  };

  

  const agregarLugar = (lugar) => {
    setDatos((previo) => {
      // Si ese lugar ya está cargado, no lo repetimos
      if (previo.zonas.some((z) => z.clinicas.some((c) => c.placeId === lugar.placeId))) return previo;

      const nombreZona = lugar.zona || previo.prov;
      const clinica = {
        id: Date.now(), nombrePropio: lugar.nombre, barrio: lugar.barrio || '', direccion: lugar.direccion,
        placeId: lugar.placeId, telefono: lugar.telefono || ''
      };
      const indiceZona = previo.zonas.findIndex((z) => normalizar(z.nombre) === normalizar(nombreZona));

      // Si ya existe una zona con ese nombre, sumamos la clínica ahí; si no, creamos la zona
      const nuevasZonas = indiceZona >= 0
        ? previo.zonas.map((z, i) => (i === indiceZona ? { ...z, clinicas: [...z.clinicas, clinica] } : z))
        : [...previo.zonas, { id: Date.now() + 1, nombre: nombreZona, clinicas: [clinica] }];
      return { ...previo, zonas: nuevasZonas };
    });
    setError('');
  };

  const quitarLugar = (zonaId, clinicaId) => {
    setDatos((previo) => ({
      ...previo,
      zonas: previo.zonas
        .map((z) => (z.id === zonaId ? { ...z, clinicas: z.clinicas.filter((c) => c.id !== clinicaId) } : z))
        .filter((z) => z.clinicas.length > 0) // si la zona queda vacía, se borra
    }));
  };

  // ----- Trayectoria: logros y títulos -----
  const agregarLogro = () => {
    setDatos((previo) => ({ ...previo, trayectoria: [...previo.trayectoria, { id: Date.now(), titulo: '', desc: '', extra: '' }] }));
    setError('');
  };

  const actualizarLogro = (id, campo, valor) => {
    setDatos((previo) => ({ ...previo, trayectoria: previo.trayectoria.map((t) => (t.id === id ? { ...t, [campo]: valor } : t)) }));
    setError('');
  };

  const quitarLogro = (id) => {
    setDatos((previo) => ({ ...previo, trayectoria: previo.trayectoria.filter((t) => t.id !== id) }));
  };

  const moverLogro = (indice, direccion) => {
    setDatos((previo) => {
      const nueva = [...previo.trayectoria];
      const destino = indice + direccion;
      if (destino < 0 || destino >= nueva.length) return previo;
      [nueva[indice], nueva[destino]] = [nueva[destino], nueva[indice]];
      return { ...previo, trayectoria: nueva };
    });
  };

  // ----- Fotos que se suben directo a Storage (galería y casos) -----
  const subirFotoACarpeta = async (archivo, carpeta, nombreArchivo) => {
    const imagen = await prepararFotoGrande(archivo);
    const archivoRef = ref(storage, `profesionales/${currentUser.uid}/${carpeta}/${nombreArchivo}.jpg`);
    await uploadString(archivoRef, imagen, 'data_url');
    const url = await getDownloadURL(archivoRef);
    return { url, storagePath: archivoRef.fullPath };
  };

  // ----- Galería -----
  const manejarGaleria = async (evento) => {
    const archivos = Array.from(evento.target.files || []).filter((a) => a.type.startsWith('image/'));
    evento.target.value = null;
    if (archivos.length === 0) { setError('Elegí imágenes (JPG o PNG).'); return; }

    const lugar = LIMITE_GALERIA - datos.galeria.length;
    if (lugar <= 0) { setError(`Llegaste al límite de ${LIMITE_GALERIA} fotos.`); return; }
    const aSubir = archivos.slice(0, lugar);

    setSubiendoGaleria(true);
    setError(archivos.length > lugar ? `Solo entran ${LIMITE_GALERIA} fotos: subimos las primeras ${lugar}.` : '');
    try {
      for (let i = 0; i < aSubir.length; i++) {
        const id = Date.now() + i;
        const { url, storagePath } = await subirFotoACarpeta(aSubir[i], 'galeria', String(id));
        setDatos((previo) => ({
          ...previo,
          galeria: [...previo.galeria, { id, url, epigrafe: '', storagePath, esSensible: false }]
        }));
      }
    } catch (e) {
      console.error('Error subiendo fotos de la galería:', e);
      setError('No pudimos subir alguna foto. Revisá tu conexión y probá de nuevo.');
    } finally {
      setSubiendoGaleria(false);
    }
  };

  const actualizarGaleria = (id, campo, valor) => {
    setDatos((previo) => ({ ...previo, galeria: previo.galeria.map((g) => (g.id === id ? { ...g, [campo]: valor } : g)) }));
  };

  const quitarFotoGaleria = (id) => {
    setDatos((previo) => ({ ...previo, galeria: previo.galeria.filter((g) => g.id !== id) }));
  };

  // ----- Casos clínicos -----
  const agregarCaso = () => {
    setDatos((previo) => ({ ...previo, casos: [...previo.casos, { id: Date.now(), nombre: '', patologia: '', desc: '', fotos: [] }] }));
    setError('');
  };

  const actualizarCaso = (id, campo, valor) => {
    setDatos((previo) => ({ ...previo, casos: previo.casos.map((c) => (c.id === id ? { ...c, [campo]: valor } : c)) }));
  };

  const quitarCaso = (id) => {
    setDatos((previo) => ({ ...previo, casos: previo.casos.filter((c) => c.id !== id) }));
  };

  const manejarFotosCaso = async (evento, casoId) => {
    const archivos = Array.from(evento.target.files || []).filter((a) => a.type.startsWith('image/'));
    evento.target.value = null;
    if (archivos.length === 0) { setError('Elegí imágenes (JPG o PNG).'); return; }

    const caso = datos.casos.find((c) => c.id === casoId);
    const lugar = LIMITE_FOTOS_CASO - (caso ? caso.fotos.length : 0);
    if (lugar <= 0) { setError(`Cada caso admite hasta ${LIMITE_FOTOS_CASO} fotos.`); return; }
    const aSubir = archivos.slice(0, lugar);

    setSubiendoCaso(casoId);
    setError(archivos.length > lugar ? `Cada caso admite ${LIMITE_FOTOS_CASO} fotos: subimos las primeras ${lugar}.` : '');
    try {
      for (let i = 0; i < aSubir.length; i++) {
        const nombreArchivo = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const { url } = await subirFotoACarpeta(aSubir[i], 'casos', nombreArchivo);
        setDatos((previo) => ({
          ...previo,
          casos: previo.casos.map((c) => (c.id === casoId ? { ...c, fotos: [...c.fotos, url] } : c))
        }));
      }
    } catch (e) {
      console.error('Error subiendo fotos del caso:', e);
      setError('No pudimos subir alguna foto. Revisá tu conexión y probá de nuevo.');
    } finally {
      setSubiendoCaso(null);
    }
  };

  const quitarFotoCaso = (casoId, indice) => {
    setDatos((previo) => ({
      ...previo,
      casos: previo.casos.map((c) => (c.id === casoId ? { ...c, fotos: c.fotos.filter((_, i) => i !== indice) } : c))
    }));
  };

  // ----- Validaciones de cada paso (los mismos avisos del mockup) -----
  const validarPaso = (pos) => {
    const p = ORDEN[pos]; // etapa que corresponde a esta posición
    if (p === 0 && !(datos.nombre.trim() && datos.apellido.trim())) return 'Escribí tu nombre y apellido para seguir.';
    if (p === 1) {
      if (contarDigitos(datos.mat) < 3) return 'La matrícula debe tener al menos 3 números.';
      if (datos.m2 && contarDigitos(datos.mat2) < 3) return 'Completá tu segunda matrícula (mínimo 3 números) o quitala.';
      if (!datos.tituloPath) return 'Sumá la foto de tu título o carnet para poder verificarte (obligatorio).';
    }
    if (p === 2 && !datos.esp.trim()) return 'Escribí tu especialidad principal.';
    // Los servicios propios no cuentan: no aparecen en los filtros de la Cartilla
    if (p === 2 && Object.values(datos.servicios).reduce((total, g) => total + (g.subOpcionesSeleccionadas || []).length, 0) === 0) return 'Elegí al menos un servicio de la lista: con eso te encuentran los tutores en la Cartilla.';
    if (p === 3) {
      // Un logro con datos pero sin título no se puede guardar (igual que en el editor)
      const sinTitulo = datos.trayectoria.some((t) => !t.titulo.trim() && (t.desc.trim() || t.extra.trim()));
      if (sinTitulo) return 'Escribí el título de cada logro, o quitá los que dejaste a medias.';
      if (!datos.trayectoria.some((t) => t.titulo.trim())) return 'Sumá al menos un título o logro para seguir.';
    }
    if (p === 4) {
      if (datos.dom && !datos.wa.trim()) return 'Si atendés a domicilio, tu WhatsApp es obligatorio.';
      if (!(datos.dom || datos.virtual || datos.zonas.length > 0)) return 'Elegí al menos una forma de atención: consulta virtual, domicilio o consultorio / veterinaria.';
      if (datos.virtual && !datos.wa.trim()) return 'Si hacés consultas virtuales, tu WhatsApp es obligatorio.';
      if (textoLugar.trim()) return 'Elegí una opción de la lista de Google para confirmar la dirección.';
    }
    if (p === 5 && datos.email.trim() && !/^\S+@\S+\.\S+$/.test(datos.email.trim())) return 'Revisá el email: parece que falta algo.';
    if (p === 6 && !datos.bio.trim()) return 'Escribí una breve presentación para poder seguir.';
    if (p === 7 && subiendoGaleria) return 'Esperá a que terminen de subir las fotos.';
    if (p === 8 && subiendoCaso !== null) return 'Esperá a que terminen de subir las fotos.';
    return '';
  };

  // ----- Qué se guarda en cada paso (mismos campos que usa el editor profesional) -----
  const camposDelPaso = (pos, d) => {
    const p = ORDEN[pos]; // etapa que corresponde a esta posición
    const nombreCompleto = `${d.nombre.trim()} ${d.apellido.trim()}`.trim();

    if (p === 0) {
      return {
        perfil: { nombre: d.nombre.trim(), apellido: d.apellido.trim(), nombreCompleto, slug: generarSlug(nombreCompleto), foto: d.foto, fotosPerfil: d.fotosPerfil, tituloGenero: d.tituloGenero, visible: false },
        usuario: { nombre: d.nombre.trim(), apellido: d.apellido.trim(), nombreCompleto, slug: generarSlug(nombreCompleto) }
      };
    }
    if (p === 1) {
      return {
        perfil: {
          matricula: d.mat, tipoMatricula: d.tipo,
          matricula2: d.m2 ? d.mat2 : '', tipoMatricula2: d.m2 ? (d.tipo === 'MP' ? 'MN' : 'MP') : '',
          provincia: d.prov
        },
        usuario: {}
      };
    }
    if (p === 2) {
      return {
        perfil: {
          especialidad: d.esp.trim(),
          servicios: normalizarServicios(d.servicios, especialidadesData),
          // Los animales solo se guardan si sigue elegida la especie correspondiente
          animalesExoticos: (d.servicios.atencion_por_especie?.subOpcionesSeleccionadas || []).includes(animalesData.exoticos.padre) ? d.animalesExoticos : [],
          animalesCampo: (d.servicios.atencion_por_especie?.subOpcionesSeleccionadas || []).includes(animalesData.campo.padre) ? d.animalesCampo : []
        },
        usuario: {}
      };
    }
    if (p === 3) {
      return {
        perfil: {
          trayectoria: d.trayectoria
            .filter((t) => t.titulo.trim())
            .map((t) => ({ id: t.id, titulo: t.titulo.trim(), desc: t.desc.trim(), extra: (t.extra || '').trim() }))
        },
        usuario: {}
      };
    }
    if (p === 4) {
      const perfil = { atiendeDomicilio: d.dom, atiendeVirtual: !!d.virtual, urgenciasDomicilio: !!d.dom && !!d.urg, zonas: d.zonas };
      if (d.dom || d.virtual) {
        // Igual que el editor: si atiende a domicilio, el WhatsApp es obligatorio y público
        perfil.whatsappActivo = true;
        perfil.whatsappNum = `54${d.wa}`;
        perfil.whatsappVisibilidad = 'todos';
      }
      return { perfil, usuario: {} };
    }
    if (p === 5) {
      const perfil = {
        emailContacto: d.email.trim(),
        emailVisibilidad: visibilidadADB(d.emailV),
        instagram: instagramAURL(d.ig),
        tiktok: tiktokAURL(d.tiktok),
        linkedin: normalizarLink(d.linkedin),
        facebook: normalizarLink(d.facebook)
      };
      if (!(d.dom || d.virtual)) {
        perfil.whatsappActivo = d.wa.length > 0;
        perfil.whatsappNum = d.wa ? `54${d.wa}` : '';
        perfil.whatsappVisibilidad = visibilidadADB(d.waV);
      }
      return { perfil, usuario: {} };
    }
    if (p === 6) return { perfil: { bio: d.bio.trim() }, usuario: {} };
    if (p === 7) return { perfil: { galeria: d.galeria }, usuario: {} };
    // p === 8: casos clínicos (se descartan los que quedaron totalmente vacíos)
    return {
      perfil: {
        casos: d.casos
          .filter((c) => c.nombre.trim() || c.patologia.trim() || c.desc.trim() || c.fotos.length > 0)
          .map((c) => ({ id: c.id, nombre: c.nombre.trim(), patologia: c.patologia.trim(), desc: c.desc.trim(), fotos: c.fotos }))
      },
      usuario: {}
    };
  };

  // Guarda un paso y anota hasta dónde llegó (para retomar después)
  const guardarPaso = async (p, d) => {
    const { perfil, usuario } = camposDelPaso(p, d);
    // Paso 0: acá se crea el slug (el link del perfil). Si ya tiene uno lo respetamos;
    // si no, buscamos uno libre para que dos personas con el mismo nombre no se pisen.
    if (p === 0 && perfil && usuario) {
      const slugFinal = currentUser.slug || await generarSlugUnico(perfil.nombreCompleto, currentUser.uid);
      perfil.slug = slugFinal;
      usuario.slug = slugFinal;
    }
    // Paso 5 (contacto, PV-026): lo que no es "Todo público" va a los documentos privados, antes que el perfil
    if (ORDEN[p] === 5) {
      const forzado = d.dom || d.virtual;
      const publico = await guardarContactoProfesional(currentUser.uid, {
        emailContacto: d.email,
        emailVisibilidad: visibilidadADB(d.emailV),
        whatsappNum: d.wa ? `54${d.wa}` : '',
        whatsappVisibilidad: forzado ? 'todos' : visibilidadADB(d.waV),
        atiendeDomicilio: d.dom,
        atiendeVirtual: !!d.virtual
      });
      perfil.emailContacto = publico.emailContacto;
      perfil.emailVisibilidad = publico.emailVisibilidad;
      if (!forzado) {
        perfil.whatsappNum = publico.whatsappNum;
        perfil.whatsappVisibilidad = publico.whatsappVisibilidad;
      }
    }
    await guardarCampos('profesionales', currentUser.uid, perfil);
    await guardarCampos('usuarios', currentUser.uid, { ...usuario, onboardingPaso: p + 1, onboardingOrden: VERSION_ORDEN });
  };

  // Envío final: manda todo a verificación y marca el cuestionario como completo
  const finalizar = async (d) => {
    const uid = currentUser.uid;
    await guardarCampos('profesionales', uid, { visible: false });

    // El estado de verificación vive en su propia colección, lejos de lo que edita la persona.
    // Guardamos una "foto" de los datos enviados para que quien verifica vea exactamente lo que se mandó.
    await guardarCampos('verificaciones', uid, {
      estado: 'pendiente',
      enviadoEn: serverTimestamp(),
      // Si es un reenvío tras un rechazo, borramos el motivo anterior
      ...(esCorreccion ? { motivoRechazo: '' } : {}),
      datosEnviados: {
        comoLlego: d.comoLlego === 'Otro' ? `Otro: ${d.comoLlegoOtro.trim()}` : d.comoLlego,
        nombreCompleto: `${d.nombre.trim()} ${d.apellido.trim()}`.trim(),
        matricula: d.mat, tipoMatricula: d.tipo,
        matricula2: d.m2 ? d.mat2 : '', tipoMatricula2: d.m2 ? (d.tipo === 'MP' ? 'MN' : 'MP') : '',
        provincia: d.prov
      }
    });

    await guardarCampos('usuarios', uid, {
      onboardingCompleto: true,
      onboardingFecha: new Date().toISOString(),
      onboardingPaso: TOTAL_PASOS,
      comoLlego: d.comoLlego,
      comoLlegoOtro: d.comoLlego === 'Otro' ? d.comoLlegoOtro.trim() : ''
    });
    registrarEvento('perfil_completado', { tipo_cuenta: 'profesional' });
    await refreshUser();
    setPaso(TOTAL_PASOS);
  };

  // ----- Botones de navegación -----
  // Guarda el paso actual y pasa al siguiente (o a la pregunta final si era el último)
  const avanzar = async () => {
    setGuardando(true);
    try {
      await guardarPaso(paso, datos);
      if (paso === TOTAL_PASOS - 1) setEnEncuesta(true);
      else setPaso(paso + 1);
      setError('');
    } catch (e) {
      console.error('Error guardando el paso:', e);
      setError('No pudimos guardar. Revisá tu conexión y probá de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const irAlSiguiente = () => {
    const mensaje = validarPaso(paso);
    if (mensaje) {
      setError(mensaje);
      // Llevamos la pantalla hasta el aviso para que no pase desapercibido
      requestAnimationFrame(() => irAlCampo(dondeDelError(mensaje)));
      return;
    }
    avanzar();
  };

  const completarDespues = () => avanzar();

  const volver = () => { setPaso(paso - 1); setError(''); };

  const irAPaso = (p) => { setEnEncuesta(false); setPaso(p); setError(''); };

  const enviarDesdeEncuesta = async () => {
    if (esCorreccion) {
      for (let p = 0; p < TOTAL_PASOS; p++) {
        const mensaje = validarPaso(p);
        if (mensaje) { setEnEncuesta(false); setPaso(p); setError(mensaje); setTimeout(() => irAlCampo(dondeDelError(mensaje)), 150); return; }
      }
    }
    if (!datos.comoLlego) { setError('Elegí una opción para contarnos cómo llegaste.'); return; }
    if (datos.comoLlego === 'Otro' && !datos.comoLlegoOtro.trim()) { setError('Contanos cómo llegaste en el cuadro de abajo.'); return; }

    setGuardando(true);
    try {
      if (esCorreccion) {
        for (let p = 0; p < TOTAL_PASOS; p++) await guardarPaso(p, datos);
      }
      await finalizar(datos);
      setError('');
    } catch (e) {
      console.error('Error al enviar a verificación:', e);
      setError('No pudimos enviar. Revisá tu conexión y probá de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const cerrarSesion = async () => {
    try { if (logout) await logout(); navigate('/'); }
    catch (e) { console.error('Error al cerrar sesión', e); }
  };

  // Nombre y apellido: mayúscula automática sin saltar el cursor
  const cambiarNombre = (campo) => (evento) => {
    const input = evento.target;
    const posicion = input.selectionStart;
    cambiar(campo, capitalizarNombre(input.value));
    requestAnimationFrame(() => { try { input.setSelectionRange(posicion, posicion); } catch (e) { /* no pasa nada */ } });
  };

  // Tipo de matrícula: la segunda es siempre la otra (MP ↔ MN)
  const tipoSegundaMatricula = datos.tipo === 'MP' ? 'MN' : 'MP';

  // Algo se está subiendo: bloqueamos los botones para no perder fotos
  const hayAlgoSubiendo = subiendoFoto || subiendoTitulo || subiendoGaleria || subiendoCaso !== null;

  // ----- Pantalla de carga -----
  if (cargando || !currentUser) {
    return (
      <div className="min-h-screen bg-[#F4F7F7] flex items-center justify-center">
        <CirculoCarga className="w-10 h-10" marca />
      </div>
    );
  }

  // ==========================================
  // CONTENIDO DE CADA PASO
  // ==========================================
  const renderPaso = () => {
    const etapa = ORDEN[paso]; // qué etapa se muestra en esta posición
    if (etapa === 0) {
      return (
        <>
          <label className={CLASE_LABEL} htmlFor="ob-nombre">Nombre<Obligatorio /></label>
          <input id="ob-nombre" value={datos.nombre} onChange={cambiarNombre('nombre')} placeholder="María" autoComplete="off" className={CLASE_INPUT} />
          <label className={CLASE_LABEL} htmlFor="ob-apellido">Apellido<Obligatorio /></label>
          <input id="ob-apellido" value={datos.apellido} onChange={cambiarNombre('apellido')} placeholder="González" autoComplete="off" className={CLASE_INPUT} />

          <span className={CLASE_LABEL}>Cómo te identificás</span>
          <div className="grid grid-cols-3 gap-2">
            {[['veterinaria', 'Veterinaria'], ['veterinario', 'Veterinario'], ['', 'No especificar']].map(([valor, texto]) => (
              <button
                key={valor || 'ninguno'}
                type="button"
                onClick={() => cambiar('tituloGenero', valor)}
                className={`${CLASE_CHIP} text-center px-2 ${datos.tituloGenero === valor ? 'bg-[#2D6A6A] border-[#2D6A6A] text-white' : 'bg-white border-gray-200 text-[#666666] hover:border-[#2D6A6A]'}`}
              >
                {texto}
              </button>
            ))}
          </div>
          <p className={CLASE_AYUDA}>Es cómo se lee tu título en Google y en tu perfil. Si no especificás, aparece como "Veterinaria/o".</p>

          <div className="flex items-center gap-4 mt-6">
            <div className="w-16 h-16 rounded-full bg-[#F4F7F7] text-gray-400 flex items-center justify-center shrink-0 overflow-hidden">
              {datos.foto ? <img src={datos.foto} alt="Tu foto" className="w-full h-full object-cover" /> : <Camera className="w-7 h-7" strokeWidth={1.5} />}
            </div>
            <div>
              <ZonaArrastre as="label" onArchivos={manejarFoto} accept="image/*" onRechazo={setError} bloqueada={subiendoFoto} className={`${CLASE_BTN_SECUNDARIO} inline-flex items-center gap-2 cursor-pointer ${subiendoFoto ? 'opacity-60 pointer-events-none' : ''}`}>
                {subiendoFoto ? <><CirculoCarga className="w-4 h-4" /> Subiendo…</> : <span>{datos.foto ? 'Cambiar' : 'Subir'}<OArrastrar /> foto</span>}
                <input type="file" accept="image/*" className="hidden" onChange={manejarFoto} disabled={subiendoFoto} />
              </ZonaArrastre>
              <p className={CLASE_AYUDA}>Una foto tuya genera confianza. La podés sumar después.</p>
            </div>
          </div>
        </>
      );
    }

    if (etapa === 1) {
      return (
        <>
          <label className={CLASE_LABEL} htmlFor="ob-mat">Número de matrícula<Obligatorio /></label>
          <div className="flex gap-2.5">
            <select value={datos.tipo} onChange={(e) => cambiar('tipo', e.target.value)} className={CLASE_SELECT_CORTO}>
              <option value="MP">MP</option>
              <option value="MN">MN</option>
            </select>
            <input id="ob-mat" inputMode="numeric" value={datos.mat} onChange={(e) => cambiar('mat', e.target.value.replace(/[^0-9-]/g, ''))} placeholder="12345" autoComplete="off" className={CLASE_INPUT} />
          </div>

          {datos.m2 ? (
            <div className="flex gap-2.5 items-center mt-2.5">
              <select value={tipoSegundaMatricula} disabled className={`${CLASE_SELECT_CORTO} opacity-70`}>
                <option>{tipoSegundaMatricula}</option>
              </select>
              <input inputMode="numeric" value={datos.mat2} onChange={(e) => cambiar('mat2', e.target.value.replace(/[^0-9-]/g, ''))} placeholder="Tu segunda matrícula" autoComplete="off" className={CLASE_INPUT} />
              <button type="button" aria-label="Quitar segunda matrícula" onClick={() => setDatos((p) => ({ ...p, m2: false, mat2: '' }))} className="text-gray-400 hover:text-red-500 transition-colors px-1.5">
                <X className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => cambiar('m2', true)} className={`${CLASE_BTN_TEXTO} mt-2 flex items-center gap-1.5`}>
              <Plus className="w-4 h-4" /> Agregar segunda matrícula
            </button>
          )}
          <p className={CLASE_AYUDA}>Mínimo 3 números por matrícula.</p>

          <label className={CLASE_LABEL} htmlFor="ob-prov">Provincia</label>
          <select id="ob-prov" value={datos.prov} onChange={(e) => cambiar('prov', e.target.value)} className={CLASE_INPUT}>
            {provincias.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>

          <span className={CLASE_LABEL}>Foto de tu título o carnet para verificarte (obligatorio).</span>
          <p className={`${CLASE_AYUDA} !mt-0 mb-3`}>¿No lo tenés a mano? Pedilo tranquilo: el formulario se queda en este paso y cuando vuelvas a entrar con tu cuenta seguís acá.</p>
          {datos.tituloPath ? (
            <div className="flex items-center gap-3 bg-[#4DB6AC]/10 border border-[#4DB6AC] rounded-2xl px-4 py-3.5">
              <FileCheck className="w-7 h-7 text-[#2D6A6A] shrink-0" strokeWidth={1.5} />
              <span className="flex-1 min-w-0 text-[15px] font-semibold text-[#1A3D3D] truncate">{datos.tituloNombre || 'Título cargado'}</span>
              <ZonaArrastre as="label" onArchivos={manejarTitulo} accept="image/*,application/pdf" onRechazo={setError} bloqueada={subiendoTitulo} className={`${CLASE_BTN_SECUNDARIO} cursor-pointer ${subiendoTitulo ? 'opacity-60 pointer-events-none' : ''}`}>
                {subiendoTitulo ? `${progresoTitulo}%` : <span>Cambiar<OArrastrar /></span>}
                <input type="file" accept="image/*,application/pdf" className="hidden" onChange={manejarTitulo} disabled={subiendoTitulo} />
              </ZonaArrastre>
            </div>
          ) : (
            <ZonaArrastre as="label" onArchivos={manejarTitulo} accept="image/*,application/pdf" onRechazo={setError} bloqueada={subiendoTitulo} className={`w-full border-2 border-dashed border-[#2D6A6A]/40 rounded-2xl px-4 py-6 text-[#2D6A6A] text-[15px] font-semibold flex items-center justify-center gap-2.5 transition-all duration-300 ${subiendoTitulo ? 'bg-[#2D6A6A]/5 cursor-not-allowed' : 'cursor-pointer hover:bg-[#2D6A6A]/5 hover:border-[#2D6A6A]'}`}>
              {subiendoTitulo
                ? <><CirculoCarga className="w-5 h-5" /> Subiendo… {progresoTitulo}%</>
                : <><Upload className="w-5 h-5" /> <span>Subir<OArrastrar /> foto de tu título o carnet para validarte (obligatorio)</span></>}
              <input type="file" accept="image/*,application/pdf" className="hidden" onChange={manejarTitulo} disabled={subiendoTitulo} />
            </ZonaArrastre>
          )}
          <p className={CLASE_AYUDA}>Solo lo usamos para verificar tu matrícula. No se publica.</p>
        </>
      );
    }

    if (etapa === 2) {
      return (
        <>
          <label className={CLASE_LABEL} htmlFor="ob-esp">Especialidad principal<Obligatorio /></label>
          <input id="ob-esp" value={datos.esp} onChange={(e) => cambiar('esp', e.target.value)} placeholder="Cirugía de tejidos blandos" autoComplete="off" className={CLASE_INPUT} />

          <span className={CLASE_LABEL}>Servicios que ofrecés<Obligatorio /></span>
          <p className={CLASE_AYUDA}>Elegí al menos uno de la lista. Los tutores filtran por estos servicios en la Cartilla: si no cargás ninguno, no aparecés en sus búsquedas.</p>
          <SelectorServicios
            servicios={datos.servicios}
            setFormData={setDatos}
            grupos={especialidadesData}
            animalesExternos={{ animalesExoticos: datos.animalesExoticos, animalesCampo: datos.animalesCampo }}
          />
        </>
      );
    }

    if (etapa === 3) {
      return (
        <>
          <p className={`${CLASE_AYUDA} mt-5`}>Sumá al menos un título o logro<Obligatorio />. Por ejemplo: carrera de grado, posgrado, residencia o cargo docente.</p>

          {datos.trayectoria.map((item, indice) => (
            <div key={item.id} className="border border-gray-200 rounded-2xl p-4 mt-3">
              <div className="flex items-start gap-2">
                <div className="flex flex-col gap-1 pt-1">
                  <button type="button" aria-label="Subir logro" onClick={() => moverLogro(indice, -1)} disabled={indice === 0} className="p-1 text-gray-300 hover:text-[#1A3D3D] disabled:opacity-20 transition-colors"><ArrowUp className="w-4 h-4" /></button>
                  <button type="button" aria-label="Bajar logro" onClick={() => moverLogro(indice, 1)} disabled={indice === datos.trayectoria.length - 1} className="p-1 text-gray-300 hover:text-[#1A3D3D] disabled:opacity-20 transition-colors"><ArrowDown className="w-4 h-4" /></button>
                </div>
                <div className="flex-1 min-w-0 flex flex-col gap-2.5">
                  <input aria-label="Título" value={item.titulo} onChange={(e) => actualizarLogro(item.id, 'titulo', e.target.value)} placeholder="Título (ej: Especialista en Cirugía)" autoComplete="off" className={CLASE_INPUT} />
                  <input aria-label="Entidad o año" value={item.desc} onChange={(e) => actualizarLogro(item.id, 'desc', e.target.value)} placeholder="Entidad o año (ej: UBA, 2018)" autoComplete="off" className={CLASE_INPUT} />
                  <input aria-label="Dato extra" value={item.extra} onChange={(e) => actualizarLogro(item.id, 'extra', e.target.value)} placeholder="Dato extra (opcional)" autoComplete="off" className={CLASE_INPUT} />
                </div>
                <button type="button" aria-label="Quitar logro" onClick={() => quitarLogro(item.id)} className="p-1.5 text-gray-400 hover:text-red-500 transition-colors"><Trash2 className="w-[18px] h-[18px]" /></button>
              </div>
            </div>
          ))}

          <button type="button" onClick={agregarLogro} className={`${CLASE_BTN_SECUNDARIO} mt-4 inline-flex items-center gap-2`}>
            <Plus className="w-4 h-4" /> {datos.trayectoria.length > 0 ? 'Agregar otro logro' : 'Agregar mi primer logro'}
          </button>
        </>
      );
    }

    if (etapa === 4) {
      return (
        <>
          <p className="text-[16px] font-semibold text-[#1A3D3D]">Cómo y dónde atendés<Obligatorio /></p>
          <p className={CLASE_AYUDA}>Elegí al menos una opción. Así los tutores te encuentran con los filtros de la Cartilla.</p>
          <div className="flex items-center justify-between gap-4 bg-[#F4F7F7] rounded-2xl px-5 py-4 mt-5">
            <div>
              <p className="text-[16px] font-semibold text-[#1A3D3D]">Hago consultas virtuales</p>
              <p className="text-[15px] md:text-sm text-[#666666] mt-0.5">Los tutores te encuentran con el filtro de consulta virtual.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!!datos.virtual}
              aria-label="Hago consultas virtuales"
              onClick={() => cambiar('virtual', !datos.virtual)}
              className="relative shrink-0 rounded-full transition-colors duration-300"
              style={{ width: 52, height: 30, backgroundColor: datos.virtual ? '#25D366' : '#D1D5DB' }}
            >
              <span
                className="absolute rounded-full bg-white shadow transition-all duration-300"
                style={{ top: 3, left: datos.virtual ? 25 : 3, width: 24, height: 24 }}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 bg-[#F4F7F7] rounded-2xl px-5 py-4 mt-5">
            <div>
              <p className="text-[16px] font-semibold text-[#1A3D3D]">Atiendo a domicilio</p>
              <p className="text-[15px] md:text-sm text-[#666666] mt-0.5">Suma una insignia a tu perfil.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={datos.dom}
              aria-label="Atiendo a domicilio"
              onClick={() => cambiar('dom', !datos.dom)}
              className="relative shrink-0 rounded-full transition-colors duration-300"
              style={{ width: 52, height: 30, backgroundColor: datos.dom ? '#25D366' : '#D1D5DB' }}
            >
              <span
                className="absolute rounded-full bg-white shadow transition-all duration-300"
                style={{ top: 3, left: datos.dom ? 25 : 3, width: 24, height: 24 }}
              />
            </button>
          </div>

          {(datos.dom || datos.virtual) && (
            <>
              <label className={CLASE_LABEL} htmlFor="ob-wa-dom">Tu WhatsApp<Obligatorio /></label>
              <CampoWhatsapp id="ob-wa-dom" valor={datos.wa} onCambio={(v) => cambiar('wa', v)} />
              <p className={CLASE_AYUDA}>Obligatorio si atendés a domicilio o hacés consultas virtuales, para que los tutores coordinen con vos.</p>
            </>
          )}

          {datos.dom && (
            <>
              <div className="flex items-center justify-between gap-4 bg-[#F4F7F7] rounded-2xl px-5 py-4 mt-5">
                <div>
                  <p className="text-[16px] font-semibold text-[#1A3D3D]">También atiendo urgencias</p>
                  <p className="text-[15px] md:text-sm text-[#666666] mt-0.5">Los tutores te encuentran con el filtro de urgencia a domicilio.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!!datos.urg}
                  aria-label="Atiendo urgencias a domicilio"
                  onClick={() => cambiar('urg', !datos.urg)}
                  className="relative shrink-0 rounded-full transition-colors duration-300"
                  style={{ width: 52, height: 30, backgroundColor: datos.urg ? '#25D366' : '#D1D5DB' }}
                >
                  <span
                    className="absolute rounded-full bg-white shadow transition-all duration-300"
                    style={{ top: 3, left: datos.urg ? 25 : 3, width: 24, height: 24 }}
                  />
                </button>
              </div>
            </>
          )}

          {/* TOGGLE: ATIENDO EN CONSULTORIO O VETERINARIAS */}
          <div className="flex items-center justify-between gap-4 bg-[#F4F7F7] rounded-2xl px-5 py-4 mt-5">
            <div>
              <p className="text-[16px] font-semibold text-[#1A3D3D]">Atiendo en consultorio o veterinarias</p>
              <p className="text-[15px] md:text-sm text-[#666666] mt-0.5">Los tutores van a ver dónde encontrarte.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!!(datos.consultorio || datos.zonas.length > 0)}
              aria-label="Atiendo en consultorio o veterinarias"
              onClick={() => {
                if (datos.consultorio || datos.zonas.length > 0) {
                  // Al apagarlo, si hay veterinarias cargadas, avisamos antes de borrarlas
                  if (datos.zonas.length > 0 && !window.confirm('Se van a borrar las veterinarias que sumaste. ¿Querés continuar?')) return;
                  setDatos((previo) => ({ ...previo, consultorio: false, zonas: [] }));
                  setTextoLugar('');
                } else {
                  cambiar('consultorio', true);
                }
              }}
              className="relative shrink-0 rounded-full transition-colors duration-300"
              style={{ width: 52, height: 30, backgroundColor: (datos.consultorio || datos.zonas.length > 0) ? '#25D366' : '#D1D5DB' }}
            >
              <span
                className="absolute rounded-full bg-white shadow transition-all duration-300"
                style={{ top: 3, left: (datos.consultorio || datos.zonas.length > 0) ? 25 : 3, width: 24, height: 24 }}
              />
            </button>
          </div>

          {(datos.consultorio || datos.zonas.length > 0) && (
          <>
          <div className="flex items-center gap-3 mt-8 mb-3">
            {datos.zonas.length > 0 && (
              <span className="w-9 h-9 rounded-full bg-[#2D6A6A] text-white flex items-center justify-center shrink-0">
                <Plus className="w-5 h-5" strokeWidth={3} />
              </span>
            )}
            <span className="font-['Montserrat'] font-extrabold text-xl leading-tight text-[#1A3D3D]">
              {datos.zonas.length ? '¿Atendés en otra veterinaria? Podés sumarla' : 'Sumá la clínica o consultorio donde atendés'}
            </span>
          </div>
          <BuscadorLugares onElegir={agregarLugar} texto={textoLugar} setTexto={setTextoLugar} />

          {datos.zonas.flatMap((zona) => zona.clinicas.map((clinica) => (
            <div key={clinica.id} className="flex items-start gap-3 border border-gray-200 rounded-2xl px-4 py-3.5 mt-2.5">
              <Building2 className="w-[22px] h-[22px] text-[#2D6A6A] mt-0.5 shrink-0" strokeWidth={1.5} />
              <div className="flex-1 min-w-0">
                <p className="text-[15px] font-bold text-[#1A3D3D]">{clinica.nombrePropio}</p>
                <p className="text-[15px] md:text-sm text-[#666666] mt-0.5 leading-snug">{direccionCorta(clinica.direccion)}</p>
                {clinica.telefono && <p className="text-[15px] md:text-sm text-[#666666] mt-0.5">{clinica.telefono}</p>}
                <p className="text-[15px] md:text-[12px] font-semibold text-[#2D6A6A] mt-2 flex items-center gap-1">
                  <CheckCircle2 className="w-[15px] h-[15px]" /> Confirmado con Google{clinica.barrio ? ` · Barrio: ${clinica.barrio}` : ''}
                </p>
              </div>
              <button type="button" aria-label="Quitar lugar" onClick={() => quitarLugar(zona.id, clinica.id)} className="text-gray-400 hover:text-red-500 transition-colors p-1">
                <Trash2 className="w-[18px] h-[18px]" />
              </button>
            </div>
          )))}
          </>
          )}
        </>
      );
    }

    if (etapa === 5) {
      return (
        <>
          <EtiquetaConVisibilidad id="ob-email" texto="Email de contacto" valor={datos.emailV} onCambio={(v) => cambiar('emailV', v)} sinNadie />
          <input id="ob-email" type="email" value={datos.email} onChange={(e) => cambiar('email', e.target.value)} placeholder="nombre@email.com" autoComplete="off" className={CLASE_INPUT} />
          <p className={CLASE_AYUDA}>{EXPLICACION_VISIBILIDAD[datos.emailV]}</p>

          {(datos.dom || datos.virtual) ? (
            <div className="mt-6 bg-[#F4F7F7] rounded-2xl px-4 py-3.5 flex gap-2.5">
              <MessageCircle className="w-5 h-5 text-[#25D366] shrink-0" strokeWidth={1.5} />
              <p className="text-[15px] md:text-[14px] font-medium text-[#1A3D3D] leading-relaxed">Tu WhatsApp ya está cargado y es visible para todos, porque atendés a domicilio o hacés consultas virtuales.</p>
            </div>
          ) : (
            <>
              <EtiquetaConVisibilidad id="ob-wa" texto="WhatsApp (opcional)" valor={datos.waV} onCambio={(v) => cambiar('waV', v)} />
              <CampoWhatsapp id="ob-wa" valor={datos.wa} onCambio={(v) => cambiar('wa', v)} />
              <p className={CLASE_AYUDA}>{EXPLICACION_VISIBILIDAD[datos.waV]}</p>
            </>
          )}

          <label className={CLASE_LABEL} htmlFor="ob-ig">Instagram (opcional)</label>
          <input id="ob-ig" value={datos.ig} onChange={(e) => cambiar('ig', e.target.value.replace(/^@/, ''))} placeholder="@tu_usuario" autoComplete="off" className={CLASE_INPUT} />

          <label className={CLASE_LABEL} htmlFor="ob-tiktok">TikTok (opcional)</label>
          <input id="ob-tiktok" value={datos.tiktok} onChange={(e) => cambiar('tiktok', e.target.value.replace(/^@/, ''))} placeholder="@tu_usuario" autoComplete="off" className={CLASE_INPUT} />

          <label className={CLASE_LABEL} htmlFor="ob-linkedin">LinkedIn (opcional)</label>
          <input id="ob-linkedin" value={datos.linkedin} onChange={(e) => cambiar('linkedin', e.target.value)} placeholder="Link de tu perfil" autoComplete="off" className={CLASE_INPUT} />

          <label className={CLASE_LABEL} htmlFor="ob-facebook">Facebook (opcional)</label>
          <input id="ob-facebook" value={datos.facebook} onChange={(e) => cambiar('facebook', e.target.value)} placeholder="Link de tu perfil" autoComplete="off" className={CLASE_INPUT} />
        </>
      );
    }

    if (etapa === 6) {
      return (
        <>
          <label className={CLASE_LABEL} htmlFor="ob-bio">Tu presentación<Obligatorio /></label>
          <textarea
            id="ob-bio"
            rows={5}
            maxLength={350}
            value={datos.bio}
            onChange={(e) => cambiar('bio', e.target.value)}
            placeholder="Soy médica veterinaria y me dedico a la cirugía de pequeños animales hace diez años."
            className={`${CLASE_INPUT} resize-none`}
          />
          <p className="text-right text-[15px] md:text-sm text-[#666666] mt-2">{datos.bio.length} / 350</p>
          {/* Frases guía y ejemplo para quien no sabe qué escribir */}
          <AyudaSobreMi tipo="profesional" valor={datos.bio} onCambio={(v) => cambiar('bio', v)} idCampo="ob-bio" maximo={350} />
        </>
      );
    }

    if (etapa === 7) {
      return (
        <>
          <p className={`${CLASE_AYUDA} mt-5`}>Hasta {LIMITE_GALERIA} fotos. Después las podés ordenar y sumar más desde tu perfil.</p>

          {datos.galeria.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-4">
              {datos.galeria.map((item) => (
                <div key={item.id} className="relative bg-[#F4F7F7] rounded-2xl overflow-hidden border border-gray-100">
                  <div className="aspect-square relative overflow-hidden">
                    <img src={item.url} alt={item.epigrafe || 'Foto de la galería'} className="w-full h-full object-cover" />
                    {item.esSensible && (
                      <div className="absolute inset-0 bg-[#1A3D3D]/70 flex items-center justify-center pointer-events-none">
                        <span className="flex items-center gap-1.5 bg-white/90 text-[#1A3D3D] text-[15px] md:text-[11px] font-black uppercase tracking-[0.08em] md:tracking-widest px-2.5 py-1.5 rounded-full">
                          <AlertTriangle className="w-3 h-3" /> Sensible
                        </span>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => actualizarGaleria(item.id, 'esSensible', !item.esSensible)}
                    title={item.esSensible ? 'Quitar aviso de contenido sensible' : 'Marcar como contenido sensible'}
                    aria-label="Marcar como contenido sensible"
                    className={`absolute top-2 left-2 p-1.5 rounded-full shadow-md ${item.esSensible ? 'bg-[#FF9800] text-white' : 'bg-white/90 text-[#666666] hover:bg-yellow-50'}`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    onClick={() => quitarFotoGaleria(item.id)}
                    aria-label="Quitar foto"
                    className="absolute top-2 right-2 p-1.5 bg-white/90 text-red-500 rounded-full shadow-md hover:bg-red-50"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={3} />
                  </button>
                  <div className="p-2.5">
                    <input
                      type="text"
                      placeholder="Descripción opcional..."
                      value={item.epigrafe || ''}
                      maxLength={80}
                      onChange={(e) => actualizarGaleria(item.id, 'epigrafe', e.target.value)}
                      className="w-full text-[15px] md:text-[13px] font-medium text-[#666666] bg-transparent outline-none placeholder:text-gray-300 border-b border-gray-200 pb-1 focus:border-[#2D6A6A] transition-colors"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {datos.galeria.length < LIMITE_GALERIA ? (
            <ZonaArrastre as="label" onArchivos={manejarGaleria} accept="image/*" onRechazo={setError} multiple bloqueada={subiendoGaleria} className={`mt-4 w-full border-2 border-dashed border-[#2D6A6A]/40 rounded-2xl px-4 py-6 text-[#2D6A6A] text-[15px] font-semibold flex items-center justify-center gap-2.5 transition-all duration-300 ${subiendoGaleria ? 'bg-[#2D6A6A]/5 cursor-not-allowed' : 'cursor-pointer hover:bg-[#2D6A6A]/5 hover:border-[#2D6A6A]'}`}>
              {subiendoGaleria
                ? <><CirculoCarga className="w-5 h-5" /> Subiendo fotos…</>
                : <><ImageIcon className="w-5 h-5" /> <span>Agregar<OArrastrar /> fotos ({datos.galeria.length}/{LIMITE_GALERIA})</span></>}
              <input type="file" accept="image/*" multiple className="hidden" onChange={manejarGaleria} disabled={subiendoGaleria} />
            </ZonaArrastre>
          ) : (
            <p className="mt-4 text-[15px] md:text-sm font-semibold text-gray-400 text-center">Llegaste al límite de {LIMITE_GALERIA} fotos.</p>
          )}
          <p className={CLASE_AYUDA}>Marcá con el triángulo las imágenes que muestren contenido sensible.</p>
        </>
      );
    }

    // etapa === 8: casos clínicos
    return (
      <>
        <p className={`${CLASE_AYUDA} mt-5`}>Contá casos que hayas resuelto, con fotos si podés. Hasta {LIMITE_CASOS} casos por ahora; después sumás más desde tu perfil.</p>

        {datos.casos.map((caso, indice) => (
          <div key={caso.id} className="border border-gray-200 rounded-2xl p-4 mt-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[15px] md:text-[12px] font-bold text-[#2D6A6A] uppercase tracking-[0.08em] md:tracking-widest">Caso {indice + 1}</p>
              <button type="button" aria-label="Quitar caso" onClick={() => quitarCaso(caso.id)} className="p-1.5 text-gray-400 hover:text-red-500 transition-colors"><Trash2 className="w-[18px] h-[18px]" /></button>
            </div>

            <div className="flex flex-wrap gap-2 mb-3">
              {caso.fotos.map((foto, i) => (
                <div key={foto} className="relative w-16 h-16 rounded-xl overflow-hidden border-2 border-gray-200">
                  <img src={foto} alt={`Foto ${i + 1} del caso`} className="w-full h-full object-cover" />
                  <button type="button" aria-label="Quitar foto" onClick={() => quitarFotoCaso(caso.id, i)} className="absolute top-0.5 right-0.5 p-0.5 bg-white/90 text-red-500 rounded-full">
                    <X className="w-3 h-3" strokeWidth={3} />
                  </button>
                </div>
              ))}
              {caso.fotos.length < LIMITE_FOTOS_CASO && (
                <ZonaArrastre as="label" onArchivos={(e) => manejarFotosCaso(e, caso.id)} accept="image/*" onRechazo={setError} multiple bloqueada={subiendoCaso !== null} className={`w-16 h-16 rounded-xl border-2 border-dashed border-[#2D6A6A]/40 flex flex-col items-center justify-center text-[#2D6A6A] bg-white transition-colors ${subiendoCaso !== null ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:bg-[#2D6A6A]/5 hover:border-[#2D6A6A]'}`}>
                  {subiendoCaso === caso.id ? <CirculoCarga className="w-5 h-5" /> : <ImageIcon className="w-5 h-5 mb-0.5" />}
                  <span className="text-[15px] md:text-[11px] font-black uppercase">{subiendoCaso === caso.id ? '' : 'Foto'}</span>
                  {subiendoCaso !== caso.id && <OArrastrar linea />}
                  <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => manejarFotosCaso(e, caso.id)} disabled={subiendoCaso !== null} />
                </ZonaArrastre>
              )}
            </div>

            <div className="flex flex-col md:flex-row gap-2.5">
              <input aria-label="Paciente" value={caso.nombre} onChange={(e) => actualizarCaso(caso.id, 'nombre', e.target.value)} placeholder="Paciente (ej: Firulais)" autoComplete="off" className={`${CLASE_INPUT} md:w-1/3`} />
              <input aria-label="Patología o motivo" value={caso.patologia} onChange={(e) => actualizarCaso(caso.id, 'patologia', e.target.value)} placeholder="Patología o motivo" autoComplete="off" className={CLASE_INPUT} />
            </div>
            <textarea
              aria-label="Relato del caso"
              rows={4}
              maxLength={600}
              value={caso.desc}
              onChange={(e) => actualizarCaso(caso.id, 'desc', e.target.value)}
              placeholder="Contá la historia clínica, el tratamiento y la evolución…"
              className={`${CLASE_INPUT} resize-none mt-2.5`}
            />
            <p className="text-right text-[15px] md:text-sm text-[#666666] mt-1.5">{caso.desc.length} / 600</p>
          </div>
        ))}

        {datos.casos.length < LIMITE_CASOS && (
          <button type="button" onClick={agregarCaso} className={`${CLASE_BTN_SECUNDARIO} mt-4 inline-flex items-center gap-2`}>
            <Plus className="w-4 h-4" /> {datos.casos.length > 0 ? 'Agregar otro caso' : 'Agregar un caso'}
          </button>
        )}
      </>
    );
  };

  // ==========================================
  // PANTALLA
  // ==========================================
  return (
    <div className="min-h-screen bg-[#F4F7F7] font-['Inter'] text-[#333333] selection:bg-[#2D6A6A] selection:text-white">
      {/* Ventana para encuadrar la foto de perfil */}
      {recorte.abierto && (
        <div className="fixed inset-0 bg-[#1A3D3D]/40 backdrop-blur-md z-[200] flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] w-full max-w-lg overflow-hidden shadow-2xl flex flex-col">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center">
              <div>
                <h3 className="font-bold font-['Montserrat'] text-xl text-[#1A3D3D]">Encuadre de la foto</h3>
                <p className="text-[15px] md:text-sm text-[#666666] mt-1">Arrastrá para mover la imagen o usá el zoom.</p>
              </div>
              <button onClick={() => setRecorte({ abierto: false, imagen: null })} className="p-2.5 bg-gray-100 rounded-full hover:bg-red-100 hover:text-red-500 transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="bg-[#F4F7F7] p-8 flex justify-center items-center">
              <RecortadorFoto
                imagen={recorte.imagen}
                onAplicar={subirFotoRecortada}
                onCancelar={() => setRecorte({ abierto: false, imagen: null })}
              />
            </div>
          </div>
        </div>
      )}

      {/* Barra superior simple */}
      <header className="h-16 bg-white/90 backdrop-blur-md border-b border-gray-100 flex items-center px-6 md:px-10">
        <div className="max-w-[1100px] w-full mx-auto flex items-center">
          <div className="text-[#1A3D3D] font-['Montserrat'] font-extrabold text-xl tracking-tight">
            Portal Veterinario<span className="text-[#2D6A6A]">.</span>
          </div>
        </div>
      </header>

      <div className="max-w-[1100px] mx-auto px-4 md:px-8 py-8 md:py-12 flex flex-col lg:flex-row lg:justify-center gap-8 items-start">
        {/* Tarjeta en vivo: solo se ve en PC */}
        <aside className="hidden lg:block lg:w-[280px] shrink-0 sticky top-8">
          <TarjetaViva datos={datos} paso={paso} />
        </aside>

        {/* Cuestionario */}
        <main className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-6 md:p-10 max-w-[640px] w-full flex-1 min-w-0">
          {/* Aviso al corregir: recuerda el motivo del rechazo mientras edita */}
          {esCorreccion && paso < TOTAL_PASOS && (
            <div className="bg-red-50 border border-red-100 rounded-2xl px-4 py-3.5 mb-6 flex gap-3">
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-[15px] font-bold text-[#1A3D3D]">Estás corrigiendo tu solicitud</p>
                <p className="text-[15px] md:text-[14px] font-medium text-[#666666] leading-relaxed mt-1 whitespace-pre-line">
                  {motivoRechazo ? `Motivo: ${motivoRechazo}` : 'Revisá tus datos y volvé a enviarlos.'}
                </p>
              </div>
            </div>
          )}
          <BarraPasos paso={enEncuesta ? TOTAL_PASOS : paso} onIrAPaso={esCorreccion && paso < TOTAL_PASOS ? irAPaso : null} />

          {paso < TOTAL_PASOS && enEncuesta ? (
            <PantallaComoLlegaste
              datos={datos}
              cambiar={cambiar}
              error={error}
              guardando={guardando}
              onVolver={() => { setEnEncuesta(false); setError(''); }}
              onEnviar={enviarDesdeEncuesta}
            />
          ) : paso < TOTAL_PASOS ? (
            <>
              <p className="text-[15px] md:text-[13px] font-semibold text-[#2D6A6A] mb-1.5">Paso {paso + 1} de {TOTAL_PASOS}</p>
              <h1 className="font-['Montserrat'] font-extrabold text-2xl md:text-[28px] leading-tight text-[#1A3D3D] mb-2">{TITULOS[ORDEN[paso]]}</h1>
              <p className="text-[16px] md:text-[17px] leading-relaxed text-[#666666]">{SUBTITULOS[ORDEN[paso]]}</p>

              {/* Al arrancar el alta: tarjeta para activar los avisos (en iPhone, primero instalar el acceso directo).
                  Solo en el primer paso; en iPhone abierto desde el ícono, en el paso en que esté (una vez por visita). */}
              {!esCorreccion && !esVistaPrueba && (paso === 0 || (esIOS() && estaInstalada())) && <TarjetaAvisosAlta key={paso} className="mt-5" />}

              {renderPaso()}

              <AvisoCampo mensaje={error} />

              <div className="flex flex-col gap-3 mt-6">
                <div className={`grid gap-3 ${paso > 0 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {paso > 0 && (
                    <button type="button" onClick={volver} disabled={guardando} className={CLASE_BTN_VOLVER}>Volver</button>
                  )}
                  <button aria-busy={guardando} type="button" onClick={irAlSiguiente} disabled={guardando || hayAlgoSubiendo} className={CLASE_BTN_PRIMARIO}>
                    {guardando && <CirculoCarga className="w-4 h-4" />}
                    Siguiente
                  </button>
                </div>
                {paso >= PRIMER_PASO_OPCIONAL && (
                  <button
                    type="button"
                    onClick={completarDespues}
                    disabled={guardando || hayAlgoSubiendo}
                    className="mx-auto mt-1 text-[15px] md:text-[13px] font-semibold text-[#666666] hover:text-[#1A3D3D] underline underline-offset-4 transition-colors disabled:opacity-50"
                  >
                    Omitir
                  </button>
                )}
              </div>
            </>
          ) : (
            /* Pantalla final */
            <div className="text-center py-2">
              <div className="w-16 h-16 rounded-full bg-[#F4F7F7] text-[#2D6A6A] flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-9 h-9" strokeWidth={1.5} />
              </div>
              <h1 className="font-['Montserrat'] font-extrabold text-2xl md:text-[28px] leading-tight text-[#1A3D3D] mb-2.5">
                ¡Listo{datos.nombre.trim() ? `, ${datos.nombre.trim().split(' ')[0]}` : ''}!
              </h1>
              <p className="text-[16px] md:text-[17px] leading-relaxed text-[#666666] max-w-sm mx-auto">
                Recibimos tu matrícula. La verificamos en 24 a 48 horas y te avisamos por mail.
              </p>
              <CartelAvisoVerificacion />
              <div className="bg-[#F4F7F7] rounded-2xl px-4 py-3.5 my-6 text-left text-[15px] font-medium text-[#1A3D3D] leading-relaxed">
                {deBolsa
                  ? 'Ya podés ir armando tu publicación. Apenas verifiquemos tu cuenta, se publica sola.'
                  : 'Mientras esperás, podés seguir completando tu perfil, por ejemplo con tus investigaciones. Apenas te verifiquemos, sale publicado.'}
              </div>
              {deBolsa && (
                <button type="button" onClick={irALaBolsa} className={armarClaseBoton('principal', false, 'w-full mb-3')}>
                  Marcarme como disponible
                </button>
              )}
              <BotonCompartirPerfil
                tipo="profesional"
                slug={currentUser?.slug}
                nombre={`${datos.nombre || ''} ${datos.apellido || ''}`.trim()}
                subtitulo={datos.esp || ''}
                foto={datos.foto || ''}
                variante={deBolsa ? 'secundario' : 'principal'}
                texto="Compartir mi perfil"
                className="w-full"
              />
              <button type="button" onClick={() => navigate('/ecosistema')} className="mt-4 text-[15px] md:text-[14px] font-bold text-[#2D6A6A] hover:text-[#1A3D3D] underline underline-offset-4 transition-colors">
                Ir a mi perfil
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}