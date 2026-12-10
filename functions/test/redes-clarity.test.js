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
  if (pedido === "firebase-admin/storage") return { getStorage: () => ({ bucket: () => ({ file: () => ({ save: async () => {} }), deleteFiles: async () => {} }) }) };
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
});

beforeEach(() => f.limpiar());
afterEach(() => { global.fetch = fetchOriginal; });

// ---------- Nombres de archivo ----------
test("Redes: lee bien los nombres de la carpeta (hora de Argentina)", () => {
  const a = leerNombre("2026-12-10 12-00 historia-ig Encuesta ya sos parte.jpg");
  assert.equal(a.clave, "2026-12-10_1200_historia-ig");
  assert.equal(a.fechaHora.toISOString(), "2026-12-10T15:00:00.000Z"); // 12:00 en Argentina = 15:00 UTC
  assert.equal(a.nota, "Encuesta ya sos parte");
  const b = leerNombre("2026-12-10 20.05 post-ig Otra (2).png");
  assert.equal(b.red, "post-ig");
  assert.equal(b.nota, "Otra");
  assert.equal(leerNombre("2026-12-10 9-30 Sin red.jpg").red, "historia-ig");
  assert.equal(leerNombre("foto de hoy.jpg"), null);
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

test("Redes: si Drive anda, guarda qué archivos no pudo traer y por qué", async () => {
  global.fetch = async () => respuesta(200, { files: [
    { id: "a1", name: "foto sin fecha.jpg", mimeType: "image/jpeg" },
    { id: "a2", name: "2026-12-10 12-00 notas.pdf", mimeType: "application/pdf" },
    // Mal nombrado pero viejo (más de 7 días): no se lista
    { id: "a3", name: "foto vieja.jpg", mimeType: "image/jpeg", modifiedTime: new Date(Date.now() - 8 * 24 * 3600 * 1000).toISOString() },
  ] });
  await funciones.revisarRedes.run({});
  const estado = f.datos.get("redes/_estado");
  assert.equal(estado.ok, true);
  assert.equal(estado.enCarpeta, 3);
  assert.deepEqual(estado.ignorados.map((i) => i.nombre), ["foto sin fecha.jpg", "2026-12-10 12-00 notas.pdf"]);
});

test("Redes: el documento _estado no rompe los avisos de las publicaciones", async () => {
  f.personaConAvisos(ADMIN);
  f.guardar("redes/_estado", { ok: true });
  global.fetch = async () => respuesta(200, { files: [] });
  await funciones.revisarRedes.run({});
  assert.equal(f.avisos.length, 0);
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
