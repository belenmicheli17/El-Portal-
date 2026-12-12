// Textos de los mails que antes vivían como plantillas en Brevo. Ahora están acá, con el diseño único
// de _mailHtml.js. Cada función devuelve { asunto, html, texto } listo para mandar por Brevo.
// No mandan nada: solo arman el mail (así se pueden probar sin Brevo ni Firebase).
import { armarMail, escaparHtml, cajaDestacada, SITIO } from './_mailHtml.js';

// Primer nombre, escapado (o vacío si no hay o es el "colega" de relleno)
const primerNombre = (nombre) => {
  const n = String(nombre || '').trim().split(/\s+/)[0];
  return n && n.toLowerCase() !== 'colega' ? escaparHtml(n) : '';
};
const hola = (nombre) => (primerNombre(nombre) ? `Hola ${primerNombre(nombre)},` : 'Hola,');

const conAsunto = (asunto, datos) => ({ asunto, ...armarMail(datos) });

// Bienvenida: sale al crear la cuenta (antes plantilla #1). rol: profesional | clinica | proveedor
export function mailBienvenida({ nombre, rol }) {
  const esClinica = rol === 'clinica';
  const esProfesional = rol === 'profesional' || !rol;
  const enlace = esClinica ? `${SITIO}/onboarding-clinica` : esProfesional ? `${SITIO}/onboarding` : `${SITIO}/ecosistema`;
  return conAsunto('Te damos la bienvenida a Portal Veterinario', {
    icono: '👋',
    titulo: '¡Te damos la bienvenida!',
    preaviso: 'Ya creaste tu cuenta. Te contamos el próximo paso.',
    parrafos: [
      hola(nombre),
      'Ya creaste tu cuenta en Portal Veterinario, la red profesional de la medicina veterinaria.',
      esClinica
        ? 'El próximo paso es completar los datos de la clínica. Cuando los revisemos, te avisamos por mail y la clínica empieza a aparecer en la Cartilla.'
        : esProfesional
          ? 'El próximo paso es completar tus datos y tu matrícula. Cuando los revisemos, te avisamos por mail y tu perfil empieza a aparecer en la Cartilla.'
          : 'El próximo paso es completar tus datos. Cuando los revisemos, te avisamos por mail.'
    ],
    boton: 'Completar mis datos',
    enlace
  });
}

// Aprobación de profesionales y clínicas (antes plantilla #3). Textos del diseño aprobado.
export function mailAprobacion({ nombre, rol }) {
  const esClinica = rol === 'clinica';
  return conAsunto(esClinica ? '¡La cuenta de tu clínica está verificada!' : '¡Tu cuenta está verificada!', {
    icono: '✅',
    titulo: esClinica ? '¡La cuenta de tu clínica está verificada!' : '¡Tu cuenta está verificada!',
    preaviso: 'Ya sos parte de Portal Veterinario.',
    parrafos: [
      hola(nombre),
      esClinica
        ? 'Revisamos los datos y la clínica ya es parte de Portal Veterinario. Ya aparece en la Cartilla, así tutores y colegas los pueden encontrar.'
        : 'Revisamos tus datos y ya sos parte de Portal Veterinario. Tu perfil ya aparece en la Cartilla, así colegas y tutores te pueden encontrar.',
      'Te recomendamos completar tu perfil: cuanto más completo, más te encuentran.'
    ],
    boton: 'Ir a mi perfil',
    enlace: `${SITIO}/ecosistema`
  });
}

// Rechazo de profesionales y clínicas (antes plantilla #4). motivo: lo que escribió la admin.
export function mailRechazo({ nombre, motivo }) {
  const motivoLimpio = escaparHtml(String(motivo || '').trim()).replace(/\n/g, '<br>');
  return conAsunto('Tu cuenta necesita un ajuste', {
    icono: '📝',
    titulo: 'Tu cuenta necesita un ajuste',
    preaviso: 'Revisamos tus datos y hay algo para corregir.',
    parrafos: [
      hola(nombre),
      `Revisamos tus datos y por ahora no pudimos verificar la cuenta${motivoLimpio ? ' por este motivo:' + cajaDestacada(motivoLimpio) : '.'}`,
      'Podés corregirlo y volver a mandarlo desde tu cuenta. Apenas lo revisemos, te avisamos.'
    ],
    boton: 'Corregir mis datos',
    enlace: `${SITIO}/ecosistema`
  });
}

// «Te falta poco» para quien dejó el alta a la mitad (antes plantilla #6). link: con ?volvio=mail-te-falta-poco
export function mailTeFaltaPoco({ rol, link }) {
  const esClinica = rol === 'clinica';
  return conAsunto('Te falta poco para terminar tu registro', {
    icono: '⏳',
    titulo: 'Te falta poco',
    preaviso: 'Tu registro en Portal Veterinario quedó a mitad de camino.',
    parrafos: [
      'Hola,',
      esClinica
        ? 'Empezaste a registrar tu clínica en Portal Veterinario y quedó a mitad de camino.'
        : 'Empezaste tu registro en Portal Veterinario y quedó a mitad de camino.',
      esClinica
        ? 'Son unos minutos: completás los datos de la clínica, los revisamos y empieza a aparecer en la Cartilla para que tutores y colegas la encuentren.'
        : 'Son unos minutos: completás tus datos y tu matrícula, los revisamos y tu perfil empieza a aparecer en la Cartilla para que colegas y tutores te encuentren.'
    ],
    boton: 'Terminar mi registro',
    enlace: link
  });
}

// Recuperar contraseña (antes plantilla #5). link: el de /restablecer-clave con el código de Firebase
export function mailRecuperarClave({ link }) {
  return conAsunto('Cambiá tu contraseña de Portal Veterinario', {
    icono: '🔑',
    titulo: 'Cambiá tu contraseña',
    preaviso: 'Tocá el botón para elegir una contraseña nueva.',
    parrafos: [
      'Hola,',
      'Pediste cambiar la contraseña de tu cuenta en Portal Veterinario. Tocá el botón para elegir una nueva.'
    ],
    boton: 'Elegir contraseña nueva',
    enlace: link,
    posdata: 'El link sirve por 1 hora. Si no lo pediste, ignorá este mail: tu contraseña sigue igual.'
  });
}

// «Completá tu perfil» para quien quedó por debajo del 50% (antes plantilla #7).
// Usa los mismos datos que se le pasaban a Brevo: saludo, porcentaje, faltantes, linkEditor, linkPagina, consejo.
export function mailPerfilIncompleto({ saludo, porcentaje, faltantes, linkEditor, linkPagina, consejo }) {
  const pagina = escaparHtml(String(linkPagina || '').replace(/^https?:\/\/(www\.)?/, ''));
  return conAsunto(`Tu perfil está al ${porcentaje}%: te falta poco`, {
    icono: '📈',
    titulo: `Tu perfil está al ${porcentaje}%`,
    preaviso: 'Con unos datos más, te encuentran mucho más fácil.',
    parrafos: [
      `${escaparHtml(saludo || 'Hola')},`,
      'Un perfil completo aparece mejor en la Cartilla y da más confianza a quien te busca.',
      ...(faltantes ? [`Te falta sumar:${cajaDestacada(escaparHtml(faltantes))}`] : [])
    ],
    boton: 'Completar mi perfil',
    enlace: linkEditor,
    posdata: linkPagina
      ? `Este es el link de tu página: <a href="${linkPagina}" style="color:#2D6A6A;font-weight:bold;word-break:break-all;">${pagina}</a><br>${escaparHtml(consejo || '')}`
      : ''
  });
}

// Aviso de búsqueda nueva en la Bolsa (antes plantilla #8). Mismos datos que antes.
export function mailAvisoOferta({ nombre, puesto, clinica, zona, jornada, linkOferta, linkBaja }) {
  const datos = [
    `<strong>Puesto:</strong> ${escaparHtml(puesto)}`,
    zona ? `<strong>Zona:</strong> ${escaparHtml(zona)}` : '',
    jornada ? `<strong>Jornada:</strong> ${escaparHtml(jornada)}` : ''
  ].filter(Boolean).join('<br>');
  return conAsunto(`Nueva búsqueda en la Bolsa: ${puesto}`, {
    icono: '💼',
    titulo: 'Hay una búsqueda para vos',
    preaviso: `${clinica} publicó una búsqueda que coincide con lo que hacés.`,
    parrafos: [
      hola(nombre),
      `${escaparHtml(clinica)} publicó una búsqueda en la Bolsa de Trabajo que coincide con tus servicios y tu zona:${cajaDestacada(datos)}`
    ],
    boton: 'Ver la búsqueda',
    enlace: linkOferta,
    posdata: `Te llega porque tenés activados los avisos de la Bolsa. Si no querés recibir más, <a href="${linkBaja}" style="color:#4A5757;text-decoration:underline;">date de baja acá</a>.`
  });
}

// Aprobación de estudiantes (ya estaba escrito en el código; devuelve { html, texto })
export function mailAprobacionEstudiante(nombre) {
  const primerNombre = String(nombre || '').trim().split(/\s+/)[0];
  return armarMail({
    icono: '🎓',
    titulo: '¡Tu cuenta de estudiante está verificada!',
    parrafos: [
      `Hola${primerNombre ? ' ' + escaparHtml(primerNombre) : ''}! Ya sos parte de Portal Veterinario.`,
      'Desde ahora podés <strong>postularte en la Bolsa de Trabajo</strong> y <strong>mostrarte disponible</strong> para que las clínicas te encuentren.',
      'Un perfil completo, con foto, experiencia y dónde trabajaste, ayuda mucho a que te elijan.'
    ],
    boton: 'Ir a la Bolsa de Trabajo',
    enlace: 'https://www.portalveterinario.ar/bolsa-de-trabajo'
  });
}

// «Te falta poco» de estudiantes, a la semana (ya estaba escrito en el código; devuelve { html, texto })
export function mailTeFaltaPocoEstudiante(nombre) {
  const primerNombre = String(nombre || '').trim().split(/\s+/)[0];
  return armarMail({
    icono: '⏳',
    titulo: 'Te falta poco para terminar tu perfil',
    parrafos: [
      `Hola${primerNombre ? ' ' + escaparHtml(primerNombre) : ''}! Empezaste tu perfil de estudiante en Portal Veterinario y quedó a mitad de camino.`,
      'Son unos minutos: completás tus datos, subís un comprobante de que estás cursando y listo. Con tu cuenta verificada vas a poder postularte a búsquedas de asistente en clínicas y mostrarte disponible en la Bolsa de Trabajo.'
    ],
    boton: 'Terminar mi perfil',
    // volvio=... marca en el panel que volvió por este mail
    enlace: 'https://www.portalveterinario.ar/onboarding-alumnx?volvio=mail-te-falta-poco',
    posdata: 'Sirve cualquiera de estos: certificado de alumno regular, inscripción a materias o condición de cursos vigentes (foto, captura o PDF).'
  });
}
