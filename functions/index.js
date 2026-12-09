// ============================================================
// FUNCIONES EN LA NUBE — El Portal Veterinario
// Permiten a la admin entrar a las cuentas de prueba sin cerrar sesión
// ============================================================
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const { getMessaging } = require("firebase-admin/messaging");

initializeApp();

// Tu uid de admin (el mismo que está en las reglas de Firestore)
const UID_ADMIN = "JDiu4lkVyJXeoyZ3eAxuBfvc5bZ2";

// ------------------------------------------------------------
// 1. ENTRAR A UNA CUENTA DE PRUEBA
// Solo la admin puede usarla, y solo con cuentas marcadas esPrueba: true
// ------------------------------------------------------------
exports.entrarComoPrueba = onCall({ region: "us-central1" }, async (request) => {
  // Tiene que haber alguien logueado
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Tenés que iniciar sesión.");
  }

  // Puede usarla la admin, o una sesión de prueba creada por el servidor a pedido de la admin
  // (esto permite saltar de una cuenta de prueba a otra sin volver a la tuya)
  const esAdminOriginal = request.auth.uid === UID_ADMIN;
  const vieneDeLaAdmin = request.auth.token.impersonadaPor === UID_ADMIN;
  if (!esAdminOriginal && !vieneDeLaAdmin) {
    throw new HttpsError("permission-denied", "Solo la administradora puede hacer esto.");
  }

  // La cuenta de destino se puede pedir por rol (profesional, clinica, proveedor) o por uid
  const datos = request.data || {};
  let uidFinal = null;

  if (typeof datos.rolDestino === "string") {
    // Buscamos la cuenta de prueba de ese rol
    const resultado = await getFirestore()
      .collection("usuarios")
      .where("esPrueba", "==", true)
      .where("rol", "==", datos.rolDestino)
      .limit(1)
      .get();
    if (resultado.empty) {
      throw new HttpsError("not-found", `No hay una cuenta de prueba con rol ${datos.rolDestino}.`);
    }
    uidFinal = resultado.docs[0].id;
  } else if (typeof datos.uidDestino === "string") {
    // La cuenta de destino tiene que existir y estar marcada como de prueba
    const snap = await getFirestore().doc(`usuarios/${datos.uidDestino}`).get();
    if (!snap.exists || snap.data().esPrueba !== true) {
      throw new HttpsError(
        "failed-precondition",
        "Esa cuenta no está marcada como cuenta de prueba."
      );
    }
    uidFinal = datos.uidDestino;
  } else {
    throw new HttpsError("invalid-argument", "Falta indicar la cuenta de destino.");
  }

  // Llave temporal para esa cuenta, con una marca que dice "viene de la admin"
  // Creamos la llave; si algo falla, devolvemos el motivo real para poder arreglarlo
  try {
    const token = await getAuth().createCustomToken(uidFinal, {
      impersonadaPor: UID_ADMIN,
    });
    return { token };
  } catch (err) {
    console.error("Error creando la llave temporal:", err);
    throw new HttpsError("internal", "No se pudo crear la llave: " + (err.message || err));
  }
});

// ------------------------------------------------------------
// 2. VOLVER A LA CUENTA DE LA ADMIN
// Solo funciona si la sesión actual fue creada por entrarComoPrueba
// ------------------------------------------------------------
exports.volverDeCuentaPrueba = onCall({ region: "us-central1" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Tenés que iniciar sesión.");
  }

  // La marca solo la puede poner el servidor, nadie desde el navegador
  if (request.auth.token.impersonadaPor !== UID_ADMIN) {
    throw new HttpsError("permission-denied", "Esta sesión no viene de una cuenta de administración.");
  }

  const token = await getAuth().createCustomToken(UID_ADMIN);
  return { token };
});
// ------------------------------------------------------------
// 3. AVISOS PUSH A LA ADMIN
// Manda una notificación a todos los dispositivos que la admin activó
// (compu, celular). Los guarda el botón "Activar avisos" del panel.
// ------------------------------------------------------------
const URL_VALIDACIONES = "https://www.portalveterinario.ar/admin/validaciones";

// Manda un aviso a todos los dispositivos que activó esa persona
async function mandarAviso(uid, titulo, cuerpo, link) {
  const db = getFirestore();
  const dispositivos = await db.collection(`usuarios/${uid}/dispositivosPush`).get();
  const tokens = dispositivos.docs.map((d) => d.data().token).filter(Boolean);
  if (tokens.length === 0) return { enviados: 0 };

  const respuesta = await getMessaging().sendEachForMulticast({
    tokens,
    notification: { title: titulo, body: cuerpo },
    webpush: {
      // El aviso espera hasta 2 semanas si la compu o el celular están apagados
      headers: { TTL: "1209600", Urgency: "high" },
      fcmOptions: { link },
    },
  });

  // Los dispositivos que ya no existen (se desinstaló, se borraron los datos) se sacan de la lista
  // Dejamos registro en los logs de cada envío que Google rechazó
  respuesta.responses.forEach((r) => {
    if (!r.success) {
      console.error("Falló el envío a un dispositivo:", r.error && r.error.code, r.error && r.error.message);
    }
  });

  const limpieza = [];
  respuesta.responses.forEach((r, i) => {
    const codigo = (r.error && r.error.code) || "";
    if (!r.success && (codigo.includes("registration-token-not-registered") || codigo.includes("invalid-registration-token"))) {
      limpieza.push(db.doc(`usuarios/${uid}/dispositivosPush/${tokens[i]}`).delete());
    }
  });
  await Promise.all(limpieza);

  return {
    enviados: respuesta.successCount,
    fallidos: respuesta.failureCount,
    errores: respuesta.responses.filter((r) => !r.success).map((r) => (r.error && r.error.code) || "desconocido"),
  };
}

const mandarAvisoALaAdmin = (titulo, cuerpo, link = URL_VALIDACIONES) => mandarAviso(UID_ADMIN, titulo, cuerpo, link);

// Se dispara sola cuando una solicitud pasa a "pendiente" (alguien termina el onboarding
// o reenvía sus datos después de un rechazo)
exports.avisarNuevaSolicitud = onDocumentWritten(
  { document: "verificaciones/{uid}", region: "us-central1" },
  async (event) => {
    try {
      const antes = event.data && event.data.before ? event.data.before.data() : null;
      const despues = event.data && event.data.after ? event.data.after.data() : null;
      if (!despues || despues.estado !== "pendiente") return;
      if (antes && antes.estado === "pendiente") return; // ya estaba pendiente: no avisamos de nuevo

      const usuario = (await getFirestore().doc(`usuarios/${event.params.uid}`).get()).data() || {};
      const nombre =
        (despues.datosEnviados && despues.datosEnviados.nombreCompleto) ||
        usuario.nombreCompleto ||
        usuario.nombre ||
        "Alguien";
      const esClinica = usuario.rol === "clinica";
      const esAlumnx = usuario.rol === "alumnx" || despues.tipo === "alumnx";

      await mandarAvisoALaAdmin(
        esClinica ? "Nueva clínica para validar" : esAlumnx ? "Nuevo alumno para validar" : "Nuevo profesional para validar",
        `${nombre} terminó su registro.`
      );
    } catch (error) {
      console.error("No se pudo mandar el aviso de nueva solicitud:", error);
    }
  }
);

// Se dispara sola cuando una cuenta pasa a "verificado": le avisa a esa persona
// (solo si activó los avisos en su navegador al enviar a verificación)
exports.avisarCuentaVerificada = onDocumentWritten(
  { document: "verificaciones/{uid}", region: "us-central1" },
  async (event) => {
    try {
      const antes = event.data && event.data.before ? event.data.before.data() : null;
      const despues = event.data && event.data.after ? event.data.after.data() : null;
      if (!despues || despues.estado !== "verificado") return;
      if (antes && antes.estado === "verificado") return; // ya estaba verificada: no avisamos de nuevo

      const usuario = (await getFirestore().doc(`usuarios/${event.params.uid}`).get()).data() || {};
      const rol = usuario.rol || despues.tipo;
      const base = "https://www.portalveterinario.ar";
      const aviso =
        rol === "alumnx"
          ? { titulo: "¡Tu cuenta de estudiante está verificada!", cuerpo: "Ya podés postularte en la Bolsa de Trabajo.", link: `${base}/ecosistema` }
          : rol === "clinica"
          ? { titulo: "¡La clínica está verificada!", cuerpo: "El perfil ya está publicado en el Portal.", link: `${base}/editor-clinica` }
          : { titulo: "¡Tu matrícula está verificada!", cuerpo: "Tu perfil ya está publicado en el Portal.", link: `${base}/editor-profesional` };

      await mandarAviso(event.params.uid, aviso.titulo, aviso.cuerpo, aviso.link);
    } catch (error) {
      console.error("No se pudo mandar el aviso de cuenta verificada:", error);
    }
  }
);

// Servicios cargados en un perfil (igual que serviciosDePerfil de src/utils/bolsa.js)
function serviciosDePerfil(data) {
  const servicios = data && data.servicios;
  if (!servicios) return [];
  if (Array.isArray(servicios)) return servicios.map((s) => (typeof s === "string" ? s : s && s.titulo)).filter(Boolean);
  return Object.values(servicios)
    .filter((g) => g && g.activo)
    .flatMap((g) => [...(g.subOpcionesSeleccionadas || []), ...(g.serviciosPersonalizados || [])]);
}

// Avisa por el navegador a los profesionales a los que les corresponde una oferta nueva
async function avisarOfertaALosQueCorresponde(ofertaId, oferta, puesto, lugar) {
  try {
    const areas = Array.isArray(oferta.areas) ? oferta.areas : [];
    if (oferta.rol !== "veterinario" || !areas.length || !oferta.provincia) return;
    const db = getFirestore();
    const perfiles = await db.collection("profesionales").where("provincia", "==", oferta.provincia).get();
    let avisados = 0;
    for (const perfil of perfiles.docs) {
      if (avisados >= 300) break;
      const datos = perfil.data();
      if (perfil.id === oferta.creadorId || datos.visible === false) continue;
      const suyos = [...serviciosDePerfil(datos), datos.especialidad].filter(Boolean);
      if (!areas.some((a) => suyos.includes(a))) continue;
      // Solo a quien activó los avisos en algún dispositivo
      const dispositivos = await db.collection(`usuarios/${perfil.id}/dispositivosPush`).limit(1).get();
      if (dispositivos.empty) continue;
      const usuario = (await db.doc(`usuarios/${perfil.id}`).get()).data() || {};
      if (usuario.avisosBolsa === false || usuario.estado !== "activo") continue;
      await mandarAviso(
        perfil.id,
        "Hay una oferta para vos 💼",
        `${puesto}${lugar ? ` — ${lugar}` : ""}`.slice(0, 180),
        `https://www.portalveterinario.ar/bolsa-de-trabajo/oferta/${ofertaId}`
      );
      avisados++;
    }
  } catch (error) {
    console.error("No se pudo avisar la oferta a los profesionales:", error);
  }
}

// Se dispara sola cuando alguien se postula: le avisa a quien publicó la búsqueda
exports.avisarNuevaPostulacion = onDocumentWritten(
  { document: "postulaciones/{id}", region: "us-central1" },
  async (event) => {
    try {
      const antes = event.data && event.data.before ? event.data.before.data() : null;
      const despues = event.data && event.data.after ? event.data.after.data() : null;
      if (antes || !despues) return; // solo postulaciones nuevas
      const ofertaId = despues.ofertaId || String(event.params.id).split("_")[0];
      const oferta = (await getFirestore().doc(`ofertasEmpleo/${ofertaId}`).get()).data();
      if (!oferta || !oferta.creadorId) return;
      const areas = Array.isArray(oferta.areas) ? oferta.areas : [];
      const puesto = String(oferta.puestoTexto || "").trim() || (areas.length ? areas.join(" · ") : "tu búsqueda");
      await mandarAviso(
        oferta.creadorId,
        "Alguien se postuló a tu búsqueda 🙌",
        `${puesto}. Tocá para ver la postulación.`.slice(0, 180),
        `https://www.portalveterinario.ar/postulacion/${event.params.id}`
      );
    } catch (error) {
      console.error("No se pudo avisar la postulación:", error);
    }
  }
);

// Se dispara sola cuando una búsqueda de la Bolsa queda publicada (nueva, o al aprobar a quien la cargó):
// le avisa a la admin para que la comparta en redes
exports.avisarNuevaOferta = onDocumentWritten(
  { document: "ofertasEmpleo/{id}", region: "us-central1" },
  async (event) => {
    try {
      const antes = event.data && event.data.before ? event.data.before.data() : null;
      const despues = event.data && event.data.after ? event.data.after.data() : null;
      if (!despues || despues.estado !== "activo") return;
      if (antes && antes.estado !== "esperando") return; // solo recién publicadas (no ediciones ni renovaciones)

      const areas = Array.isArray(despues.areas) ? despues.areas : [];
      const puesto = String(despues.puestoTexto || "").trim() || (areas.length ? areas.join(" · ") : "Nueva búsqueda");
      const lugar = [despues.clinicaNombre, despues.localidad].filter(Boolean).join(" · ");
      // A los profesionales de esa especialidad y provincia que activaron los avisos (mismo criterio que el mail)
      await avisarOfertaALosQueCorresponde(event.params.id, despues, puesto, lugar);

      await mandarAvisoALaAdmin(
        "Nueva búsqueda en la Bolsa 📣",
        `${puesto}${lugar ? ` — ${lugar}` : ""}. Tocá para verla y compartirla en redes.`.slice(0, 180),
        `https://www.portalveterinario.ar/bolsa-de-trabajo/oferta/${event.params.id}`
      );
    } catch (error) {
      console.error("No se pudo avisar de la nueva oferta:", error);
    }
  }
);

// Botón "Probar" del panel: manda un aviso de prueba (solo la admin)
exports.enviarAvisoPrueba = onCall({ region: "us-central1" }, async (request) => {
  if (!request.auth || request.auth.uid !== UID_ADMIN) {
    throw new HttpsError("permission-denied", "Solo la administradora puede hacer esto.");
  }
  const resultado = await mandarAvisoALaAdmin("Aviso de prueba", "Si ves esto, las notificaciones funcionan 🐾");
  return resultado;
});