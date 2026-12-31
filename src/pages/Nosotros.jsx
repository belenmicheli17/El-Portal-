import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ShieldCheck, Clock, Lock, Search, MapPin, MessageCircle, Stethoscope, Hospital,
  GraduationCap, Briefcase, ArrowRight, UserCheck, Quote, ChevronDown,
  Check, X, Star, Flag, Store, BookOpen, FileText, Upload
} from 'lucide-react';
import { useAlVer } from './inicio';
import BarraCupos from '../components/BarraCupos';
import { DIAS_DE_VIGENCIA } from '../data/bolsaOpciones';
import { RenglonSugerencias } from '../components/BuzonSugerencias';
import FotoAmpliable, { PieFotoMama } from '../components/FotoAmpliable';

// Página "Quiénes somos y cómo funciona" de Portal Veterinario. Funciona con pestañas (las pills):
// cada una muestra su contenido; abajo van las preguntas frecuentes, separadas por tipo de persona.
// La pestaña queda en la dirección (?seccion=...). /como-funciona abre "Cómo funciona".
// Si alguien entra con #pregunta-... en la dirección, se abre esa pregunta.

const NOMBRE = 'Portal Veterinario';

const PESTANAS = [
  { id: 'quienes-somos', label: 'Quiénes somos' },
  { id: 'como-funciona', label: 'Cómo funciona' },
  { id: 'bolsa', label: 'Bolsa de trabajo' },
  { id: 'profesionales', label: 'Para profesionales' }
];

// Preguntas frecuentes por tipo de persona (cada pestaña abre con el grupo que más le corresponde)
const GRUPOS_PREGUNTAS = [
  {
    id: 'tutores', label: 'Tutores', Icono: Search,
    preguntas: [
      { id: 'tutor-gratis', p: '¿Es gratis? ¿Tengo que registrarme?', r: 'Es gratis y no necesitás cuenta. Buscás en la Cartilla y escribís directo al profesional o a la clínica.' },
      { id: 'tutor-real', p: '¿Cómo sé que el profesional es real?', r: 'Antes de aparecer en la Cartilla, cada perfil se revisa a mano: la matrícula y el título o carnet tienen que coincidir.' },
      { id: 'tutor-guardias', p: '¿Hay guardias o atención de urgencia?', r: 'Sí. En la Cartilla filtrá por «Guardia 24hs» o «Urgencia a domicilio».' },
      { id: 'tutor-zona', p: 'No encuentro a nadie en mi zona, ¿qué hago?', r: 'Se suman profesionales todos los días. Mientras tanto, probá con zonas cercanas o filtrá por atención a domicilio o consulta virtual.' }
    ]
  },
  {
    id: 'profesionales', label: 'Profesionales', Icono: Stethoscope,
    preguntas: [
      { id: 'pro-gratis', p: '¿Tiene costo sumarme?', r: `No. Hoy, sumarte a ${NOMBRE} es gratis.` },
      { id: 'pro-gano', p: '¿Qué gano estando en la Cartilla?', r: 'Que te encuentren. Los tutores buscan por especialidad, zona y tipo de animal, y te escriben directo a tu WhatsApp o mail.' },
      { id: 'pro-datos', p: '¿Quién ve mi teléfono y mi mail?', r: 'Lo elegís vos. Tu mail: todos o solo colegas verificados. Tu WhatsApp: todos, solo colegas verificados o nadie. Si atendés a domicilio o hacés consultas virtuales, tu WhatsApp lo ve todo el mundo, porque así te contactan los tutores. La foto de tu título no se muestra nunca.' },
      { id: 'pro-varias', p: '¿Puedo estar si atiendo en varios lugares o hago domicilios?', r: 'Sí. Cargás cada lugar donde atendés y marcás si hacés domicilio, urgencias o consultas virtuales.' },
      { id: 'pro-baja', p: '¿Puedo ocultar mi perfil o darme de baja?', r: 'Sí. Escribí a portalveterinario.ar@gmail.com y se resuelve.' },
      { id: 'pro-diferencia', p: '¿En qué se diferencia de Instagram o de Google?', r: 'Acá te encuentran por especialidad, zona y tipo de animal, entre perfiles verificados. No dependés de un algoritmo ni de publicar todos los días.' }
    ]
  },
  {
    id: 'clinicas', label: 'Clínicas', Icono: Hospital,
    preguntas: [
      { id: 'cli-sedes', p: '¿Puedo cargar varias sedes?', r: 'Sí. Cada sede aparece en la Cartilla con su propia dirección.' },
      { id: 'cli-equipo', p: '¿Puedo sumar a mi equipo de veterinarios/as?', r: 'Sí, desde el editor de tu clínica.' },
      { id: 'cli-busqueda', p: '¿Cómo publico una búsqueda?', r: 'Desde la Bolsa de trabajo. Se postulan profesionales y estudiantes verificados, y ves sus datos para escribirles.' },
      { id: 'cli-google', p: '¿Me ayuda a aparecer en Google?', r: 'Sí. La página de tu clínica está preparada para Google. Sumá su link en tu ficha de Google Maps para que te encuentren más.' }
    ]
  },
  {
    id: 'estudiantes', label: 'Estudiantes', Icono: GraduationCap,
    preguntas: [
      { id: 'est-sirve', p: '¿Para qué me sirve si todavía no me recibí?', r: 'Para armar tu perfil, mostrar tu experiencia y postularte a búsquedas de asistente en la Bolsa de trabajo.' },
      { id: 'est-recibo', p: '¿Qué pasa con mi perfil cuando me reciba?', r: 'Tocás «Ya me recibí» en tu cuenta y, con tu matrícula, tu perfil pasa a profesional. No empezás de cero.' },
      { id: 'est-busquedas', p: '¿A qué búsquedas me puedo postular?', r: 'A las de asistente de la Bolsa de trabajo.' }
    ]
  },
  {
    id: 'bolsa', label: 'Bolsa de trabajo', Icono: Briefcase,
    preguntas: [
      { id: 'bolsa-cuesta', p: '¿Publicar cuesta?', r: 'No, es gratis.' },
      { id: 'bolsa-contacto', p: '¿Quién ve mis datos de contacto?', r: 'Solo las cuentas verificadas. Del otro lado siempre hay un colega o una clínica real.' },
      { id: 'bolsa-dura', p: '¿Cuánto dura una publicación?', r: `${DIAS_DE_VIGENCIA} días. Antes de que venza, la renovás desde «Mis publicaciones».` }
    ]
  }
];

const GRUPO_POR_PESTANA = { 'quienes-somos': 'tutores', 'como-funciona': 'profesionales', bolsa: 'bolsa', profesionales: 'profesionales' };

// Qué pedimos según el tipo de cuenta
const TIPOS = {
  profesional: { label: 'Profesionales', Icono: Stethoscope, pedimos: ['Matrícula provincial o nacional', 'Foto del título o carnet'], nota: 'El perfil aparece en la Cartilla recién cuando queda verificado.' },
  clinica: { label: 'Clínicas', Icono: Hospital, pedimos: ['Matrícula del director/a técnico/a', 'Foto de su título o carnet', 'Ubicación desde Google Maps'], nota: 'La dirección sale de Google, así que la ubicación es la real.' },
  alumnx: { label: 'Estudiantes', Icono: GraduationCap, pedimos: ['Facultad donde cursa', 'Comprobante de que está cursando'], nota: 'No aparecen en la Cartilla: su perfil se comparte por link y pueden postularse como asistentes.' }
};

// ---------- Piezas reutilizables ----------

function TituloSeccion({ etiqueta, titulo, bajada, centrado = false, etiquetaSoloPc = false }) {
  return (
    <div className={`mb-7 md:mb-10 ${centrado ? 'text-center' : ''}`}>
      <p className={`text-[15px] md:text-[13px] font-bold tracking-[0.15em] uppercase text-[#2D6A6A] mb-2 ${etiquetaSoloPc ? 'hidden md:block' : ''}`}>{etiqueta}</p>
      <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[28px] md:text-[38px] tracking-tight leading-tight">{titulo}</h2>
      <div className={`w-10 h-[3px] bg-[#2D6A6A] rounded-full mt-3 ${centrado ? 'mx-auto' : ''}`} />
      {bajada && <div className={`text-[#666666] text-[16px] leading-relaxed mt-4 max-w-2xl ${centrado ? 'mx-auto' : ''}`}>{bajada}</div>}
    </div>
  );
}

// Sello "Verificado" igual al de los perfiles: cuadradito verde con escudo
function Sello({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 text-[15px] md:text-[13px] font-bold text-[#1A3D3D] ${className}`}>
      <span className="bg-[#2D6A6A] p-1.5 rounded-xl"><ShieldCheck className="w-4 h-4 text-white" /></span> Verificado
    </span>
  );
}

// Sello de socio fundador igual al de los perfiles
function SelloFundador() {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#FFF6DD] text-[#8a6200] text-[15px] md:text-[13px] font-extrabold uppercase tracking-[0.08em]">
      <Star className="w-3 h-3 fill-current" /> Socio fundador
    </span>
  );
}

// ---------- Preguntas frecuentes ----------

function PreguntasFrecuentes({ grupoInicial, soloBolsa = false }) {
  const location = useLocation();
  const desdeLink = location.hash.startsWith('#pregunta-') ? location.hash.slice(10) : '';
  const grupoDelLink = GRUPOS_PREGUNTAS.find((g) => g.preguntas.some((q) => q.id === desdeLink))?.id;
  const [grupo, setGrupo] = useState(grupoDelLink || grupoInicial);
  const [abierta, setAbierta] = useState(desdeLink || '');
  const elegido = GRUPOS_PREGUNTAS.find((g) => g.id === grupo) || GRUPOS_PREGUNTAS[0];

  // Celu: la fila de botones va repetida tres veces para poder deslizar sin fin;
  // siempre volvemos a la copia del medio sin que se note
  const fila = useRef(null);
  const espera = useRef(null);

  // Deja un botón justo en el centro de la fila (sin mover la página)
  const centrar = (boton, suave) => {
    const caja = fila.current;
    if (!caja || !boton || caja.scrollWidth <= caja.clientWidth) return;
    const b = boton.getBoundingClientRect();
    const c = caja.getBoundingClientRect();
    caja.scrollBy({ left: b.left + b.width / 2 - (c.left + c.width / 2), behavior: suave ? 'smooth' : 'auto' });
  };

  const volverAlMedio = () => {
    const caja = fila.current;
    if (!caja || caja.scrollWidth <= caja.clientWidth) return;
    const primeros = caja.querySelectorAll('[data-primero]');
    if (primeros.length < 3 || !primeros[0].offsetWidth) return;
    const ancho = primeros[1].offsetLeft - primeros[0].offsetLeft; // lo que mide una copia
    const inicio = primeros[1].offsetLeft - primeros[0].offsetLeft;
    const centro = caja.scrollLeft + caja.clientWidth / 2 - (primeros[0].offsetLeft - caja.offsetLeft);
    if (centro < inicio) caja.scrollLeft += ancho;
    else if (centro > inicio + ancho) caja.scrollLeft -= ancho;
  };

  // Cuando deja de moverse, acomodamos
  const alDeslizar = () => {
    clearTimeout(espera.current);
    espera.current = setTimeout(volverAlMedio, 120);
  };

  // Al entrar, el grupo elegido queda al medio
  useEffect(() => {
    centrar(fila.current?.querySelector(`[data-copia="1"][data-grupo="${grupo}"]`), false);
    return () => clearTimeout(espera.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Si llegaron con el link de una pregunta, bajamos hasta ella
  useEffect(() => {
    if (!desdeLink) return undefined;
    const t = setTimeout(() => document.getElementById(`pregunta-${desdeLink}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
    return () => clearTimeout(t);
  }, [desdeLink]);

  return (
    <section className="max-w-3xl mx-auto px-6 py-16 md:py-20" id="preguntas">
      <h2 className="text-center font-['Montserrat'] font-black text-[#1A3D3D] text-[26px] md:text-[32px] tracking-tight">Preguntas frecuentes</h2>
      <div ref={fila} onScroll={alDeslizar} className={`gap-2 mt-6 mb-8 overflow-x-auto md:flex-wrap md:justify-center -mx-6 px-6 py-1 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${soloBolsa ? 'hidden md:flex' : 'flex'}`}>
        {[0, 1, 2].map((copia) => GRUPOS_PREGUNTAS.map(({ id, label, Icono }, i) => {
          const repetido = copia !== 1; // las copias de los costados solo existen en el celu
          const esBolsa = id === 'bolsa';
          return (
            <button
              key={`${copia}-${id}`}
              type="button"
              data-copia={copia}
              data-grupo={id}
              data-primero={i === 0 ? '' : undefined}
              tabIndex={repetido ? -1 : undefined}
              aria-hidden={repetido || undefined}
              aria-pressed={grupo === id}
              onClick={(e) => { setGrupo(id); setAbierta(''); centrar(e.currentTarget, true); }}
              className={`shrink-0 items-center gap-2 px-4 py-2.5 rounded-lg border-2 text-[15px] md:text-[13px] font-bold shadow-sm transition-colors ${esBolsa ? (repetido ? 'hidden' : 'hidden md:inline-flex') : (repetido ? 'inline-flex md:hidden' : 'inline-flex')} ${grupo === id ? 'bg-[#2D6A6A] border-[#2D6A6A] text-white' : 'bg-white text-[#1A3D3D] border-[#2D6A6A]/35 hover:border-[#2D6A6A]'}`}
            >
              <Icono className="w-4 h-4" /> {label}
            </button>
          );
        }))}
      </div>
      <div className={`bg-white rounded-[24px] border border-gray-100 shadow-sm divide-y divide-gray-100 px-6 md:px-8 ${soloBolsa ? 'mt-6 md:mt-0' : ''}`}>
        {elegido.preguntas.map(({ id, p, r }) => {
          const estaAbierta = abierta === id;
          return (
            <div key={id} id={`pregunta-${id}`} className="scroll-mt-40">
              <button type="button" onClick={() => setAbierta(estaAbierta ? '' : id)} aria-expanded={estaAbierta} className="w-full flex items-center justify-between gap-4 py-5 text-left">
                <span className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[16px] md:text-[17px]">{p}</span>
                <ChevronDown className={`w-5 h-5 text-[#2D6A6A] shrink-0 transition-transform duration-300 ${estaAbierta ? 'rotate-180' : ''}`} />
              </button>
              {/* Se abre con animación (el alto pasa de 0 a su tamaño) */}
              <div className={`grid transition-all duration-300 ease-out ${estaAbierta ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                <div className="overflow-hidden">
                  <p className="text-[15px] md:text-[16px] text-[#666666] leading-relaxed pb-5">{r}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------- Pestaña: Quiénes somos ----------

function QuienesSomos() {
  return (
    <>
      {/* Foto y texto: en el celu uno abajo del otro, en PC lado a lado (la foto no ocupa todo el ancho) */}
      <section className="max-w-6xl mx-auto px-6 pt-12 md:pt-20">
        <div className="grid md:grid-cols-[1fr_1.15fr] gap-10 md:gap-14 items-center">
          {/* Foto de Belén con su mamá. Atrás lleva burbujas difuminadas para que no quede plano. */}
          <div id="foto" className="relative mx-2 md:mx-0 scroll-mt-24">
            <div className="absolute -top-10 -left-10 w-3/4 h-3/4 rounded-full bg-[#4DB6AC]/45 blur-[50px] pointer-events-none" />
            <div className="absolute -bottom-10 -right-8 w-1/2 h-1/2 rounded-full bg-[#FF9800]/35 blur-[50px] pointer-events-none" />
            {/* Se toca y se abre en grande, con link al perfil de Mercedes */}
            <FotoAmpliable
              src="/nosotros/belen-y-mama.webp"
              alt="Belén y su mamá, veterinaria, en el quirófano"
              width="1200"
              height="1000"
              etiqueta="Ver en grande la foto de Belén y su mamá"
              pie={<PieFotoMama />}
              className="relative w-full aspect-[6/5] object-cover rounded-[28px] shadow-[0_20px_50px_rgba(26,61,61,0.15)]"
            />
          </div>

          <div>
                        <p className="text-[15px] md:text-[13px] font-bold tracking-[0.15em] uppercase text-[#2D6A6A] mb-3">Cómo empezó</p>
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[28px] md:text-[40px] tracking-tight leading-[1.1]">
              Todo dependía <span className="text-[#2D6A6A]">de a quién conocías.</span>
            </h2>
            <p className="text-[16px] md:text-[17px] text-[#666666] leading-relaxed mt-5">
              Mi mamá es veterinaria. Trabajando juntas, la escuchaba seguido mandar mensajes a medio mundo: «¿alguien tiene el contacto de un especialista en…?». Para derivar un caso, para cubrir un puesto laboral, para difundir un congreso.
            </p>
            <blockquote className="mt-6 border-l-4 border-[#4DB6AC] pl-4 font-['Montserrat'] font-bold text-[#1A3D3D] text-[17px] md:text-[19px] leading-snug">
              Portal Veterinario nació de esas charlas: un espacio donde los colegas se encuentran, las clínicas suman equipo y los tutores saben a quién acudir.
            </blockquote>
            <div className="mt-7 flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-[#1A3D3D] flex items-center justify-center font-['Montserrat'] font-black text-white text-[22px]">B</div>
              <div>
                <p className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[15px]">Belén M. Arenas</p>
                <p className="text-[15px] md:text-[13px] text-[#666666]">Creadora de {NOMBRE}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* En qué estamos trabajando: tarjetas con color propio y una burbuja difuminada */}
      <section className="max-w-6xl mx-auto px-6 pt-12 md:pt-20">
        <p className="text-[15px] md:text-[13px] font-bold tracking-[0.15em] uppercase text-[#2D6A6A] mb-4">En qué estamos trabajando</p>
        <div className="grid sm:grid-cols-2 gap-4">
          {[
            // "boton": lleva a la lista de espera de proveedores (directo al formulario)
            { Icono: Store, titulo: 'Cartilla de proveedores', texto: 'Laboratorios, distribuidoras y servicios para veterinarias.', fondo: 'bg-[#E3F1EF]', circulo: 'bg-[#4DB6AC]', boton: { texto: 'Avisame cuando abra', a: '/cartilla-proveedores#lista-espera' } },
            { Icono: BookOpen, titulo: 'Cursos y capacitaciones', texto: 'Para que asociaciones y colegas difundan sus cursos y congresos, y quienes quieran se anoten ahí mismo.', fondo: 'bg-[#FFF1DC]', circulo: 'bg-[#FF9800]' }
          ].map(({ Icono, titulo, texto, fondo, circulo, boton }) => (
            <div key={titulo} className={`relative overflow-hidden rounded-[24px] p-6 ${fondo}`}>
              <div className={`absolute -right-8 -top-10 w-40 h-40 rounded-full opacity-30 blur-[40px] ${circulo}`} />
              <span className="inline-block text-[15px] md:text-[13px] font-bold uppercase tracking-wider bg-white/80 text-[#1A3D3D] px-2.5 py-1 rounded-full">Próximamente</span>
              <div className="flex items-start gap-3 mt-4">
                <div className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center shrink-0"><Icono className="w-5 h-5 text-[#2D6A6A]" /></div>
                <div>
                  <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[16px]">{titulo}</h3>
                  <p className="text-[15px] md:text-[14px] text-[#666666] leading-relaxed mt-1">{texto}</p>
                  {boton && (
                    <Link data-metrica="lista_proveedores" to={boton.a} className="relative inline-flex items-center gap-2 mt-4 bg-white text-[#1A3D3D] border-2 border-[#1A3D3D]/15 hover:border-[#2D6A6A] px-5 py-2.5 rounded-2xl text-[15px] md:text-[14px] font-bold transition-colors">
                      {boton.texto} <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

// ---------- Pestaña: Cómo funciona ----------

// Mini dibujos de cada paso (muestran en vez de contar)
const MiniPaso = {
  registro: () => (
    <div className="space-y-1.5">
      {['Profesional', 'Clínica', 'Estudiante'].map((t, i) => (
        <div key={t} className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[15px] md:text-[13px] font-semibold ${i === 0 ? 'bg-[#2D6A6A] text-white' : 'bg-white text-[#1A3D3D] border border-gray-200'}`}>
          <span className={`w-3 h-3 rounded-full border-2 ${i === 0 ? 'border-white bg-white/40' : 'border-gray-300'}`} /> {t}
        </div>
      ))}
    </div>
  ),
  datos: () => (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-[15px] md:text-[13px] text-[#1A3D3D]"><FileText className="w-3.5 h-3.5 text-[#2D6A6A]" /> Matrícula <Check className="w-3.5 h-3.5 ml-auto text-[#2D6A6A]" /></div>
      <div className="flex items-center gap-2 bg-white border border-dashed border-[#2D6A6A]/50 rounded-lg px-2.5 py-1.5 text-[15px] md:text-[13px] text-[#2D6A6A] font-semibold"><Upload className="w-3.5 h-3.5" /> Subir título</div>
    </div>
  ),
  revision: () => (
    <div className="space-y-1.5">
      {['Nombre coincide', 'Matrícula cargada', 'Título legible'].map((t) => (
        <div key={t} className="flex items-center gap-2 text-[15px] md:text-[13px] text-[#1A3D3D]"><span className="w-4 h-4 rounded-full bg-[#4DB6AC]/20 flex items-center justify-center"><Check className="w-3 h-3 text-[#2D6A6A]" /></span>{t}</div>
      ))}
    </div>
  ),
  publicado: () => (
    <div className="bg-white border border-gray-200 rounded-xl p-2.5 flex items-center gap-2">
      <div className="w-8 h-8 rounded-full bg-[#E8EFEF] flex items-center justify-center text-[13px] font-black text-[#2D6A6A]">MG</div>
      <div className="min-w-0">
        <p className="text-[15px] md:text-[13px] font-bold text-[#1A3D3D] flex items-center gap-1 truncate">Dra. María Gómez <span className="bg-[#2D6A6A] p-0.5 rounded-md shrink-0"><ShieldCheck className="w-3 h-3 text-white" /></span></p>
        <p className="text-[15px] md:text-[13px] text-[#666666]">En la Cartilla</p>
      </div>
    </div>
  )
};

const PASOS = [
  { dibujo: 'registro', titulo: 'Te registrás', texto: 'Elegís si sos profesional, clínica o estudiante.' },
  { dibujo: 'datos', titulo: 'Subís tus datos', texto: 'Adjuntás foto del título o carnet profesional, certificado de alumno o similar.' },
  { dibujo: 'revision', titulo: 'Lo revisamos a mano', texto: 'Una persona mira cada solicitud.', destacado: 'Verificamos en 24 a 48 hs' },
  { dibujo: 'publicado', titulo: 'Tu perfil se publica', texto: 'Aparece en la Cartilla con el sello de verificado.' }
];

// Los pasos se encienden uno por uno al bajar (antes se ven apagados, nunca invisibles).
// En el celu son una línea vertical con números (sin dibujitos), para que no quede larguísimo.
function Pasos() {
  const [ref, visto] = useAlVer();
  return (
    <ol ref={ref} className="relative grid md:grid-cols-4 gap-5 md:gap-4">
      {/* Línea vertical que une los pasos (solo celu) */}
      <span className="md:hidden absolute left-[17px] top-3 bottom-3 w-[2px] bg-[#2D6A6A]/15" />
      {PASOS.map(({ dibujo, titulo, texto, destacado }, i) => {
        const Dibujo = MiniPaso[dibujo];
        return (
          <li
            key={titulo}
            style={{ transitionDelay: `${i * 180}ms` }}
            className={`relative flex md:block gap-4 md:bg-white md:rounded-[24px] md:border md:shadow-sm md:p-5 transition-all duration-700 ${visto ? 'opacity-100 translate-y-0 md:border-[#2D6A6A]/25 md:shadow-[0_10px_30px_rgba(26,61,61,0.08)]' : 'opacity-50 translate-y-2 md:border-gray-100'}`}
          >
            {i < PASOS.length - 1 && (
              <span className="hidden md:flex absolute top-1/2 -right-[14px] -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-[#F4F7F7] border border-gray-200 items-center justify-center">
                <ArrowRight className="w-3.5 h-3.5 text-[#2D6A6A]" />
              </span>
            )}
            {/* Número en el círculo (celu) */}
            <span className="md:hidden relative z-10 w-9 h-9 shrink-0 rounded-full bg-white border-2 border-[#4DB6AC] text-[#2D6A6A] font-['Montserrat'] font-black text-[15px] md:text-[14px] flex items-center justify-center">{i + 1}</span>
            <div className="hidden md:flex bg-[#F4F7F7] rounded-2xl p-3 min-h-[132px] flex-col justify-center"><Dibujo /></div>
            <div>
              <p className="hidden md:block mt-4 text-[15px] md:text-[13px] font-bold text-[#4DB6AC]">PASO {i + 1}</p>
              <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[17px] md:text-[18px] md:mt-1 pt-1.5 md:pt-0">{titulo}</h3>
              <p className="text-[15px] md:text-[15px] text-[#666666] leading-relaxed mt-1 md:mt-2">{texto}</p>
              {destacado && (
                <span className="inline-flex items-center gap-1.5 mt-2 md:mt-3 bg-[#4DB6AC]/15 text-[#1A3D3D] text-[15px] md:text-[13px] font-bold px-3 py-1.5 rounded-full">
                  <Clock className="w-3.5 h-3.5 text-[#2D6A6A]" /> {destacado}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// Dibujo de la revisión: los dos documentos con el mismo nombre → el perfil queda con el sello real
function DibujoRevision() {
  const filas = [
    { Icono: FileText, doc: 'Matrícula', dato: 'MP 1234' },
    { Icono: GraduationCap, doc: 'Título', dato: 'Médica Veterinaria' }
  ];
  return (
    <div className="bg-[#F4F7F7] rounded-[24px] p-4 md:p-6">
      <div className="space-y-2">
        {filas.map(({ Icono, doc, dato }) => (
          <div key={doc} className="flex items-center gap-3 bg-white rounded-2xl border border-gray-100 px-3 py-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#2D6A6A]/10 flex items-center justify-center shrink-0"><Icono className="w-4 h-4 text-[#2D6A6A]" /></div>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] md:text-[13px] text-gray-400 leading-none">{doc}</p>
              <p className="text-[15px] md:text-[13px] text-[#666666] mt-1 truncate">{dato}</p>
            </div>
            <span className="text-[15px] md:text-[13px] font-bold text-[#1A3D3D] bg-[#4DB6AC]/20 rounded-lg px-2 py-1 shrink-0">María Gómez</span>
          </div>
        ))}
      </div>
      <p className="flex items-center justify-center gap-1.5 text-[15px] md:text-[13px] font-bold text-[#2D6A6A] my-3">
        <Check className="w-4 h-4" /> Los datos coinciden
      </p>
      {/* Resultado: así se ve en el perfil */}
      <div className="flex items-center gap-3 bg-white rounded-2xl border border-[#2D6A6A]/20 shadow-[0_10px_30px_rgba(26,61,61,0.08)] px-3 py-3">
        <div className="relative shrink-0">
          <div className="w-12 h-12 rounded-2xl bg-[#E8EFEF] flex items-center justify-center font-['Montserrat'] font-black text-[#2D6A6A] text-[15px] md:text-[14px]">MG</div>
          <div className="absolute -bottom-1.5 -right-1.5 bg-[#2D6A6A] p-1 rounded-lg border-2 border-white"><ShieldCheck className="w-3.5 h-3.5 text-white" /></div>
        </div>
        <div className="min-w-0">
          <p className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[15px] md:text-[14px] truncate">Dra. María Gómez</p>
          <p className="text-[15px] md:text-[13px] text-[#666666]">Perfil verificado</p>
        </div>
      </div>
    </div>
  );
}

function ComoFunciona() {
  const [tipo, setTipo] = useState('profesional');
  const elegido = TIPOS[tipo];
  return (
    <>
      <section className="max-w-6xl mx-auto px-6 pt-12 md:pt-20">
        <TituloSeccion etiqueta="Cómo verificamos" titulo="De la inscripción a la Cartilla" bajada="Cada cuenta pasa por una revisión antes de hacerse pública." centrado />
        <Pasos />
      </section>

      {/* Así revisamos: honesto y mostrado */}
      <section className="max-w-6xl mx-auto px-6 pt-10 md:pt-16">
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-5 md:p-10 grid lg:grid-cols-[1fr_1.1fr] gap-6 md:gap-10 items-center">
          <div>
            <p className="text-[15px] md:text-[13px] font-bold tracking-[0.15em] uppercase text-[#2D6A6A] mb-2">Así revisamos</p>
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[26px] md:text-[32px] tracking-tight leading-tight">Persona por persona</h2>
            <p className="text-[15px] md:text-[16px] text-[#666666] leading-relaxed mt-3 md:mt-4">
              No tenemos una base de datos oficial conectada para validar matrículas. Por eso lo hacemos manualmente: comparamos que los datos coincidan con la facultad correspondiente.
            </p>
            <p className="text-[15px] md:text-[14px] text-[#666666] leading-relaxed mt-4 flex items-start gap-2">
              <Lock className="w-4 h-4 text-[#2D6A6A] shrink-0 mt-0.5" /> Tus documentos son privados. Nunca se muestran en tu perfil.
            </p>
          </div>
          <DibujoRevision />
        </div>
      </section>

      {/* Qué pedimos, según el tipo de cuenta (solo en PC) */}
      <section className="hidden md:block max-w-6xl mx-auto px-6 pt-4 md:pt-8">
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-5 md:p-10 grid md:grid-cols-[260px_1fr] gap-5 md:gap-8">
          <div className="min-w-0">
            <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[22px]">¿Qué pedimos?</h3>
            <p className="text-[15px] md:text-[14px] text-[#666666] mt-2">Depende del tipo de cuenta.</p>
            <div className="flex md:flex-col gap-2 mt-4 md:mt-6 overflow-x-auto -mx-5 px-5 md:mx-0 md:px-0 [scrollbar-width:none]">
              {Object.entries(TIPOS).map(([id, t]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTipo(id)}
                  className={`shrink-0 flex items-center gap-2.5 px-4 py-3 rounded-2xl text-[15px] md:text-[14px] font-semibold text-left transition-colors ${tipo === id ? 'bg-[#1A3D3D] text-white' : 'bg-[#F4F7F7] text-[#1A3D3D] hover:bg-[#E8EFEF]'}`}
                >
                  <t.Icono className="w-5 h-5" /> {t.label}
                </button>
              ))}
            </div>
          </div>
          <div key={tipo} className="min-w-0 bg-[#F4F7F7] rounded-[24px] p-5 md:p-9 animate-[aparecer_300ms_ease-out]">
            <ul className="space-y-3 md:space-y-4">
              {elegido.pedimos.map((p, i) => (
                <li key={p} className="flex items-center gap-4">
                  <span className="w-9 h-9 rounded-xl bg-white text-[#2D6A6A] font-['Montserrat'] font-black flex items-center justify-center shrink-0">{i + 1}</span>
                  <span className="text-[15px] md:text-[17px] text-[#1A3D3D] font-medium">{p}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 md:mt-7 pt-4 md:pt-5 border-t border-gray-200 text-[15px] md:text-[15px] text-[#666666]">{elegido.nota}</p>
          </div>
        </div>
      </section>

      {/* Qué significa el sello */}
      <section className="max-w-6xl mx-auto px-6 pt-4 md:pt-8">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
          <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-4 md:p-6">
            <div className="mb-3 hidden md:block"><Sello /></div>
            <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[17px] flex items-center gap-2"><Check className="w-5 h-5 text-[#2D6A6A]" /> Significa</h3>
            <p className="text-[15px] text-[#666666] leading-relaxed mt-2">Que la persona detrás del perfil tiene matrícula y que ese título es suyo.</p>
          </div>
          <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-4 md:p-6">
            <div className="mb-3 hidden md:block"><Sello className="opacity-60" /></div>
            <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[17px] flex items-center gap-2"><X className="w-5 h-5 text-[#FF9800]" /> No significa</h3>
            <p className="text-[15px] text-[#666666] leading-relaxed mt-2">Que evaluemos cómo atiende ni que garanticemos un resultado.</p>
          </div>
          <div className="col-span-2 md:col-span-1 bg-white rounded-[24px] border border-gray-100 shadow-sm p-4 md:p-6">
            <div className="mb-3">
              <SelloFundador />
            </div>
            <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[17px]">El sello «Fundador»</h3>
            <p className="text-[15px] text-[#666666] leading-relaxed mt-2">Lo tienen los primeros profesionales y clínicas que se sumaron a {NOMBRE}. No es un grado ni una especialidad.</p>
          </div>
        </div>
      </section>

      {/* Para tutores: encontrá al profesional indicado */}
      <section className="max-w-6xl mx-auto px-6 pt-12 md:pt-20">
        <TituloSeccion
          etiqueta="Para tutores de mascotas"
          titulo="Encontrá al profesional indicado"
          bajada="En la Cartilla están los veterinarios/as y las clínicas de todo el país. Solo aparecen perfiles verificados."
        />
        <div className="grid md:grid-cols-3 md:gap-5 bg-white md:bg-transparent rounded-[24px] border border-gray-100 md:border-0 shadow-sm md:shadow-none divide-y divide-gray-100 md:divide-y-0">
          {[
            { Icono: Search, titulo: 'Buscá', texto: 'Por especialidad, zona y tipo de animal: perros, gatos, exóticos o de campo.' },
            { Icono: ShieldCheck, titulo: 'Elegí con confianza', texto: 'Cada perfil muestra su matrícula, su trayectoria y dónde atiende.' },
            { Icono: MessageCircle, titulo: 'Contactá directo', texto: 'Por WhatsApp o mail, sin intermediarios y sin costo.' }
          ].map(({ Icono, titulo, texto }) => (
            <div key={titulo} className="flex md:block items-start gap-4 md:bg-white md:rounded-[24px] md:border md:border-gray-100 p-4 md:p-7 md:shadow-sm">
              <div className="w-11 h-11 md:w-12 md:h-12 shrink-0 rounded-2xl bg-[#2D6A6A]/10 flex items-center justify-center md:mb-5"><Icono className="w-5 h-5 md:w-6 md:h-6 text-[#2D6A6A]" /></div>
              <div>
                <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[16px] md:text-[19px] mb-1 md:mb-2">{titulo}</h3>
                <p className="text-[15px] md:text-[15px] text-[#666666] leading-relaxed">{texto}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-end md:justify-start mt-6 md:mt-8">
          <Link data-metrica="buscar" to="/Cartilla" className="inline-flex items-center gap-2 bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white px-6 py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold shadow-md transition-colors">
            <MapPin className="w-4 h-4" /> Buscar en la Cartilla
          </Link>
        </div>
      </section>

      {/* ¿Viste algo raro en un perfil? */}
      <section className="max-w-6xl mx-auto px-6 pt-12">
        <div className="bg-[#FFF6E6] border border-[#FF9800]/20 rounded-[24px] p-6 md:p-7 flex flex-col md:flex-row md:items-center gap-4 justify-between">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0"><Flag className="w-5 h-5 text-[#FF9800]" /></div>
            <div>
              <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[17px]">¿Viste algo raro en un perfil?</h3>
              <p className="text-[15px] text-[#666666] mt-1">Escribinos y lo revisamos. Si un perfil no cumple, lo sacamos.</p>
            </div>
          </div>
          <a data-metrica="escribir" href="mailto:portalveterinario.ar@gmail.com?subject=Reporte%20de%20perfil" className="inline-flex items-center justify-center gap-2 bg-white border border-gray-200 hover:border-[#FF9800]/50 text-[#1A3D3D] px-5 py-3 rounded-2xl text-[15px] md:text-[14px] font-semibold transition-colors shrink-0">
            Reportar un perfil
          </a>
        </div>
      </section>
    </>
  );
}

// ---------- Pestaña: Bolsa de trabajo ----------

function Bolsa() {
  return (
    <>
      <section className="max-w-6xl mx-auto px-6 pt-12 md:pt-20">
        <div className="grid md:grid-cols-2 gap-10 items-center">
          <div>
            <TituloSeccion
              etiqueta="Bolsa de trabajo"
              etiquetaSoloPc
              titulo="Del otro lado, siempre un colega real"
              bajada={<>Solo las cuentas verificadas pueden publicar ofertas y ver los datos de contacto.<span className="hidden md:inline"> Las clínicas buscan equipo y los profesionales y estudiantes se muestran disponibles.</span> Publicar es gratis.</>}
            />
            <div className="flex justify-end md:justify-start">
              <Link data-metrica="bolsa" to="/bolsa-de-trabajo" className="inline-flex items-center gap-2 bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white px-6 py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold shadow-md transition-colors">
                <Briefcase className="w-4 h-4" /> Ver la Bolsa de trabajo
              </Link>
            </div>
          </div>
          {/* Celu: una sola caja con los 3 roles separados por líneas, y "contacto seguro" aparte (no es un rol) */}
          <div className="md:hidden">
            <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm divide-y divide-gray-100">
              {[
                { Icono: Hospital, titulo: 'Clínicas', texto: 'Publican sus búsquedas y reciben postulaciones.' },
                { Icono: Stethoscope, titulo: 'Profesionales', texto: 'Se postulan o se marcan disponibles.' },
                { Icono: GraduationCap, titulo: 'Estudiantes', texto: 'Se postulan a búsquedas de asistente.' }
              ].map(({ Icono, titulo, texto }) => (
                <div key={titulo} className="flex items-start gap-3 p-4">
                  <div className="w-10 h-10 rounded-xl bg-[#2D6A6A]/10 flex items-center justify-center shrink-0"><Icono className="w-5 h-5 text-[#2D6A6A]" /></div>
                  <div>
                    <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[15px]">{titulo}</h3>
                    <p className="text-[15px] md:text-[14px] text-[#666666] leading-relaxed mt-0.5">{texto}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="relative overflow-hidden mt-3 rounded-[24px] bg-[#E3F1EF] p-4 flex items-center gap-3">
              <div className="absolute -right-8 -top-10 w-36 h-36 rounded-full bg-[#4DB6AC] opacity-30 blur-[40px]" />
              <div className="relative bg-[#2D6A6A] p-2 rounded-xl shrink-0"><ShieldCheck className="w-5 h-5 text-white" /></div>
              <p className="relative text-[15px] md:text-[14px] text-[#1A3D3D] leading-snug"><span className="font-bold">Contacto seguro:</span> los datos solo los ven cuentas verificadas.</p>
            </div>
          </div>
          <div className="hidden md:grid grid-cols-2 gap-4">
            {[
              { Icono: Hospital, titulo: 'Clínicas', texto: 'Publican sus búsquedas y reciben postulaciones.' },
              { Icono: Stethoscope, titulo: 'Profesionales', texto: 'Se postulan o se marcan disponibles.' },
              { Icono: GraduationCap, titulo: 'Estudiantes', texto: 'Se postulan a búsquedas de asistente.' },
              { Icono: ShieldCheck, titulo: 'Contacto seguro', texto: 'Solo lo ven cuentas verificadas.' }
            ].map(({ Icono, titulo, texto }) => (
              <div key={titulo} className="bg-white rounded-[24px] border border-gray-100 p-5 shadow-sm">
                <Icono className="w-6 h-6 text-[#2D6A6A] mb-3" />
                <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[16px]">{titulo}</h3>
                <p className="text-[15px] md:text-[14px] text-[#666666] leading-relaxed mt-1">{texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-6 pt-10 md:pt-16">
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-[0_10px_50px_rgba(0,0,0,0.06)] p-8 md:p-12 text-center">
          <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[24px] md:text-[32px] tracking-tight">¿Sos veterinario/a, tenés una clínica o estudiás veterinaria?</h2>
          <p className="text-[#666666] text-[16px] mt-3 max-w-xl mx-auto">Sumate a {NOMBRE}: armá tu perfil, aparecé en la Cartilla y usá la Bolsa de trabajo.</p>
          <div className="flex flex-wrap gap-3 justify-center mt-7">
            <Link data-metrica="registrarse" to="/Login?registro=elegir" className="inline-flex items-center gap-2 bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white px-7 py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold shadow-md transition-colors">
              Crear mi cuenta <ArrowRight className="w-4 h-4" />
            </Link>
            <Link data-metrica="buscar" to="/Cartilla" className="inline-flex items-center gap-2 bg-[#F4F7F7] hover:bg-[#E8EFEF] text-[#1A3D3D] px-7 py-3.5 rounded-2xl text-[15px] md:text-[14px] font-semibold transition-colors">
              Buscar un profesional
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

// ---------- Página ----------

// Herramientas que tiene una cuenta del mundo veterinario (estado: 'ya' o 'pronto')
const HERRAMIENTAS = [
  { Icono: ShieldCheck, titulo: 'Tu perfil verificado en la Cartilla', texto: 'Los tutores te encuentran por especialidad, zona y tipo de animal, y te escriben directo a tu WhatsApp o mail.', estado: 'ya' },
  { Icono: Briefcase, titulo: 'Bolsa de trabajo', texto: 'Las clínicas publican sus búsquedas y los profesionales y estudiantes se postulan o se marcan disponibles.', estado: 'ya' },
  { Icono: Stethoscope, titulo: 'Cartilla de colegas', texto: 'Encontrás especialistas de confianza para derivar casos o pedir una segunda opinión.', estado: 'ya' },
  { Icono: BookOpen, titulo: 'Capacitaciones', texto: 'Cursos y especializaciones del sector, para hacer y para publicar.', estado: 'pronto' },
  { Icono: Store, titulo: 'Cartilla de proveedores', texto: 'Distribuidores, laboratorios y rubros afines, todos en un mismo lugar.', estado: 'anotarse', a: '/cartilla-proveedores#lista-espera' }
];

// Pestaña para el mundo veterinario: botones para sumarse arriba y las herramientas explicadas abajo
function ParaProfesionales() {
  return (
    <>
      <section className="max-w-6xl mx-auto px-6 pt-3 md:pt-20">
        <div className="relative overflow-hidden bg-white rounded-[32px] border border-gray-100 shadow-sm p-6 md:p-12">
          <div className="absolute -top-20 -right-16 w-64 h-64 rounded-full bg-[#FF9800]/20 blur-[70px] pointer-events-none" />
          <div className="absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-[#4DB6AC]/25 blur-[70px] pointer-events-none" />
          <div className="relative max-w-2xl">
            <p className="text-[15px] md:text-[13px] font-bold tracking-[0.15em] uppercase text-[#2D6A6A] mb-2">Para profesionales, clínicas y estudiantes</p>
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[30px] md:text-[46px] tracking-tighter leading-[1.05]">Sumate a la <span className="text-[#2D6A6A]">red.</span></h2>
            <p className="text-[16px] md:text-[18px] text-[#4A5757] leading-relaxed mt-4">Armá tu perfil verificado, aparecé en las búsquedas y conectate con colegas, clínicas y proveedores de todo el país. Hoy sumarte es gratis.</p>
            <div className="flex flex-col sm:flex-row gap-3 mt-6">
              <Link data-metrica="registrarse" to="/Login?registro=elegir" className="inline-flex items-center justify-center gap-2 bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white px-7 py-3.5 rounded-2xl text-[15px] font-bold shadow-md transition-colors">
                Crear mi perfil <ArrowRight className="w-4 h-4" />
              </Link>
              <Link data-metrica="ingresar" to="/Login" className="inline-flex items-center justify-center gap-2 bg-white text-[#1A3D3D] border-2 border-[#1A3D3D]/15 hover:border-[#2D6A6A] px-7 py-3.5 rounded-2xl text-[15px] font-bold transition-colors">
                Iniciar sesión
              </Link>
            </div>
            <div className="mt-6 max-w-md empty:hidden">
              <BarraCupos integrada claro etiqueta="Profesionales" color="#E08600" pie={null} />
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-6 pt-10 md:pt-16">
        <TituloSeccion etiqueta="Herramientas" titulo="Todo lo que podés hacer en el Portal" centrado />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
          {HERRAMIENTAS.map(({ Icono, titulo, texto, estado, a }) => (
            <div key={titulo} className={`relative bg-white rounded-[24px] border shadow-sm p-5 md:p-6 ${a ? 'border-[#2D6A6A]/30 hover:border-[#2D6A6A] transition-colors' : 'border-gray-100'}`}>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="w-11 h-11 rounded-2xl bg-[#2D6A6A]/10 flex items-center justify-center"><Icono className="w-5 h-5 text-[#2D6A6A]" /></div>
                {estado === 'pronto' && <span className="text-[15px] md:text-[12px] font-bold uppercase tracking-wide text-[#B86E00] bg-[#FFF1DC] px-2.5 py-1 rounded-full">Próximamente</span>}
              </div>
              <h3 className="font-['Montserrat'] font-bold text-[#1A3D3D] text-[17px] leading-tight">{titulo}</h3>
              <p className="text-[15px] text-[#4A5757] leading-relaxed mt-1.5">{texto}</p>
              {estado === 'anotarse' && (
                // El "after" estira el link por toda la tarjeta
                <Link data-metrica="lista_proveedores" to={a} className="after:absolute after:inset-0 after:content-[''] inline-flex items-center gap-2 mt-4 bg-[#2D6A6A] hover:bg-[#1A3D3D] text-white px-5 py-2.5 rounded-xl text-[15px] md:text-[14px] font-bold shadow-md transition-colors">
                  Anotarme <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          ))}
        </div>
        <p className="text-center text-[15px] text-[#4A5757] mt-6">¿Querés saber cómo verificamos tu cuenta? <Link data-metrica="como_funciona" to="/nosotras?seccion=como-funciona" className="font-bold text-[#2D6A6A] hover:text-[#1A3D3D]">Mirá cómo funciona</Link></p>
      </section>
    </>
  );
}

export default function Nosotros() {
  const location = useLocation();
  const navigate = useNavigate();
  const menuRef = useRef(null);

  const pedida = new URLSearchParams(location.search).get('seccion')
    || (location.pathname.toLowerCase() === '/como-funciona' ? 'como-funciona' : 'quienes-somos');
  const activa = PESTANAS.some((p) => p.id === pedida) ? pedida : 'quienes-somos';

  useEffect(() => {
    if (!location.hash) { window.scrollTo(0, 0); return; }
    // Si viene con #foto (desde la inicio), baja hasta la foto para que sea lo primero que se ve
    const id = location.hash.slice(1);
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 150);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const elegir = (id) => {
    navigate({ pathname: '/nosotras', search: id === 'quienes-somos' ? '' : `?seccion=${id}` }, { replace: true });
    // Si ya había bajado, queda justo debajo de las pestañas (no salta arriba de todo)
    const menu = menuRef.current;
    if (menu && window.scrollY > menu.offsetTop - 72) window.scrollTo({ top: menu.offsetTop - 72, behavior: 'smooth' });
  };

  return (
    <div className="bg-[#F4F7F7] font-['Inter'] antialiased text-[#333333] pb-4">
      <style>{'@keyframes aparecer { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }'}</style>

      {/* ENCABEZADO */}
      {/* Fondo claro con burbujas difuminadas (mismo estilo que la Cartilla y la Bolsa) */}
      <header className="bg-[#F4F7F7] relative overflow-hidden">
        <div className="absolute top-[-20%] left-[-15%] w-[320px] md:w-[600px] h-[320px] md:h-[600px] bg-[#FF9800]/20 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute top-[0%] right-[-15%] w-[360px] md:w-[700px] h-[360px] md:h-[700px] bg-[#4DB6AC]/30 rounded-full blur-[120px] pointer-events-none" />
        <div className="max-w-6xl mx-auto px-6 pt-10 pb-8 md:pt-20 md:pb-14 relative">
          <h1 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[30px] md:text-[52px] tracking-tighter leading-[1.05] max-w-3xl">
            Tu presencia digital en el <span className="text-[#2D6A6A]">mundo veterinario.</span>
          </h1>
          <p className="text-[#666666] text-[16px] md:text-[18px] leading-relaxed mt-4 md:mt-5 max-w-2xl">
            <span className="md:hidden">Te contamos cómo trabajamos en el {NOMBRE}.</span>
            <span className="hidden md:inline">Quiénes somos, cómo verificamos a cada cuenta y qué podés hacer en el {NOMBRE}, seas tutor/a, profesional, clínica o estudiante.</span>
          </p>
          <div className="flex flex-wrap gap-2 md:gap-3 mt-5 md:mt-8">
            {[
              { Icono: UserCheck, texto: 'Cada solicitud la revisa una persona' },
              { Icono: Clock, texto: 'Verificación en 24 a 48 horas' },
              { Icono: Lock, texto: 'Tus documentos son privados' }
            ].map(({ Icono, texto }, i) => (
              <span key={texto} className={`${i > 0 ? 'hidden md:inline-flex' : 'inline-flex'} items-center gap-2 text-[#4A5757] text-[15px] md:text-[13px] font-medium md:mr-3`}>
                <Icono className="w-4 h-4 text-[#2D6A6A]" /> {texto}
              </span>
            ))}
          </div>

        </div>
      </header>

      {/* PESTAÑAS (fijas debajo de la barra de arriba al bajar) */}
      <nav ref={menuRef} className="sticky top-[72px] z-40 bg-[#F4F7F7]/90 backdrop-blur-md md:border-y border-gray-200/70" aria-label="Secciones">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-3 grid grid-cols-2 md:flex gap-1.5 md:gap-2" role="tablist">
          {PESTANAS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={activa === p.id}
              onClick={() => elegir(p.id)}
              className={`px-2 md:px-4 py-2.5 rounded-2xl border-2 text-[15px] md:text-[13px] font-bold whitespace-nowrap shadow-sm transition-colors ${activa === p.id ? 'bg-[#1A3D3D] border-[#1A3D3D] text-white' : 'bg-white text-[#1A3D3D] border-[#2D6A6A]/35 hover:border-[#2D6A6A]'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </nav>

      {/* Contenido de la pestaña (aparece con un fundido suave) */}
      <div key={activa} className="animate-[aparecer_350ms_ease-out]">
        {activa === 'quienes-somos' && <QuienesSomos />}
        {activa === 'como-funciona' && <ComoFunciona />}
        {activa === 'bolsa' && <Bolsa />}
        {activa === 'profesionales' && <ParaProfesionales />}
        <PreguntasFrecuentes grupoInicial={GRUPO_POR_PESTANA[activa]} soloBolsa={activa === 'bolsa'} />
        <div className="max-w-3xl mx-auto px-4 md:px-6 -mt-4 mb-10"><RenglonSugerencias /></div>
      </div>

      {/* Pestañas de nuevo al final, para seguir leyendo sin volver arriba */}
      <div className="max-w-3xl mx-auto px-4 md:px-6 pb-12 grid grid-cols-2 md:flex md:justify-center gap-1.5 md:gap-2">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => elegir(p.id)}
            className={`px-2 md:px-4 py-2.5 rounded-2xl border-2 text-[15px] md:text-[13px] font-bold whitespace-nowrap shadow-sm transition-colors ${activa === p.id ? 'bg-[#1A3D3D] border-[#1A3D3D] text-white' : 'bg-white text-[#1A3D3D] border-[#2D6A6A]/35 hover:border-[#2D6A6A]'}`}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
