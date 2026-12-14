// Pruebas de los avisos de la Bolsa y del ingreso con Google.
// Corren sobre una Firebase de mentira: no tocan la base real ni mandan avisos de verdad.
// Para correrlas: entrar a la carpeta functions y escribir  npm test
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const f = require("./firebase-de-mentira");
const funciones = require("../index.js");

const ADMIN = "JDiu4lkVyJXeoyZ3eAxuBfvc5bZ2";
const avisosDe = (uid) => f.avisos.filter((a) => a.tokens.includes(`token-${uid}`));

const OFERTA = {
  estado: "activo", rol: "veterinario", areas: ["Cirugía"], provincia: "Neuquén",
  creadorId: "clinica1", clinicaNombre: "Clínica Sur", puestoTexto: "Cirujano/a", localidad: "San Martín",
};

beforeEach(() => {
  f.limpiar();
  f.personaConAvisos(ADMIN);
});

// ---------- 1. Oferta nueva ----------
test("1. Oferta nueva: avisa al que coincide en área y provincia, y a la admin", async () => {
  f.personaConAvisos("coincide");
  f.guardar("profesionales/coincide", { provincia: "Neuquén", especialidad: "Cirugía" });
  f.personaConAvisos("otraArea");
  f.guardar("profesionales/otraArea", { provincia: "Neuquén", especialidad: "Dermatología" });
  f.personaConAvisos("otraProvincia");
  f.guardar("profesionales/otraProvincia", { provincia: "Córdoba", especialidad: "Cirugía" });
  f.personaConAvisos("apagado", { avisosBolsa: false });
  f.guardar("profesionales/apagado", { provincia: "Neuquén", especialidad: "Cirugía" });

  await funciones.avisarNuevaOferta.run(f.cambio(null, OFERTA, { id: "of1" }));

  assert.equal(avisosDe("coincide").length, 1);
  assert.match(avisosDe("coincide")[0].link, /\/bolsa-de-trabajo\/oferta\/of1\?desde=aviso$/);
  assert.equal(avisosDe("otraArea").length, 0);
  assert.equal(avisosDe("otraProvincia").length, 0);
  assert.equal(avisosDe("apagado").length, 0);
  assert.equal(avisosDe(ADMIN).length, 1);
});

test("1. Oferta: editarla después de publicada no vuelve a avisar", async () => {
  f.personaConAvisos("coincide");
  f.guardar("profesionales/coincide", { provincia: "Neuquén", especialidad: "Cirugía" });
  await funciones.avisarNuevaOferta.run(f.cambio(OFERTA, { ...OFERTA, puestoTexto: "Otro" }, { id: "of1" }));
  assert.equal(f.avisos.length, 0);
});

// ---------- 2. Postulación nueva ----------
test("2. Postulación nueva: avisa a quien publicó la búsqueda", async () => {
  f.personaConAvisos("clinica1");
  f.guardar("ofertasEmpleo/of1", OFERTA);
  await funciones.avisarNuevaPostulacion.run(f.cambio(null, { ofertaId: "of1", postulanteId: "vet1", estado: "nueva" }, { id: "of1_vet1" }));
  assert.equal(avisosDe("clinica1").length, 1);
  assert.match(avisosDe("clinica1")[0].link, /\/postulacion\/of1_vet1\?desde=aviso$/);
});

// ---------- 3. Vieron tu postulación ----------
const POST = { ofertaId: "of1", postulanteId: "vet1", puesto: "Cirujano/a", clinicaNombre: "Clínica Sur", estado: "nueva" };

test("3. De «Nueva» a «Me interesa»: avisa a quien se postuló", async () => {
  f.personaConAvisos("vet1");
  await funciones.avisarPostulacionVista.run(f.cambio(POST, { ...POST, estado: "interesa" }, { id: "of1_vet1" }));
  assert.equal(avisosDe("vet1").length, 1);
  assert.equal(avisosDe("vet1")[0].titulo, "Vieron tu postulación 👀");
});

test("3. De «Nueva» a «Descartada»: también avisa (sin decir cuál)", async () => {
  f.personaConAvisos("vet1");
  await funciones.avisarPostulacionVista.run(f.cambio(POST, { ...POST, estado: "descartada" }, { id: "of1_vet1" }));
  assert.equal(avisosDe("vet1").length, 1);
  assert.doesNotMatch(avisosDe("vet1")[0].cuerpo, /descart/i);
});

test("3. Cambios posteriores (Me interesa → Descartada → Nueva) no avisan de nuevo", async () => {
  f.personaConAvisos("vet1");
  await funciones.avisarPostulacionVista.run(f.cambio({ ...POST, estado: "interesa" }, { ...POST, estado: "descartada" }, { id: "of1_vet1" }));
  await funciones.avisarPostulacionVista.run(f.cambio({ ...POST, estado: "descartada" }, { ...POST, estado: "nueva" }, { id: "of1_vet1" }));
  assert.equal(f.avisos.length, 0);
});

test("3. Una postulación recién creada no avisa «vieron»", async () => {
  f.personaConAvisos("vet1");
  await funciones.avisarPostulacionVista.run(f.cambio(null, POST, { id: "of1_vet1" }));
  assert.equal(f.avisos.length, 0);
});

test("3. Con los avisos de la Bolsa apagados, no avisa", async () => {
  f.personaConAvisos("vet1", { avisosBolsa: false });
  await funciones.avisarPostulacionVista.run(f.cambio(POST, { ...POST, estado: "interesa" }, { id: "of1_vet1" }));
  assert.equal(f.avisos.length, 0);
});

// ---------- 3. Búsqueda cerrada ----------
test("3. Borrar la búsqueda: avisa a todos los que se postularon (y a nadie más)", async () => {
  f.personaConAvisos("vet1");
  f.personaConAvisos("vet2");
  f.personaConAvisos("vet3", { avisosBolsa: false });
  f.personaConAvisos("deOtraOferta");
  f.guardar("postulaciones/of1_vet1", { ...POST, postulanteId: "vet1" });
  f.guardar("postulaciones/of1_vet2", { ...POST, postulanteId: "vet2", estado: "descartada" });
  f.guardar("postulaciones/of1_vet3", { ...POST, postulanteId: "vet3" });
  f.guardar("postulaciones/of9_deOtraOferta", { ...POST, ofertaId: "of9", postulanteId: "deOtraOferta" });

  await funciones.avisarOfertaCerrada.run(f.unDoc(OFERTA, { id: "of1" }));

  assert.equal(avisosDe("vet1").length, 1);
  assert.equal(avisosDe("vet2").length, 1);
  assert.equal(avisosDe("vet3").length, 0);
  assert.equal(avisosDe("deOtraOferta").length, 0);
  assert.match(avisosDe("vet1")[0].link, /\/bolsa-de-trabajo\?desde=aviso$/);
});

test("3. Borrar una búsqueda sin postulantes no rompe nada", async () => {
  await funciones.avisarOfertaCerrada.run(f.unDoc(OFERTA, { id: "of1" }));
  assert.equal(f.avisos.length, 0);
});

// ---------- 4. Lista de espera de proveedores ----------
test("4. Proveedor nuevo en la lista de espera: avisa a la admin con link a la lista en Gestión de usuarios", async () => {
  await funciones.avisarListaEsperaProveedores.run(f.unDoc({ lugar: "lista-espera-proveedores", detalle: "Laboratorio Andes · Laboratorio · mail@x.com" }, { id: "r1" }));
  assert.equal(avisosDe(ADMIN).length, 1);
  assert.match(avisosDe(ADMIN)[0].cuerpo, /^Laboratorio Andes se anotó/);
  assert.match(avisosDe(ADMIN)[0].link, /\/admin\/usuarios\?ver=lista-espera$/);
});

test("4. Otros avisos del panel (sugerencias, errores) no mandan el aviso de proveedores", async () => {
  await funciones.avisarListaEsperaProveedores.run(f.unDoc({ lugar: "sugerencia", detalle: "Hola" }, { id: "r2" }));
  await funciones.avisarListaEsperaProveedores.run(f.unDoc({ lugar: "login", detalle: "error" }, { id: "r3" }));
  assert.equal(f.avisos.length, 0);
});

// ---------- 5. Banner «Desactivar avisos» ----------
test("5. Los avisos a usuarios llevan ?desde=aviso (para mostrar el banner); los de la admin no", async () => {
  f.personaConAvisos("coincide");
  f.guardar("profesionales/coincide", { provincia: "Neuquén", especialidad: "Cirugía" });
  await funciones.avisarNuevaOferta.run(f.cambio(null, OFERTA, { id: "of1" }));
  assert.match(avisosDe("coincide")[0].link, /\?desde=aviso$/);
  assert.doesNotMatch(avisosDe(ADMIN)[0].link, /desde=aviso/);
});

test("5. Quien tocó «Desactivar» (avisosDesactivados) no recibe más avisos", async () => {
  f.personaConAvisos("coincide", { avisosDesactivados: true });
  f.guardar("profesionales/coincide", { provincia: "Neuquén", especialidad: "Cirugía" });
  f.personaConAvisos("clinica1", { avisosDesactivados: true });
  f.guardar("ofertasEmpleo/of1", OFERTA);
  f.personaConAvisos("vet1", { avisosDesactivados: true });

  await funciones.avisarNuevaOferta.run(f.cambio(null, OFERTA, { id: "of1" }));
  await funciones.avisarNuevaPostulacion.run(f.cambio(null, { ofertaId: "of1", postulanteId: "vet1", estado: "nueva" }, { id: "of1_vet1" }));
  await funciones.avisarPostulacionVista.run(f.cambio(POST, { ...POST, estado: "interesa" }, { id: "of1_vet1" }));
  await funciones.avisarCuentaVerificada.run(f.cambio({ estado: "pendiente" }, { estado: "verificado" }, { uid: "vet1" }));

  assert.equal(avisosDe("coincide").length, 0);
  assert.equal(avisosDe("clinica1").length, 0);
  assert.equal(avisosDe("vet1").length, 0);
  // A la admin le sigue llegando el suyo
  assert.equal(avisosDe(ADMIN).length, 1);
});

test("5. Cuenta verificada: el aviso lleva ?desde=aviso", async () => {
  f.personaConAvisos("vet1", { rol: "profesional" });
  await funciones.avisarCuentaVerificada.run(f.cambio({ estado: "pendiente" }, { estado: "verificado" }, { uid: "vet1" }));
  assert.match(avisosDe("vet1")[0].link, /\/editor-profesional\?desde=aviso$/);
});

// ---------- Ingreso con Google (revisarMailGoogle) ----------
const recien = () => ({ creationTime: new Date().toUTCString() });
const cuentaGoogle = (uid, email, conEmailArriba = true) => ({
  uid, email: conEmailArriba ? email : undefined, metadata: recien(),
  providerData: [{ providerId: "google.com", email }],
});

test("Google con un mail que ya tiene contraseña: avisa y borra SOLO la cuenta de Google nueva", async () => {
  f.cuentas.set("vieja", { uid: "vieja", email: "ana@mail.com", metadata: recien(), providerData: [{ providerId: "password", email: "ana@mail.com" }] });
  f.cuentas.set("nueva", cuentaGoogle("nueva", "ana@mail.com"));
  const r = await funciones.revisarMailGoogle.run({ auth: { uid: "nueva" }, data: {} });
  assert.deepEqual(r, { yaRegistrado: true, borrada: true });
  assert.deepEqual(f.borradas, ["nueva"]);
  assert.ok(f.cuentas.has("vieja"));
});

test("Google con mail vacío arriba (solo en el proveedor): igual lo detecta (PV-053)", async () => {
  f.cuentas.set("vieja", { uid: "vieja", email: "ana@mail.com", metadata: recien(), providerData: [{ providerId: "password", email: "ana@mail.com" }] });
  f.cuentas.set("nueva", cuentaGoogle("nueva", "ana@mail.com", false));
  const r = await funciones.revisarMailGoogle.run({ auth: { uid: "nueva" }, data: {} });
  assert.deepEqual(r, { yaRegistrado: true, borrada: true });
  assert.ok(f.cuentas.has("vieja"));
});

test("Google con un mail que ya tiene datos en el Portal (sin contraseña): avisa", async () => {
  f.guardar("usuarios/viejaGoogle", { email: "ana@mail.com" });
  f.cuentas.set("nueva", cuentaGoogle("nueva", "ana@mail.com", false));
  const r = await funciones.revisarMailGoogle.run({ auth: { uid: "nueva" }, data: {} });
  assert.equal(r.yaRegistrado, true);
});

test("Google con un mail nuevo: entra normal y no se borra nada", async () => {
  f.cuentas.set("nueva", cuentaGoogle("nueva", "nuevo@mail.com"));
  const r = await funciones.revisarMailGoogle.run({ auth: { uid: "nueva" }, data: {} });
  assert.deepEqual(r, { yaRegistrado: false });
  assert.equal(f.borradas.length, 0);
});

test("Google con un mail que ya había entrado con Google (mismo uid): entra normal", async () => {
  f.cuentas.set("yo", cuentaGoogle("yo", "ana@mail.com"));
  f.guardar("usuarios/yo", { email: "ana@mail.com" });
  const r = await funciones.revisarMailGoogle.run({ auth: { uid: "yo" }, data: {} });
  assert.deepEqual(r, { yaRegistrado: false });
  assert.equal(f.borradas.length, 0);
});

test("Nunca borra la cuenta de la admin ni una cuenta vieja", async () => {
  f.cuentas.set("vieja", { uid: "vieja", email: "ana@mail.com", metadata: recien(), providerData: [{ providerId: "password", email: "ana@mail.com" }] });
  f.cuentas.set("googleVieja", { ...cuentaGoogle("googleVieja", "ana@mail.com"), metadata: { creationTime: new Date(Date.now() - 86400000).toUTCString() } });
  const r = await funciones.revisarMailGoogle.run({ auth: { uid: "googleVieja" }, data: {} });
  assert.deepEqual(r, { yaRegistrado: true, borrada: false });
  assert.equal(f.borradas.length, 0);
});

// ---------- Estudiantes: ofertas para estudiantes, filtradas solo por provincia ----------
test("Oferta para estudiantes: avisa a los estudiantes de la provincia con avisos activos", async () => {
  const OFERTA_ESTUDIANTES = { ...OFERTA, rol: "asistente", areas: [], puestoTexto: "Asistente de guardia" };
  f.personaConAvisos("alumnoNeuquen");
  f.guardar("alumnos/alumnoNeuquen", { provincia: "Neuquén", visible: true });
  f.personaConAvisos("alumnoCordoba");
  f.guardar("alumnos/alumnoCordoba", { provincia: "Córdoba", visible: true });
  f.personaConAvisos("alumnoApagado", { avisosBolsa: false });
  f.guardar("alumnos/alumnoApagado", { provincia: "Neuquén", visible: true });
  f.personaConAvisos("alumnoOculto");
  f.guardar("alumnos/alumnoOculto", { provincia: "Neuquén", visible: false });
  f.personaConAvisos("alumnoPendiente", { estado: "pendiente" });
  f.guardar("alumnos/alumnoPendiente", { provincia: "Neuquén", visible: true });
  // Un profesional de la misma provincia no recibe ofertas para estudiantes
  f.personaConAvisos("pro");
  f.guardar("profesionales/pro", { provincia: "Neuquén", especialidad: "Cirugía" });

  await funciones.avisarNuevaOferta.run(f.cambio(null, OFERTA_ESTUDIANTES, { id: "of2" }));

  assert.equal(avisosDe("alumnoNeuquen").length, 1);
  assert.match(avisosDe("alumnoNeuquen")[0].link, /oferta\/of2(\?|$)/);
  assert.equal(avisosDe("alumnoCordoba").length, 0);
  assert.equal(avisosDe("alumnoApagado").length, 0);
  assert.equal(avisosDe("alumnoOculto").length, 0);
  assert.equal(avisosDe("alumnoPendiente").length, 0);
  assert.equal(avisosDe("pro").length, 0);
});

test("Oferta para profesionales: no les llega a los estudiantes", async () => {
  f.personaConAvisos("alumnoNeuquen");
  f.guardar("alumnos/alumnoNeuquen", { provincia: "Neuquén", visible: true });
  await funciones.avisarNuevaOferta.run(f.cambio(null, OFERTA, { id: "of1" }));
  assert.equal(avisosDe("alumnoNeuquen").length, 0);
});
