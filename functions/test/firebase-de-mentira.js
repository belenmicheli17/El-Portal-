// Firebase "de mentira" para las pruebas: guarda todo en memoria, no toca la base real
// ni manda avisos de verdad. Anota cada aviso que se "mandaría" para poder revisarlo.
const Module = require("module");

const datos = new Map(); // ruta completa del documento -> datos
const avisos = []; // cada aviso que se habría mandado
const cuentas = new Map(); // uid -> usuario de Authentication
const borradas = []; // uids que la función borró

function foto(ruta) {
  const d = datos.get(ruta);
  return { id: ruta.split("/").pop(), exists: d !== undefined, data: () => (d === undefined ? undefined : { ...d }), ref: documento(ruta) };
}

function consulta(coleccion, filtros = [], tope = Infinity) {
  return {
    where: (campo, op, valor) => consulta(coleccion, [...filtros, { campo, op, valor }], tope),
    limit: (n) => consulta(coleccion, filtros, n),
    doc: (id) => documento(`${coleccion}/${id}`),
    get: async () => {
      const docs = [...datos.keys()]
        .filter((r) => r.startsWith(`${coleccion}/`) && !r.slice(coleccion.length + 1).includes("/"))
        .map(foto)
        .filter((f) => filtros.every(({ campo, op, valor }) => {
          const v = f.data()[campo];
          if (op === "==") return v === valor;
          if (op === "in") return valor.includes(v);
          if (op === "<") return v < valor;
          throw new Error(`Operador no soportado en la prueba: ${op}`);
        }))
        .slice(0, tope);
      return { docs, empty: docs.length === 0, size: docs.length };
    },
  };
}

function documento(ruta) {
  return {
    path: ruta,
    get: async () => foto(ruta),
    // Con { merge: true } suma los campos a los que ya tenía (como Firestore)
    set: async (d, opciones) => {
      const antes = opciones && opciones.merge ? (datos.get(ruta) || {}) : {};
      const nuevo = { ...antes };
      for (const [campo, valor] of Object.entries(d)) {
        if (valor && valor.__union) {
          const lista = Array.isArray(antes[campo]) ? [...antes[campo]] : [];
          valor.__union.forEach((v) => { if (!lista.some((x) => JSON.stringify(x) === JSON.stringify(v))) lista.push(v); });
          nuevo[campo] = lista;
        } else nuevo[campo] = valor;
      }
      datos.set(ruta, nuevo);
    },
    update: async (d) => { datos.set(ruta, { ...(datos.get(ruta) || {}), ...d }); },
    delete: async () => { datos.delete(ruta); },
  };
}

const db = { doc: documento, collection: (c) => consulta(c) };

const firestoreFalso = {
  getFirestore: () => db,
  // arrayUnion devuelve una marca: el set con merge la suma a la lista que ya había (como Firestore)
  FieldValue: { serverTimestamp: () => new Date(), increment: (n) => n, delete: () => undefined, arrayUnion: (...valores) => ({ __union: valores }) },
  Timestamp: {
    now: () => ({ toMillis: () => Date.now() }),
    fromMillis: (ms) => ({ toMillis: () => ms, toDate: () => new Date(ms) }),
    fromDate: (fecha) => ({ toMillis: () => fecha.getTime(), toDate: () => fecha })
  },
};

const mensajeriaFalsa = {
  getMessaging: () => ({
    sendEachForMulticast: async ({ tokens, notification, webpush }) => {
      avisos.push({ tokens, titulo: notification.title, cuerpo: notification.body, link: webpush && webpush.fcmOptions && webpush.fcmOptions.link });
      return { successCount: tokens.length, failureCount: 0, responses: tokens.map(() => ({ success: true })) };
    },
  }),
};

const authFalsa = {
  getAuth: () => ({
    getUser: async (uid) => cuentas.get(uid),
    listUsers: async () => ({ users: [...cuentas.values()], pageToken: undefined }),
    deleteUser: async (uid) => { borradas.push(uid); cuentas.delete(uid); },
  }),
};

// Cuando index.js pide firebase-admin, le damos la versión de mentira
const cargaOriginal = Module._load;
Module._load = function (pedido, ...resto) {
  if (pedido === "firebase-admin/firestore") return firestoreFalso;
  if (pedido === "firebase-admin/messaging") return mensajeriaFalsa;
  if (pedido === "firebase-admin/auth") return authFalsa;
  if (pedido === "firebase-admin/app") return { initializeApp: () => ({}) };
  if (pedido === "firebase-admin/storage") return { getStorage: () => ({}) };
  return cargaOriginal.call(this, pedido, ...resto);
};

// Ayudas para armar cada prueba
const limpiar = () => { datos.clear(); avisos.length = 0; cuentas.clear(); borradas.length = 0; };
const guardar = (ruta, d) => datos.set(ruta, { ...d });

// Simula "este documento cambió" (antes/después) para disparar una función
const cambio = (antes, despues, params) => ({
  params,
  data: {
    before: antes ? { data: () => antes } : null,
    after: despues ? { data: () => despues } : null,
  },
});
// Simula "se creó" o "se borró" un documento
const unDoc = (d, params) => ({ params, data: { data: () => d } });

// Una persona con los avisos activados en su navegador
function personaConAvisos(uid, usuario = {}) {
  guardar(`usuarios/${uid}`, { estado: "activo", ...usuario });
  guardar(`usuarios/${uid}/dispositivosPush/token-${uid}`, { token: `token-${uid}` });
}

module.exports = { datos, avisos, cuentas, borradas, limpiar, guardar, cambio, unDoc, personaConAvisos };
