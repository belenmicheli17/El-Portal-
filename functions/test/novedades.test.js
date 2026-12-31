// Pruebas del aviso de novedades (Firebase de mentira: no manda nada de verdad)
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const f = require("./firebase-de-mentira");
const funciones = require("../index.js");

const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
const NOVEDAD = { id: "n1", fecha: hoy, aviso: "Ya está el recetario.", link: "/bolsa" };
const publicar = (lista) => { global.fetch = async () => ({ ok: true, json: async () => lista }); };

beforeEach(() => f.limpiar());

test("Novedad: llega a cuentas y visitantes, sin repetir celular y respetando «Desactivar»", async () => {
  f.personaConAvisos("con-cuenta");
  f.personaConAvisos("apagada", { avisosDesactivados: true });
  f.guardar("avisosVisitantes/token-visita", { token: "token-visita" });
  f.guardar("avisosVisitantes/token-con-cuenta", { token: "token-con-cuenta" });
  f.guardar("avisosVisitantes/token-apagada", { token: "token-apagada" });
  publicar([NOVEDAD]);
  await funciones.avisarNovedades.run({});
  assert.equal(f.avisos.length, 1);
  assert.deepEqual([...f.avisos[0].tokens].sort(), ["token-con-cuenta", "token-visita"]);
  assert.match(f.avisos[0].link, /\/bolsa\?desde=aviso$/);
});

test("Novedad: la segunda vez no se manda de nuevo", async () => {
  f.personaConAvisos("con-cuenta");
  publicar([NOVEDAD]);
  await funciones.avisarNovedades.run({});
  await funciones.avisarNovedades.run({});
  assert.equal(f.avisos.length, 1);
});

test("Novedad: los ejemplos y las viejas no avisan", async () => {
  f.personaConAvisos("con-cuenta");
  publicar([{ ...NOVEDAD, ejemplo: true }, { ...NOVEDAD, id: "vieja", fecha: "2020-01-01" }]);
  await funciones.avisarNovedades.run({});
  assert.equal(f.avisos.length, 0);
});
