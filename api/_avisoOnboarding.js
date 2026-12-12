// ============================================================
// AVISO PUSH «Te falta poco» a los 4 días (alta sin terminar)
// Lo usa la alarma diaria /api/recordatorio-onboarding (la misma del mail de los 5/7 días).
// Manda UN aviso (notificación) a quien:
//   - empezó el alta y no la terminó (onboardingCompleto en false)
//   - se registró hace 4 días o más, y hace 30 días o menos
//   - activó los avisos en algún dispositivo y no los desactivó
//   - todavía no recibió este aviso (marca avisoRecordatorioEnviado)
// Al tocarlo, vuelve a su cuestionario y retoma donde quedó.
// (El archivo empieza con "_" para que Vercel no lo publique como dirección aparte.)
// ============================================================

export const DIAS_PARA_AVISAR = 4;
export const DIAS_MAXIMOS_AVISO = 30;
const UN_DIA = 24 * 60 * 60 * 1000;
const BASE = 'https://www.portalveterinario.ar';

// Texto del aviso (tentativo: Belén lo revisa)
export const TITULO_AVISO = 'Te falta poco para terminar tu perfil en El Portal';
export const CUERPO_AVISO = 'Tocá para seguir desde donde quedaste.';

// Adónde lleva el aviso según el tipo de cuenta (con la marca para el banner de «Desactivar avisos»
// y la de «cómo volvió», que se ve en el panel: volvio=aviso-4-dias)
export const linkDelAviso = (rol) => {
  const ruta = rol === 'clinica' ? '/onboarding-clinica' : rol === 'alumnx' ? '/onboarding-alumnx' : '/onboarding';
  return `${BASE}${ruta}?desde=aviso&volvio=aviso-4-dias`;
};

// ¿A esta cuenta le corresponde el aviso hoy? (sin mirar todavía si tiene dispositivos)
// fechaRegistro se guarda como texto ISO, que se puede comparar como texto
export function correspondeAviso(usuario, ahora = Date.now()) {
  if (!usuario) return false;
  if (usuario.onboardingCompleto !== false) return false;
  if (usuario.avisoRecordatorioEnviado === true) return false; // ya se le mandó
  if (usuario.avisosDesactivados === true) return false; // apagó los avisos con el banner
  if (usuario.esPrueba === true) return false; // cuentas de prueba de la admin
  if (!['profesional', 'clinica', 'alumnx'].includes(usuario.rol)) return false;
  if (!usuario.fechaRegistro || typeof usuario.fechaRegistro !== 'string') return false;
  const limiteReciente = new Date(ahora - DIAS_PARA_AVISAR * UN_DIA).toISOString();
  const limiteAntiguo = new Date(ahora - DIAS_MAXIMOS_AVISO * UN_DIA).toISOString();
  if (usuario.fechaRegistro > limiteReciente) return false; // todavía no pasaron los 4 días
  if (usuario.fechaRegistro < limiteAntiguo) return false; // demasiado vieja
  return true;
}

// Manda el aviso a todos los dispositivos de la persona y deja la marca para no repetirlo.
// "db" es Firestore (firebase-admin) y "mensajeria" es getMessaging() de firebase-admin.
// Devuelve 'enviado' | 'sin-dispositivos' | 'fallo'
export async function mandarAvisoOnboarding(db, mensajeria, documento) {
  const uid = documento.id;
  const usuario = documento.data();
  const dispositivos = await db.collection(`usuarios/${uid}/dispositivosPush`).get();
  const tokens = dispositivos.docs.map((d) => d.data().token).filter(Boolean);
  // Sin avisos activados: no marcamos nada (si los activa antes de los 30 días, le llega)
  if (!tokens.length) return 'sin-dispositivos';

  const respuesta = await mensajeria.sendEachForMulticast({
    tokens,
    notification: { title: TITULO_AVISO, body: CUERPO_AVISO },
    webpush: {
      headers: { TTL: '1209600', Urgency: 'normal' },
      fcmOptions: { link: linkDelAviso(usuario.rol) }
    }
  });

  // Los dispositivos que ya no existen se sacan de la lista (igual que en functions/index.js)
  const limpieza = [];
  respuesta.responses.forEach((r, i) => {
    const codigo = (r.error && r.error.code) || '';
    if (!r.success) console.error('Aviso de 4 días: falló un dispositivo de', uid, codigo);
    if (!r.success && (codigo.includes('registration-token-not-registered') || codigo.includes('invalid-registration-token'))) {
      limpieza.push(db.doc(`usuarios/${uid}/dispositivosPush/${tokens[i]}`).delete());
    }
  });
  await Promise.all(limpieza);

  if (respuesta.successCount > 0) {
    await documento.ref.update({
      avisoRecordatorioEnviado: true,
      avisoRecordatorioFecha: new Date().toISOString()
    });
    return 'enviado';
  }
  return 'fallo';
}
