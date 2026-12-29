// ============================================================
// FUNCIONES EN LA NUBE — El Portal Veterinario
// Permiten a la admin entrar a las cuentas de prueba sin cerrar sesión
// ============================================================
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { onDocumentWritten, onDocumentCreated, onDocumentDeleted } = require("firebase-functions/v2/firestore");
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

// Marca el link de los avisos a usuarios con "?desde=aviso": al abrirlo, el sitio muestra
// el banner «¿No querés recibir más avisos? Desactivar» (los de la admin no llevan marca)
function marcarLinkDeAviso(link) {
  const texto = String(link || "");
  if (!texto || /[?&]desde=aviso\b/.test(texto)) return texto;
  const [base, ancla] = texto.split("#");
  return `${base}${base.includes("?") ? "&" : "?"}desde=aviso${ancla !== undefined ? `#${ancla}` : ""}`;
}

// Manda un aviso a todos los dispositivos que activó esa persona
// (si la persona tocó «Desactivar» en el banner, tiene avisosDesactivados y no le mandamos nada)
async function mandarAviso(uid, titulo, cuerpo, link) {
  const db = getFirestore();
  if (uid !== UID_ADMIN) {
    const usuario = (await db.doc(`usuarios/${uid}`).get()).data() || {};
    if (usuario.avisosDesactivados === true) return { enviados: 0, desactivados: true };
    link = marcarLinkDeAviso(link);
  }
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

// Avisa por el navegador a los ESTUDIANTES de la provincia de una oferta para estudiantes
// (rol "asistente", o "alumno"). A ellos no se los filtra por especialidad: el perfil de estudiante no la tiene.
const ROLES_OFERTA_ESTUDIANTES = ["asistente", "alumno"];
async function avisarOfertaAEstudiantes(ofertaId, oferta, puesto, lugar) {
  try {
    if (!ROLES_OFERTA_ESTUDIANTES.includes(oferta.rol) || !oferta.provincia) return;
    const db = getFirestore();
    const perfiles = await db.collection("alumnos").where("provincia", "==", oferta.provincia).get();
    let avisados = 0;
    for (const perfil of perfiles.docs) {
      if (avisados >= 300) break;
      const datos = perfil.data();
      if (perfil.id === oferta.creadorId || datos.visible === false) continue;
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
    console.error("No se pudo avisar la oferta a los estudiantes:", error);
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

// ¿Esta persona quiere avisos de la Bolsa? (si los apagó, no le mandamos)
async function quiereAvisosBolsa(uid) {
  const usuario = (await getFirestore().doc(`usuarios/${uid}`).get()).data() || {};
  return usuario.avisosBolsa !== false;
}

// Se dispara sola cuando quien publicó la búsqueda revisa una postulación por primera vez
// (pasa de «Nueva» a «Me interesa» o «Descartada»): le avisa a quien se postuló, sin decirle cuál eligió
exports.avisarPostulacionVista = onDocumentWritten(
  { document: "postulaciones/{id}", region: "us-central1" },
  async (event) => {
    try {
      const antes = event.data && event.data.before ? event.data.before.data() : null;
      const despues = event.data && event.data.after ? event.data.after.data() : null;
      if (!antes || !despues || !despues.postulanteId) return; // solo cambios en una que ya existía
      if ((antes.estado || "nueva") !== "nueva" || (despues.estado || "nueva") === "nueva") return; // solo la primera vez
      if (!(await quiereAvisosBolsa(despues.postulanteId))) return;
      const lugar = despues.clinicaNombre ? ` en ${despues.clinicaNombre}` : "";
      await mandarAviso(
        despues.postulanteId,
        "Vieron tu postulación 👀",
        `Revisaron tu postulación para ${despues.puesto || "la búsqueda"}${lugar}.`.slice(0, 180),
        `https://www.portalveterinario.ar/bolsa-de-trabajo/oferta/${despues.ofertaId || String(event.params.id).split("_")[0]}`
      );
    } catch (error) {
      console.error("No se pudo avisar que vieron la postulación:", error);
    }
  }
);

// Se dispara sola cuando se borra una búsqueda de la Bolsa (la borra quien la publicó o la admin):
// les avisa a todos los que se habían postulado que la búsqueda se cerró
exports.avisarOfertaCerrada = onDocumentDeleted(
  { document: "ofertasEmpleo/{id}", region: "us-central1" },
  async (event) => {
    try {
      const oferta = (event.data && event.data.data()) || {};
      const areas = Array.isArray(oferta.areas) ? oferta.areas : [];
      const puesto = String(oferta.puestoTexto || "").trim() || (areas.length ? areas.join(" · ") : "la búsqueda");
      const lugar = oferta.clinicaNombre ? ` en ${oferta.clinicaNombre}` : "";
      const postulaciones = await getFirestore().collection("postulaciones").where("ofertaId", "==", event.params.id).get();
      const avisados = new Set();
      for (const p of postulaciones.docs) {
        const uid = p.data().postulanteId;
        if (!uid || avisados.has(uid)) continue;
        avisados.add(uid);
        if (!(await quiereAvisosBolsa(uid))) continue;
        await mandarAviso(
          uid,
          "Se cerró una búsqueda a la que te postulaste",
          `${puesto}${lugar} ya no recibe postulaciones. ¡Mirá las otras búsquedas de la Bolsa!`.slice(0, 180),
          "https://www.portalveterinario.ar/bolsa-de-trabajo"
        );
      }
    } catch (error) {
      console.error("No se pudo avisar que se cerró la búsqueda:", error);
    }
  }
);

// Se dispara sola cuando alguien se anota en la lista de espera de proveedores: le avisa a la admin
exports.avisarListaEsperaProveedores = onDocumentCreated(
  { document: "reportes/{id}", region: "us-central1" },
  async (event) => {
    try {
      const datos = (event.data && event.data.data()) || {};
      if (datos.lugar !== "lista-espera-proveedores") return;
      const nombre = String(datos.detalle || "").split(" · ")[0] || "Alguien";
      await mandarAvisoALaAdmin(
        "Nuevo proveedor en la lista de espera 🏪",
        `${nombre} se anotó. Tocá para ver sus datos.`.slice(0, 180),
        // Abre Gestión de usuarios con el bloque de la lista de espera ya desplegado
        "https://www.portalveterinario.ar/admin/usuarios?ver=lista-espera"
      );
    } catch (error) {
      console.error("No se pudo avisar de la lista de espera:", error);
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
      // Y a los estudiantes de esa provincia, si la búsqueda es para estudiantes
      await avisarOfertaAEstudiantes(event.params.id, despues, puesto, lugar);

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
// ------------------------------------------------------------
// REDES: fotos y videos para compartir a mano (historias, estados)
// Cada 5 minutos: trae lo nuevo de la carpeta de Drive, avisa a la admin
// 10 minutos antes del horario y borra todo 24 horas después del horario.
// Nombre de cada archivo en Drive:  AAAA-MM-DD HH-MM red nota.jpg
//   ej: "2026-12-10 20-05 historia-ig Compartir el post de hoy.jpg"
//   La red es opcional (si no está, es historia de Instagram). Varios archivos con
//   el mismo día, hora y red forman una sola publicación.
// ------------------------------------------------------------
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { getStorage } = require("firebase-admin/storage");
const { FieldValue, Timestamp } = require("firebase-admin/firestore");
const { GoogleAuth } = require("google-auth-library");
const crypto = require("crypto");

const CARPETA_REDES = "1ydUOhdR9634djW78_BxI4N2hB6LZJzIH"; // "El Portal · Redes para compartir"
const URL_REDES = "https://www.portalveterinario.ar/admin/redes";
const MINUTO = 60 * 1000;
const DIA = 24 * 60 * MINUTO;

// Las palabras de cada red, cómo se lee el nombre y cómo se explican los errores están en redes-ayudas.js
const { REDES, leerNombre, explicarErrorDrive, esIndicaciones, limpiarIndicaciones } = require("./redes-ayudas");

// Permiso para leer la carpeta de Drive (la carpeta tiene que estar compartida con la cuenta de las funciones)
async function tokenDrive() {
  const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/drive.readonly"] });
  return auth.getAccessToken();
}

async function listarCarpeta(token) {
  const archivos = [];
  let pagina = "";
  do {
    const q = encodeURIComponent(`'${CARPETA_REDES}' in parents and trashed = false`);
    // supportsAllDrives: por si algún día la carpeta pasa a una unidad compartida
    const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(id,name,mimeType,modifiedTime)&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true${pagina ? `&pageToken=${pagina}` : ""}`;
    const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) {
      const texto = await r.text();
      const error = new Error(`Drive respondió ${r.status}: ${texto.slice(0, 500)}`);
      error.explicacion = explicarErrorDrive(r.status, texto);
      throw error;
    }
    const datos = await r.json();
    archivos.push(...(datos.files || []));
    pagina = datos.nextPageToken || "";
  } while (pagina);
  return archivos;
}

// Saca del panel lo que ya no está en la carpeta de Drive (borrado o movido a la papelera).
// Devuelve cuántos archivos sacó.
async function quitarBorrados(db, archivos) {
  // Si Drive devuelve la carpeta totalmente vacía puede ser un problema de permisos: por las dudas no se borra nada
  if (!archivos.length) return 0;
  const enDrive = new Set(archivos.map((a) => a.id));
  const bucket = getStorage().bucket();
  let quitados = 0;
  const publicaciones = (await db.collection("redes").get()).docs.filter((d) => d.id !== "_estado");
  for (const d of publicaciones) {
    const p = d.data();
    const antes = p.archivos || [];
    const quedan = antes.filter((a) => enDrive.has(a.driveId));
    const sinIndicaciones = p.indicacionesDriveId && !enDrive.has(p.indicacionesDriveId);
    if (quedan.length === antes.length && !sinIndicaciones) continue;
    quitados += antes.length - quedan.length;
    if (antes.length && !quedan.length) {
      await bucket.deleteFiles({ prefix: `redes/${d.id}/` });
      await d.ref.delete();
      continue;
    }
    for (const a of antes) {
      if (!enDrive.has(a.driveId)) await bucket.file(a.ruta).delete({ ignoreNotFound: true });
    }
    const cambios = {};
    if (quedan.length !== antes.length) {
      cambios.archivos = quedan;
      const redes = [...new Set(quedan.flatMap((a) => a.redes || []))];
      if (redes.length) {
        cambios.red = redes[0];
        cambios.redNombre = REDES[redes[0]];
        cambios.redesNombres = redes.map((r) => REDES[r]);
      }
      const tema = quedan.map((a) => a.tema).filter(Boolean).pop();
      if (tema) cambios.nota = tema;
    }
    if (sinIndicaciones) {
      cambios.indicaciones = FieldValue.delete();
      cambios.indicacionesDriveId = FieldValue.delete();
      cambios.indicacionesVersion = FieldValue.delete();
    }
    await d.ref.update(cambios);
  }
  return quitados;
}

// Paso 1: trae a El Portal los archivos nuevos de Drive
async function importarDeDrive(db) {
  const token = await tokenDrive();
  const archivos = await listarCarpeta(token);
  // Primero se saca lo borrado, así la versión nueva no se junta con la vieja
  await quitarBorrados(db, archivos);
  const existentes = await db.collection("redes").get();
  const yaTraidos = new Set();
  existentes.docs.forEach((d) => (d.data().archivos || []).forEach((a) => yaTraidos.add(a.driveId)));
  const bucket = getStorage().bucket();
  const ahora = Date.now();
  // Lo que pasó en esta vuelta, para mostrarlo en el panel
  const resumen = { enCarpeta: archivos.length, nuevos: 0, ignorados: [] };
  // Los archivos viejos (modificados hace más de 7 días en Drive) no se listan: ya no importan
  const ignorar = (archivo, motivo) => {
    const modificado = Date.parse(archivo.modifiedTime || "");
    if (!isNaN(modificado) && modificado < ahora - 7 * DIA) return;
    if (resumen.ignorados.length < 20) resumen.ignorados.push({ nombre: archivo.name, motivo });
  };

  // Los Docs de INDICACIONES se juntan aparte: no son piezas (ver más abajo)
  const indicaciones = [];

  for (const archivo of archivos) {
    if (yaTraidos.has(archivo.id)) continue;
    // Solo cuenta lo que se publica: subcarpetas (ej. «Referencias (no se publican)») y todo lo que
    // no empiece con AAAA-MM-DD HH-MM (capturas, borradores) se saltea en silencio, sin listarlo como problema
    if (archivo.mimeType === "application/vnd.google-apps.folder") continue;
    const datos = leerNombre(archivo.name);
    if (!datos) continue;
    if (esIndicaciones(archivo)) {
      if (datos.fechaHora.getTime() + DIA > ahora) indicaciones.push({ archivo, horaClave: datos.horaClave });
      continue;
    }
    if (datos.fechaHora.getTime() + DIA <= ahora) continue; // ya vencida: no hace falta avisar
    // Con fecha válida pero de un tipo que no se puede publicar: esto sí se avisa
    const esMedia = /^(image|video)\//.test(archivo.mimeType || "");
    if (!esMedia) { ignorar(archivo, "No es foto ni video."); continue; }

    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${archivo.id}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) {
      console.error("No se pudo bajar de Drive:", archivo.name, r.status);
      ignorar(archivo, `No se pudo bajar de Drive (${r.status}).`);
      continue;
    }
    const contenido = Buffer.from(await r.arrayBuffer());
    const extension = (archivo.name.match(/\.([a-z0-9]{2,5})$/i) || [, archivo.mimeType.split("/")[1]])[1].toLowerCase();
    const ruta = `redes/${datos.clave}/${archivo.id}.${extension}`;
    await bucket.file(ruta).save(contenido, {
      contentType: archivo.mimeType,
      metadata: { metadata: { firebaseStorageDownloadTokens: crypto.randomUUID() } }
    });
    // Una publicación por momento (fecha y hora): cada archivo guarda sus redes (puede ser más de una)
    const redesNombres = datos.redes.map((r) => REDES[r]);
    await db.collection("redes").doc(datos.clave).set({
      fechaHora: Timestamp.fromDate(datos.fechaHora),
      red: datos.red,
      redNombre: REDES[datos.red],
      redesNombres: FieldValue.arrayUnion(...redesNombres),
      ...(datos.nota ? { nota: datos.nota } : {}),
      archivos: FieldValue.arrayUnion({ driveId: archivo.id, ruta, tipo: archivo.mimeType, nombre: archivo.name, redes: datos.redes, redesNombres, tema: datos.nota || "" }),
      creadaEn: FieldValue.serverTimestamp()
    }, { merge: true });
    yaTraidos.add(archivo.id);
    resumen.nuevos += 1;
  }

  // Indicaciones: el texto del Doc se guarda en las publicaciones del mismo día y hora (de cualquier red).
  // Solo se vuelve a leer si el Doc cambió (modifiedTime) o si la publicación todavía no lo tiene.
  if (indicaciones.length) {
    const publicaciones = (await db.collection("redes").get()).docs.filter((d) => d.id !== "_estado");
    for (const { archivo, horaClave } of indicaciones) {
      // La del momento (y las de antes, que estaban separadas por red: «fecha_hora_red»)
      const destino = publicaciones.filter((d) => (d.id === horaClave || d.id.startsWith(`${horaClave}_`)) &&
        !(d.data().indicacionesDriveId === archivo.id && d.data().indicacionesVersion === (archivo.modifiedTime || "")));
      if (!destino.length) continue; // todavía no está la pieza (o ya está al día): se reintenta en la próxima vuelta
      // Si falla la conexión, se saltea este Doc (no corta el resto de la revisión) y se reintenta en la próxima vuelta
      let texto;
      try {
        const r = await fetch(`https://www.googleapis.com/drive/v3/files/${archivo.id}/export?mimeType=text/plain`, { headers: { Authorization: `Bearer ${token}` } });
        if (!r.ok) {
          console.error("No se pudo leer el Doc de indicaciones:", archivo.name, r.status);
          ignorar(archivo, `No se pudieron leer las indicaciones (${r.status}).`);
          continue;
        }
        texto = limpiarIndicaciones(await r.text());
      } catch (e) {
        console.error("No se pudo leer el Doc de indicaciones:", archivo.name, e);
        ignorar(archivo, "No se pudieron leer las indicaciones (sin conexión con Drive).");
        continue;
      }
      for (const d of destino) {
        await d.ref.set({ indicaciones: texto, indicacionesDriveId: archivo.id, indicacionesVersion: archivo.modifiedTime || "" }, { merge: true });
      }
      resumen.indicaciones = (resumen.indicaciones || 0) + destino.length;
    }
  }
  return resumen;
}

// Paso 2: aviso 10 minutos antes del horario
async function avisarPublicaciones(db) {
  const ahora = Date.now();
  // Son pocas publicaciones a la vez: las revisamos todas
  const todas = await db.collection("redes").get();
  for (const d of todas.docs) {
    const p = d.data();
    // El documento "_estado" (cómo salió la última revisión) no es una publicación
    if (!p.fechaHora || p.avisoEnviado === true) continue;
    const hora = p.fechaHora.toMillis();
    if (hora - 10 * MINUTO > ahora || hora + DIA <= ahora) continue;
    const cantidad = (p.archivos || []).length;
    const horaTexto = p.fechaHora.toDate().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });
    // Un solo aviso por momento, con todas sus redes (no uno por red)
    const redesTexto = Array.isArray(p.redesNombres) && p.redesNombres.length ? p.redesNombres.join(" + ") : (p.redNombre || "Historia de Instagram");
    await mandarAvisoALaAdmin(
      `📸 ${redesTexto} a las ${horaTexto}`,
      p.nota || `Tenés ${cantidad} ${cantidad === 1 ? "archivo" : "archivos"} para compartir.`,
      URL_REDES
    );
    await d.ref.update({ avisoEnviado: true });
  }
}

// Paso 3: 24 horas después del horario se borra todo (datos y archivos)
async function borrarVencidas(db) {
  const limite = Timestamp.fromMillis(Date.now() - DIA);
  const vencidas = await db.collection("redes").where("fechaHora", "<=", limite).get();
  const bucket = getStorage().bucket();
  for (const d of vencidas.docs) {
    await bucket.deleteFiles({ prefix: `redes/${d.id}/` });
    await d.ref.delete();
  }
}

// Guarda cómo salió la última revisión de Drive en redes/_estado, para que el panel
// muestre un error claro en vez de quedar vacío (las reglas de "redes" ya dejan leerlo a la admin)
async function guardarEstadoRedes(db, estado) {
  await db.collection("redes").doc("_estado").set({ ...estado, revisadoEn: FieldValue.serverTimestamp() });
}

// Lee la carpeta de Drive y deja anotado cómo salió (lo usan la revisión automática y la del panel)
async function revisarCarpeta(db) {
  try {
    const resumen = await importarDeDrive(db);
    await guardarEstadoRedes(db, { ok: true, ...resumen });
  } catch (e) {
    console.error("Redes · importar de Drive:", e);
    await guardarEstadoRedes(db, {
      ok: false,
      error: e.explicacion || "No se pudo leer la carpeta de Drive.",
      detalle: String(e.message || e).slice(0, 300)
    }).catch((e2) => console.error("Redes · guardar estado:", e2));
  }
}

// Al abrir o refrescar la sección Redes del panel: revisa la carpeta en el momento
exports.actualizarRedes = onCall({ region: "us-central1", memory: "512MiB", timeoutSeconds: 240, invoker: "public" }, async (request) => {
  if (!request.auth || request.auth.uid !== UID_ADMIN) throw new HttpsError("permission-denied", "Solo la admin.");
  await revisarCarpeta(getFirestore());
  return { listo: true };
});

exports.revisarRedes = onSchedule(
  { schedule: "every 5 minutes", timeZone: "America/Argentina/Buenos_Aires", region: "us-central1", memory: "512MiB", timeoutSeconds: 240 },
  async () => {
    const db = getFirestore();
    // Cada paso por separado: si Drive falla, igual avisa y borra
    await revisarCarpeta(db);
    try { await avisarPublicaciones(db); } catch (e) { console.error("Redes · avisos:", e); }
    try { await borrarVencidas(db); } catch (e) { console.error("Redes · borrar vencidas:", e); }
  }
);

// ------------------------------------------------------------
// CLARITY: resumen diario de cómo se usa el sitio (para el panel "Uso del sitio")
// Clarity deja pedir sus números 10 veces por día y solo de los últimos 1 a 3 días,
// así que lo pedimos una vez por día y lo guardamos (se guardan los últimos 30 días).
// La llave de Clarity se guarda como secreto: firebase functions:secrets:set CLARITY_TOKEN
// ------------------------------------------------------------
const { defineSecret } = require("firebase-functions/params");
const CLARITY_TOKEN = defineSecret("CLARITY_TOKEN");

// Nombre que usa Clarity → nombre corto que usamos nosotros
const METRICAS_CLARITY = {
  "Traffic": "trafico",
  "Popular Pages": "paginas",
  "Dead Click Count": "clicsMuertos",
  "Rage Click Count": "clicsBronca",
  "Quickback Click": "vueltaRapida",
  "Error Click Count": "clicsError",
  "Script Error Count": "erroresPagina",
  "Excessive Scroll": "scrollExcesivo",
  "Engagement Time": "tiempo",
  "Scroll Depth": "scroll"
};

// "https://www.portalveterinario.ar/Cartilla?x=1" → "/Cartilla"
const rutaDe = (url) => {
  try { return new URL(url).pathname || "/"; } catch { return String(url || "").split("?")[0] || "(sin dirección)"; }
};
const numero = (v) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return isNaN(n) ? 0 : n;
};

// Ordena lo que mandó Clarity en listas simples por página
function ordenarClarity(respuesta) {
  const resumen = {};
  (Array.isArray(respuesta) ? respuesta : []).forEach((m) => {
    const clave = METRICAS_CLARITY[m.metricName];
    if (!clave) return;
    const filas = (m.information || []).map((f) => {
      const url = f.URL || f.Url || f.url || "";
      // Cada métrica trae el número con un nombre distinto: tomamos el primero que exista
      const valor = numero(f.subTotal ?? f.sessionsCount ?? f.visitsCount ?? f.totalSessionCount ?? f.averageScrollDepth ?? f.totalTime ?? 0);
      const fila = { pagina: url ? rutaDe(url) : "(todo el sitio)", valor };
      if (f.sessionsWithMetricPercentage !== undefined) fila.porcentaje = numero(f.sessionsWithMetricPercentage);
      if (f.totalBotSessionCount !== undefined) fila.bots = numero(f.totalBotSessionCount);
      return fila;
    });
    // Juntamos la misma página aunque venga con distintas direcciones (con y sin "www", con parámetros)
    const juntas = new Map();
    filas.forEach((f) => {
      const previa = juntas.get(f.pagina);
      if (!previa) juntas.set(f.pagina, { ...f });
      else { previa.valor += f.valor; if (f.bots) previa.bots = (previa.bots || 0) + f.bots; }
    });
    resumen[clave] = [...juntas.values()].sort((a, b) => b.valor - a.valor).slice(0, 25);
  });
  return resumen;
}

async function pedirAClarity(dimension) {
  const r = await fetch(`https://www.clarity.ms/export-data/api/v1/project-live-insights?numOfDays=1${dimension ? `&dimension1=${dimension}` : ""}`, {
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${CLARITY_TOKEN.value()}` }
  });
  if (!r.ok) throw new Error(`Clarity respondió ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

// Cuántas visitas de personas (sin robots) vinieron de cada tipo de aparato: celular, compu o tablet
function ordenarDispositivos(respuesta) {
  const trafico = (Array.isArray(respuesta) ? respuesta : []).find((m) => m.metricName === "Traffic");
  const resultado = { celular: 0, compu: 0, tablet: 0, otros: 0 };
  ((trafico && trafico.information) || []).forEach((f) => {
    const aparato = String(f.Device || f.device || "").toLowerCase();
    const visitas = Math.max(0, numero(f.totalSessionCount) - numero(f.totalBotSessionCount));
    if (aparato === "mobile") resultado.celular += visitas;
    else if (aparato === "pc") resultado.compu += visitas;
    else if (aparato === "tablet") resultado.tablet += visitas;
    else resultado.otros += visitas;
  });
  return resultado;
}

// Usa 3 de los 10 pedidos diarios: uno por página, otro con el total del sitio y otro por tipo de aparato
async function guardarResumenClarity() {
  const datos = await pedirAClarity("URL");
  const general = await pedirAClarity("");
  // Si falla el pedido por aparato, el resto del resumen se guarda igual
  let dispositivos = null;
  try { dispositivos = ordenarDispositivos(await pedirAClarity("Device")); } catch (e) { console.warn("Clarity por aparato:", e.message); }
  const trafico = (Array.isArray(general) ? general : []).find((m) => m.metricName === "Traffic");
  const fila = (trafico && trafico.information && trafico.information[0]) || {};
  const total = {
    sesiones: numero(fila.totalSessionCount),
    bots: numero(fila.totalBotSessionCount),
    // Clarity no siempre escribe igual estos nombres (su documentación dice "distant"): probamos las dos formas
    usuarios: numero(fila.distinctUserCount ?? fila.distantUserCount),
    paginasPorVisita: numero(fila.pagesPerSessionPercentage ?? fila.PagesPerSessionPercentage),
    ...(dispositivos ? { dispositivos } : {})
  };
  const db = getFirestore();
  // Se guarda con la fecha del día en que se pidió (Clarity devuelve las 24 horas anteriores)
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  await db.collection("clarity").doc(hoy).set({
    ...ordenarClarity(datos),
    total,
    actualizado: FieldValue.serverTimestamp()
  });
  // Se guardan los últimos 30 días
  const limite = new Date(Date.now() - 30 * DIA).toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  const viejos = await db.collection("clarity").where("__name__", "<", limite).get();
  await Promise.all(viejos.docs.map((d) => d.ref.delete()));
  return hoy;
}

// Todos los días a las 6 de la mañana
exports.resumenClarity = onSchedule(
  { schedule: "0 6 * * *", timeZone: "America/Argentina/Buenos_Aires", region: "us-central1", secrets: [CLARITY_TOKEN] },
  async () => {
    try { await guardarResumenClarity(); } catch (e) { console.error("Clarity:", e); }
  }
);

// Botón "Actualizar ahora" del panel (solo la admin). Cada uso gasta 3 de los 10 pedidos diarios de Clarity.
// invoker "public": deja que el sitio llame a la función (si no, Google la corta antes y el navegador
// lo muestra como error de CORS). Igual adentro se revisa que sea la admin.
exports.actualizarClarity = onCall({ region: "us-central1", secrets: [CLARITY_TOKEN], invoker: "public" }, async (request) => {
  if (!request.auth || request.auth.uid !== UID_ADMIN) throw new HttpsError("permission-denied", "Solo la admin.");
  try {
    return { dia: await guardarResumenClarity() };
  } catch (e) {
    console.error("Clarity:", e);
    throw new HttpsError("unavailable", String(e.message || e).slice(0, 200));
  }
});

// ------------------------------------------------------------
// GOOGLE: ¿este mail ya tiene cuenta con contraseña?
// Firebase está en "varias cuentas por proveedor": si alguien entra con Google usando un mail
// que ya tiene cuenta con contraseña, se crea una cuenta de Google APARTE (la vieja no se toca).
// Esta función se fija si pasó eso y, si pasó, borra SOLO la cuenta de Google recién creada.
// Nunca toca otra cuenta: solo puede borrar a quien la llama, y solo si es una cuenta de Google
// nueva (menos de 10 minutos), sin contraseña y sin datos en el Portal.
// ------------------------------------------------------------
exports.revisarMailGoogle = onCall({ region: "us-central1" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Tenés que iniciar sesión.");
  const uid = request.auth.uid;
  const auth = getAuth();
  const db = getFirestore();
  const yo = await auth.getUser(uid);
  // Cuando Firebase crea la cuenta de Google aparte, yo.email puede venir vacío: el mail está en el proveedor
  const mail = String(yo.email || (yo.providerData.find((p) => p.email) || {}).email || "").trim().toLowerCase();
  if (!mail) return { yaRegistrado: false };

  // ¿Hay OTRA cuenta con este mail? (con contraseña en Authentication, o con datos en "usuarios")
  let otraConContrasena = false;
  let pagina;
  do {
    const lote = await auth.listUsers(1000, pagina);
    otraConContrasena = lote.users.some((u) =>
      u.uid !== uid &&
      String(u.email || "").toLowerCase() === mail &&
      u.providerData.some((p) => p.providerId === "password"));
    pagina = lote.pageToken;
  } while (pagina && !otraConContrasena);

  let otraConDatos = false;
  if (!otraConContrasena) {
    const mismos = await db.collection("usuarios").where("email", "in", [...new Set([mail, yo.email].filter(Boolean))]).get();
    otraConDatos = mismos.docs.some((d) => d.id !== uid);
  }
  if (!otraConContrasena && !otraConDatos) return { yaRegistrado: false };

  // Ya estaba registrada con este mail: borramos la cuenta de Google nueva, con todos los cuidados
  const soloGoogle = yo.providerData.length > 0 && yo.providerData.every((p) => p.providerId === "google.com");
  const esNueva = Date.now() - new Date(yo.metadata.creationTime).getTime() < 10 * 60 * 1000;
  const tieneDatos = (await db.collection("usuarios").doc(uid).get()).exists;
  if (soloGoogle && esNueva && !tieneDatos && uid !== UID_ADMIN) {
    await auth.deleteUser(uid);
    return { yaRegistrado: true, borrada: true };
  }
  // Si no cumple todo, no se borra nada (solo avisamos)
  return { yaRegistrado: true, borrada: false };
});

// ------------------------------------------------------------
// AVISO DE NOVEDADES: una vez por día mira la lista publicada en el sitio y, si hay una nueva,
// la manda a los celulares con avisos (con y sin cuenta). Cada novedad sale una sola vez.
// ------------------------------------------------------------
const { novedadPendiente } = require("./novedades-ayudas");
const SITIO = "https://www.portalveterinario.ar";

exports.avisarNovedades = onSchedule(
  { schedule: "0 11 * * *", timeZone: "America/Argentina/Buenos_Aires", region: "us-central1", timeoutSeconds: 300 },
  async () => {
    const db = getFirestore();
    const respuesta = await fetch(`${SITIO}/novedades.json`, { cache: "no-store" });
    if (!respuesta.ok) { console.error("Novedades: no se pudo leer la lista", respuesta.status); return; }
    const registro = db.doc("settings/avisosNovedades");
    const enviadas = (await registro.get()).data()?.enviadas || {};
    const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
    const novedad = novedadPendiente(await respuesta.json(), enviadas, hoy);
    if (!novedad) return;

    // token → dónde está guardado (así cada celular recibe una sola vez)
    const destinos = new Map();
    const apagados = new Set();
    const sumar = (token, ruta) => {
      if (!token) return;
      if (!destinos.has(token)) destinos.set(token, []);
      destinos.get(token).push(ruta);
    };
    const usuarios = (await db.collection("usuarios").get()).docs;
    for (const u of usuarios) {
      const dispositivos = (await db.collection(`usuarios/${u.id}/dispositivosPush`).get()).docs;
      dispositivos.forEach((d) => {
        if (u.data().avisosDesactivados === true) apagados.add(d.data().token);
        else sumar(d.data().token, `usuarios/${u.id}/dispositivosPush/${d.id}`);
      });
    }
    (await db.collection("avisosVisitantes").get()).docs
      .forEach((d) => sumar(d.data().token, `avisosVisitantes/${d.id}`));
    apagados.forEach((t) => destinos.delete(t));

    // Se anota ANTES de mandar: si algo falla a la mitad, no se repite
    await registro.set({ enviadas: { ...enviadas, [novedad.id]: new Date().toISOString() } }, { merge: true });

    const tokens = [...destinos.keys()];
    const link = marcarLinkDeAviso(`${SITIO}${novedad.link || "/"}`);
    let llegaron = 0;
    // Firebase admite hasta 500 celulares por envío
    for (let i = 0; i < tokens.length; i += 500) {
      const tanda = tokens.slice(i, i + 500);
      const envio = await getMessaging().sendEachForMulticast({
        tokens: tanda,
        notification: { title: "Novedad en el Portal ✨", body: novedad.aviso },
        webpush: { headers: { TTL: "1209600" }, fcmOptions: { link } },
      });
      llegaron += envio.successCount;
      // Los celulares que ya no existen se borran
      await Promise.all(envio.responses.flatMap((r, j) => {
        const codigo = (r.error && r.error.code) || "";
        if (r.success || !/registration-token-not-registered|invalid-registration-token/.test(codigo)) return [];
        return destinos.get(tanda[j]).map((ruta) => db.doc(ruta).delete());
      }));
    }
    console.log(`Novedad ${novedad.id}: ${llegaron} de ${tokens.length} celulares`);
  }
);
