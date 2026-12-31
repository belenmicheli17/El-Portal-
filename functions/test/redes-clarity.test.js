// Pruebas de Redes (lectura de la carpeta de Drive) y del botón «Actualizar ahora» de Uso del sitio.
// Corren sobre una Firebase de mentira y con Drive/Clarity de mentira: no tocan nada real.
// Para correrlas: entrar a la carpeta functions y escribir  npm test
const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("module");
const f = require("./firebase-de-mentira");

// Drive de mentira: el permiso siempre "sale bien" y el archivo se "guarda" sin subir nada
const cargaPrevia = Module._load;
Module._load = function (pedido, ...resto) {
  if (pedido === "google-auth-library") return { GoogleAuth: class { async getAccessToken() { return "token-falso"; } } };
  if (pedido === "firebase-admin/storage") return { getStorage: () => ({ bucket: () => ({ file: () => ({ save: async () => {}, delete: async () => {} }), deleteFiles: async () => {} }) }) };
  return cargaPrevia.call(this, pedido, ...resto);
};
process.env.CLARITY_TOKEN = "llave-falsa";
const funciones = require("../index.js");
const { leerNombre, explicarErrorDrive } = require("../redes-ayudas");

const ADMIN = "JDiu4lkVyJXeoyZ3eAxuBfvc5bZ2";
const fetchOriginal = global.fetch;
const respuesta = (status, cuerpo) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo)),
  json: async () => cuerpo,
  arrayBuffer: async () => new ArrayBuffer(8),
});

// Fecha y hora de Argentina (UTC-3) de dentro de N horas, en el formato de los nombres de archivo
const dentroDe = (horas) => {
  const ar = new Date(Date.now() + horas * 3600 * 1000 - 3 * 3600 * 1000).toISOString();
  return { nombre: `${ar.slice(0, 10)} ${ar.slice(11, 13)}-${ar.slice(14, 16)}`, clave: `${ar.slice(0, 10)}_${ar.slice(11, 13)}${ar.slice(14, 16)}` };
};

beforeEach(() => f.limpiar());
afterEach(() => { global.fetch = fetchOriginal; });

// ---------- Nombres de archivo ----------
test("Redes: lee bien los nombres de la carpeta (hora de Argentina)", () => {
  const a = leerNombre("2026-12-10 12-00 historia-ig Encuesta ya sos parte.jpg");
  assert.equal(a.clave, "2026-12-10_1200"); // una publicación por momento (fecha y hora)
  assert.deepEqual(a.redes, ["historia-ig"]);
  assert.equal(a.fechaHora.toISOString(), "2026-12-10T15:00:00.000Z"); // 12:00 en Argentina = 15:00 UTC
  assert.equal(a.nota, "Encuesta ya sos parte");
  const b = leerNombre("2026-12-10 20.05 post-ig Otra (2).png");
  assert.equal(b.red, "post-ig");
  assert.equal(b.nota, "Otra");
  assert.equal(leerNombre("2026-12-10 9-30 Sin red.jpg").red, "historia-ig");
  assert.equal(leerNombre("foto de hoy.jpg"), null);
});

test("Redes: un archivo para varias redes («y», coma o +)", () => {
  const a = leerNombre("2026-12-15 20-05 historia-ig y estado-wa Encuesta.jpg");
  assert.deepEqual(a.redes, ["historia-ig", "estado-wa"]);
  assert.equal(a.nota, "Encuesta");
  assert.deepEqual(leerNombre("2026-12-15 20-05 post-ig, historia-fb.png").redes, ["post-ig", "historia-fb"]);
  assert.deepEqual(leerNombre("2026-12-15 20-05 historia-ig + estado-wa + historia-ig Tema.png").redes, ["historia-ig", "estado-wa"]);
  // «y» suelto en el tema no se toma como red
  assert.equal(leerNombre("2026-12-15 20-05 Perros y gatos.png").nota, "Perros y gatos");
});

test("Redes: explica en criollo los errores de Drive", () => {
  assert.match(explicarErrorDrive(403, '{"error":{"status":"PERMISSION_DENIED","reason":"accessNotConfigured"}}'), /Drive API/);
  assert.match(explicarErrorDrive(404, "File not found"), /compartida/);
  assert.match(explicarErrorDrive(403, "ACCESS_TOKEN_SCOPE_INSUFFICIENT"), /alcance/);
});

// ---------- Revisión automática ----------
test("Redes: si Drive falla, guarda el error en redes/_estado para mostrarlo en el panel", async () => {
  global.fetch = async () => respuesta(403, "Google Drive API has not been used in project 939343810474 before or it is disabled.");
  await funciones.revisarRedes.run({});
  const estado = f.datos.get("redes/_estado");
  assert.equal(estado.ok, false);
  assert.match(estado.error, /Drive API/);
});

test("Redes: solo lista como problema lo que tiene fecha válida pero algo mal; lo demás se saltea en silencio", async () => {
  const m = dentroDe(2);
  global.fetch = async () => respuesta(200, { files: [
    { id: "a1", name: "foto sin fecha.jpg", mimeType: "image/jpeg" },
    { id: "a2", name: `${m.nombre} notas.pdf`, mimeType: "application/pdf" },
    { id: "a3", name: "Referencias (no se publican)", mimeType: "application/vnd.google-apps.folder" },
    { id: "a4", name: "captura-inicio.png", mimeType: "image/png" },
  ] });
  await funciones.revisarRedes.run({});
  const estado = f.datos.get("redes/_estado");
  assert.equal(estado.ok, true);
  assert.equal(estado.enCarpeta, 4);
  assert.deepEqual(estado.ignorados.map((i) => i.nombre), [`${m.nombre} notas.pdf`]);
});

test("Redes: todo lo de la misma fecha y hora va a una sola publicación, y un archivo para dos redes se guarda una vez", async () => {
  const m = dentroDe(3);
  global.fetch = async (url) => {
    if (url.includes("alt=media")) return respuesta(200, "");
    return respuesta(200, { files: [
      { id: "p1", name: `${m.nombre} post-ig Lanzamiento.jpg`, mimeType: "image/jpeg" },
      { id: "p2", name: `${m.nombre} historia-ig y estado-wa Lanzamiento.jpg`, mimeType: "image/jpeg" },
    ] });
  };
  await funciones.revisarRedes.run({});
  const pub = f.datos.get(`redes/${m.clave}`);
  assert.ok(pub, "falta la publicación del momento");
  assert.equal(pub.archivos.length, 2);
  const doble = pub.archivos.find((a) => a.driveId === "p2");
  assert.deepEqual(doble.redes, ["historia-ig", "estado-wa"]);
  assert.deepEqual(doble.redesNombres, ["Historia de Instagram", "Estado de WhatsApp"]);
  assert.deepEqual(pub.redesNombres, ["Post de Instagram", "Historia de Instagram", "Estado de WhatsApp"]);
  assert.equal(pub.nota, "Lanzamiento");
  // Ninguna publicación separada por red
  assert.equal([...f.datos.keys()].filter((k) => k.startsWith(`redes/${m.clave}_`)).length, 0);
});

test("Redes: un solo aviso por momento, con todas sus redes", async () => {
  f.personaConAvisos(ADMIN);
  const pronto = Date.now() + 5 * 60 * 1000;
  f.guardar("redes/2099-01-01_1000", {
    fechaHora: { toMillis: () => pronto, toDate: () => new Date(pronto) },
    redesNombres: ["Historia de Instagram", "Estado de WhatsApp"],
    archivos: [{ driveId: "x" }]
  });
  global.fetch = async () => respuesta(200, { files: [] });
  await funciones.revisarRedes.run({});
  const deLaAdmin = f.avisos.filter((a) => a.tokens.includes(`token-${ADMIN}`));
  assert.equal(deLaAdmin.length, 1);
  assert.match(deLaAdmin[0].titulo, /Historia de Instagram \+ Estado de WhatsApp/);
  assert.equal(f.datos.get("redes/2099-01-01_1000").avisoEnviado, true);
});

test("Redes: el documento _estado no rompe los avisos de las publicaciones", async () => {
  f.personaConAvisos(ADMIN);
  f.guardar("redes/_estado", { ok: true });
  global.fetch = async () => respuesta(200, { files: [] });
  await funciones.revisarRedes.run({});
  assert.equal(f.avisos.length, 0);
  assert.equal(f.datos.get("redes/_estado").ok, true);
});

test("Redes: saca del panel lo que se borró de Drive (y no borra nada si Drive falla o viene vacío)", async () => {
  const pronto = Date.now() + 3600 * 1000;
  const pieza = (archivos) => ({ fechaHora: { toMillis: () => pronto, toDate: () => new Date(pronto) }, avisoEnviado: true, archivos });
  const vieja = { driveId: "vieja", ruta: "redes/a/vieja.jpg", redes: ["historia-ig"] };
  const nueva = { driveId: "nueva", ruta: "redes/a/nueva.jpg", redes: ["estado-wa"] };
  f.guardar("redes/a", pieza([vieja, nueva]));
  f.guardar("redes/b", pieza([{ driveId: "borrada", ruta: "redes/b/borrada.jpg" }]));
  global.fetch = async () => respuesta(500, "caído");
  await funciones.revisarRedes.run({});
  global.fetch = async () => respuesta(200, { files: [] });
  await funciones.revisarRedes.run({});
  assert.equal(f.datos.get("redes/a").archivos.length, 2);
  assert.ok(f.datos.get("redes/b"));
  global.fetch = async () => respuesta(200, { files: [{ id: "nueva", name: "nueva.jpg", mimeType: "image/jpeg" }] });
  await funciones.revisarRedes.run({});
  assert.deepEqual(f.datos.get("redes/a").archivos, [nueva]);
  assert.deepEqual(f.datos.get("redes/a").redesNombres, ["Estado de WhatsApp"]);
  assert.equal(f.datos.get("redes/b"), undefined);
});

test("Redes: al refrescar el panel revisa Drive en el momento (solo la admin)", async () => {
  await assert.rejects(funciones.actualizarRedes.run({ auth: { uid: "otra" }, data: {} }), (e) => e.code === "permission-denied");
  global.fetch = async () => respuesta(200, { files: [] });
  await funciones.actualizarRedes.run({ auth: { uid: ADMIN }, data: {} });
  assert.equal(f.datos.get("redes/_estado").ok, true);
});

// ---------- Uso del sitio ----------
test("Uso del sitio: solo la admin puede tocar «Actualizar ahora»", async () => {
  await assert.rejects(funciones.actualizarClarity.run({ auth: { uid: "otra" }, data: {} }), (e) => e.code === "permission-denied");
  await assert.rejects(funciones.actualizarClarity.run({ data: {} }), (e) => e.code === "permission-denied");
});

test("Uso del sitio: si Clarity rechaza la llave, el error llega con el motivo", async () => {
  global.fetch = async () => respuesta(401, "Unauthorized");
  await assert.rejects(funciones.actualizarClarity.run({ auth: { uid: ADMIN }, data: {} }), (e) => e.code === "unavailable" && /401/.test(e.message));
});

test("Uso del sitio: guarda cuántas visitas vinieron de celular, compu y tablet (sin robots)", async () => {
  global.fetch = async (url) => {
    if (String(url).includes("dimension1=Device")) {
      return respuesta(200, [{ metricName: "Traffic", information: [
        { Device: "Mobile", totalSessionCount: "70", totalBotSessionCount: "10" },
        { Device: "PC", totalSessionCount: "30", totalBotSessionCount: "0" },
        { Device: "Tablet", totalSessionCount: "5", totalBotSessionCount: "0" }
      ] }]);
    }
    return respuesta(200, [{ metricName: "Traffic", information: [{ totalSessionCount: "105", totalBotSessionCount: "10", distantUserCount: "60" }] }]);
  };
  await funciones.actualizarClarity.run({ auth: { uid: ADMIN }, data: {} });
  const guardado = [...f.datos.entries()].find(([clave]) => clave.startsWith("clarity/"));
  assert.deepEqual(guardado[1].total.dispositivos, { celular: 60, compu: 30, tablet: 5, otros: 0 });
});

test("Uso del sitio: si falla el pedido por aparato, el resto del resumen se guarda igual", async () => {
  global.fetch = async (url) => String(url).includes("dimension1=Device")
    ? respuesta(500, "error")
    : respuesta(200, [{ metricName: "Traffic", information: [{ totalSessionCount: "10", totalBotSessionCount: "0", distantUserCount: "8" }] }]);
  await funciones.actualizarClarity.run({ auth: { uid: ADMIN }, data: {} });
  const guardado = [...f.datos.entries()].find(([clave]) => clave.startsWith("clarity/"));
  assert.equal(guardado[1].total.sesiones, 10);
  assert.equal(guardado[1].total.dispositivos, undefined);
});

// ---------- Indicaciones (Google Docs de Marketing) ----------
const { esIndicaciones, limpiarIndicaciones, MAX_INDICACIONES } = require("../redes-ayudas");

test("Indicaciones: reconoce el Doc por tipo y por la palabra INDICACIONES", () => {
  const doc = "application/vnd.google-apps.document";
  assert.equal(esIndicaciones({ mimeType: doc, name: "2026-12-13 20-05 INDICACIONES historia del post" }), true);
  assert.equal(esIndicaciones({ mimeType: doc, name: "2026-12-13 20-05 notas sueltas" }), false);
  assert.equal(esIndicaciones({ mimeType: "image/jpeg", name: "2026-12-13 20-05 INDICACIONES.jpg" }), false);
  const conBasura = limpiarIndicaciones("﻿Paso 1\r\n\r\n\r\n\r\nPaso 2   \r\n");
  assert.equal(conBasura, "Paso 1\n\nPaso 2");
  assert.equal(limpiarIndicaciones("x".repeat(MAX_INDICACIONES + 50)).length, MAX_INDICACIONES);
});

test("Indicaciones: el texto del Doc se guarda en las piezas de la misma fecha y hora, y no cuenta como mal nombrado", async () => {
  const futuro = new Date(Date.now() + 3600 * 1000);
  // Fecha y hora de Argentina (UTC-3) de dentro de una hora, en el formato del nombre
  const ar = new Date(futuro.getTime() - 3 * 3600 * 1000).toISOString();
  const dia = ar.slice(0, 10);
  const hora = `${ar.slice(11, 13)}-${ar.slice(14, 16)}`;
  const horaClave = `${dia}_${ar.slice(11, 13)}${ar.slice(14, 16)}`;
  f.guardar(`redes/${horaClave}_historia-ig`, { red: "historia-ig", archivos: [{ driveId: "foto1" }] });
  f.guardar(`redes/${horaClave}_post-ig`, { red: "post-ig", archivos: [{ driveId: "foto2" }] });
  f.guardar("redes/2020-01-01_1000_historia-ig", { red: "historia-ig", archivos: [] });

  const pedidos = [];
  global.fetch = async (url) => {
    pedidos.push(url);
    if (url.includes("/export")) return respuesta(200, "﻿Subí la historia con el sticker de link:\r\nhttps://www.portalveterinario.ar/bolsa-de-trabajo\r\n");
    return respuesta(200, { files: [
      { id: "foto1", name: `${dia} ${hora} historia-ig Pieza.jpg`, mimeType: "image/jpeg" },
      { id: "foto2", name: `${dia} ${hora} post-ig Pieza.jpg`, mimeType: "image/jpeg" },
      { id: "doc1", name: `${dia} ${hora} INDICACIONES historia`, mimeType: "application/vnd.google-apps.document", modifiedTime: "2026-12-13T10:00:00Z" },
    ] });
  };
  await funciones.revisarRedes.run({});

  for (const red of ["historia-ig", "post-ig"]) {
    const pub = f.datos.get(`redes/${horaClave}_${red}`);
    assert.equal(pub.indicaciones, "Subí la historia con el sticker de link:\nhttps://www.portalveterinario.ar/bolsa-de-trabajo");
    assert.equal(pub.indicacionesDriveId, "doc1");
  }
  assert.equal(f.datos.get("redes/2020-01-01_1000_historia-ig").indicaciones, undefined);
  assert.ok(pedidos.some((u) => u.includes("/files/doc1/export?mimeType=text/plain")));
  const estado = f.datos.get("redes/_estado");
  assert.equal(estado.ok, true);
  assert.deepEqual(estado.ignorados, []);

  // Si el Doc no cambió, la vuelta siguiente no lo vuelve a pedir
  pedidos.length = 0;
  await funciones.revisarRedes.run({});
  assert.ok(!pedidos.some((u) => u.includes("/export")));
});
