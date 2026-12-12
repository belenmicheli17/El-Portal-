// ============================================================
// PASOS DE LOS CUESTIONARIOS DE ALTA (onboarding)
// Un solo lugar con el orden y los nombres de los pasos de cada tipo de cuenta.
// Lo usan los tres cuestionarios (Onboarding, OnboardingClinica, OnboardingAlumnx)
// y el panel admin («Registros a medias») para decir en qué paso quedó cada persona.
// Si cambiás el orden o los nombres de los pasos, cambialos acá y listo.
// ============================================================

// ---------- Profesionales ----------
export const PROFESIONAL = {
  TOTAL_PASOS: 9,
  // Orden en que se muestran las etapas. Cada número es una etapa (el índice de TITULOS);
  // la posición en la lista es el paso que ve la persona.
  // «Sobre vos» va casi al final (después de la matrícula, antes de los opcionales): ahí abandonaban muchos.
  ORDEN: [0, 2, 3, 4, 5, 1, 6, 7, 8],
  // Versión del orden: las cuentas que empezaron con un orden viejo retoman en el paso correcto
  VERSION_ORDEN: 3,
  // Órdenes anteriores (por versión), para saber qué etapas ya completó quien empezó con ellos.
  // La versión 1 (o sin versión) era el orden de las etapas tal cual: 0, 1, 2...
  ORDENES_VIEJOS: {
    2: [0, 2, 3, 4, 5, 6, 1, 7, 8]
  },
  TITULOS: [
    'Tus datos', 'Tu matrícula', 'Tu especialidad', 'Tu trayectoria', 'Dónde atendés',
    'Cómo te contactan', 'Sobre vos', 'Tu galería de fotos', 'Tus casos clínicos'
  ]
};

// ---------- Clínicas ----------
export const CLINICA = {
  TOTAL_PASOS: 9,
  // «Sobre la clínica» va después del director/a técnico/a, justo antes de los pasos opcionales.
  ORDEN: [0, 2, 3, 1, 4, 5, 6, 7, 8],
  VERSION_ORDEN: 3,
  ORDENES_VIEJOS: {
    2: [0, 2, 3, 4, 1, 5, 6, 7, 8]
  },
  TITULOS: [
    'Tu clínica', 'Director/a técnico/a', 'Ubicación y contacto', 'Servicios y equipamiento',
    'Sobre la clínica', 'Staff médico', 'Galería de fotos', 'Casos clínicos', 'Preguntas frecuentes'
  ]
};

// ---------- Estudiantes ----------
// (no tienen orden cambiado: el paso que ve la persona es directamente la etapa.
// «Sobre vos» ya es el anteúltimo, justo antes del comprobante del cierre)
export const ALUMNX = {
  TOTAL_PASOS: 4,
  ORDEN: [0, 1, 2, 3],
  VERSION_ORDEN: null,
  NOMBRES_PASOS: ['Tus datos', 'Tu facultad', 'Sobre vos', 'Comprobante']
};

// Dónde retoma alguien que dejó el cuestionario a medias (profesionales y clínicas).
// "config" es PROFESIONAL o CLINICA.
export const pasoParaRetomarCon = (config, usuario) => {
  const { TOTAL_PASOS, ORDEN, VERSION_ORDEN, ORDENES_VIEJOS = {} } = config;
  const guardado = Math.min(usuario.onboardingPaso || 0, TOTAL_PASOS - 1);
  if (usuario.onboardingOrden === VERSION_ORDEN || guardado === 0) return guardado;
  // Empezó con un orden viejo: vemos qué etapas ya había completado con ese orden
  // (sin versión guardada = versión 1, las etapas en orden 0, 1, 2...)
  const ordenViejo = ORDENES_VIEJOS[usuario.onboardingOrden] || ORDEN.map((_, i) => i);
  const hechas = new Set(ordenViejo.slice(0, guardado));
  // Retoma en el primer paso del orden nuevo que todavía no hizo (así no se saltea nada)
  const primeraPendiente = ORDEN.findIndex((etapa) => !hechas.has(etapa));
  return primeraPendiente === -1 ? guardado : primeraPendiente;
};

// Para el panel admin: en qué paso quedó una persona y cuánto completó.
// Devuelve { paso, total, nombre, porcentaje, enEncuesta }
//   paso: número que ve la persona (1, 2, 3...)
//   enEncuesta: ya hizo todos los pasos y le falta solo la pregunta final
export const avanceDelAlta = (usuario) => {
  const rol = usuario.rol;
  const config = rol === 'clinica' ? CLINICA : rol === 'alumnx' ? ALUMNX : PROFESIONAL;
  const total = config.TOTAL_PASOS;
  const guardado = usuario.onboardingPaso || 0;

  // Ya pasó por todos los pasos: solo le falta la pregunta final («¿Cómo nos conociste?»)
  if (guardado >= total) {
    return { paso: total, total, nombre: 'Pregunta final', porcentaje: 100, enEncuesta: true };
  }

  const posicion = rol === 'alumnx' ? Math.min(guardado, total - 1) : pasoParaRetomarCon(config, usuario);
  const nombre = rol === 'alumnx' ? ALUMNX.NOMBRES_PASOS[posicion] : config.TITULOS[config.ORDEN[posicion]];
  return {
    paso: posicion + 1,
    total,
    nombre,
    // Porcentaje = pasos ya completos sobre el total
    porcentaje: Math.round((posicion / total) * 100),
    enEncuesta: false
  };
};

// A qué dirección va cada tipo de cuenta para seguir su alta
export const rutaDelAlta = (rol) => (rol === 'clinica' ? '/onboarding-clinica' : rol === 'alumnx' ? '/onboarding-alumnx' : '/onboarding');

// ---------- Cómo volvió a terminar el alta ----------
// Los links de los recordatorios llevan ?volvio=<código>. Al entrar con sesión se guarda en
// usuarios/{uid}.volvioPor (ver components/BannerDesdeAviso.jsx). Si volvió solo, no hay nada.
// Para sumar un recordatorio nuevo: agregá su código acá y ponelo en su link.
export const COMO_VOLVIO = {
  'mail-te-falta-poco': 'Volvió por el mail «Te falta poco»',
  'aviso-4-dias': 'Volvió por el aviso de los 4 días'
};
export const textoComoVolvio = (codigo) => COMO_VOLVIO[codigo] || '';
