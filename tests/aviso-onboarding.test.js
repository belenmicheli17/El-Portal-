// Pruebas del aviso push «Te falta poco» de los 4 días (api/_avisoOnboarding.js).
// Corren con una base y una mensajería de mentira: no tocan la base real ni mandan avisos de verdad.
// Para correrlas: en la carpeta del proyecto escribir  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correspondeAviso, mandarAvisoOnboarding, linkDelAviso, TITULO_AVISO } from '../api/_avisoOnboarding.js';

const DIA = 24 * 60 * 60 * 1000;
const AHORA = Date.parse('2026-12-10T13:00:00Z');
const haceDias = (n) => new Date(AHORA - n * DIA).toISOString();
const base = (extra = {}) => ({ rol: 'profesional', onboardingCompleto: false, fechaRegistro: haceDias(4), ...extra });

// ---------- ¿A quién le corresponde? ----------
test('Le toca a quien se registró hace 4 días y no terminó el alta', () => {
  assert.equal(correspondeAviso(base(), AHORA), true);
  assert.equal(correspondeAviso(base({ rol: 'clinica', fechaRegistro: haceDias(10) }), AHORA), true);
  assert.equal(correspondeAviso(base({ rol: 'alumnx', fechaRegistro: haceDias(30) }), AHORA), true);
});

test('No le toca: menos de 4 días, más de 30, alta terminada o ya avisado', () => {
  assert.equal(correspondeAviso(base({ fechaRegistro: haceDias(3) }), AHORA), false);
  assert.equal(correspondeAviso(base({ fechaRegistro: haceDias(31) }), AHORA), false);
  assert.equal(correspondeAviso(base({ onboardingCompleto: true }), AHORA), false);
  assert.equal(correspondeAviso(base({ avisoRecordatorioEnviado: true }), AHORA), false);
});

test('No le toca: avisos desactivados, cuenta de prueba, proveedor o sin fecha', () => {
  assert.equal(correspondeAviso(base({ avisosDesactivados: true }), AHORA), false);
  assert.equal(correspondeAviso(base({ esPrueba: true }), AHORA), false);
  assert.equal(correspondeAviso(base({ rol: 'proveedor' }), AHORA), false);
  assert.equal(correspondeAviso(base({ fechaRegistro: undefined }), AHORA), false);
});

test('El link lleva al cuestionario de cada tipo, con la marca del banner', () => {
  assert.equal(linkDelAviso('profesional'), 'https://www.portalveterinario.ar/onboarding?desde=aviso&volvio=aviso-4-dias');
  assert.equal(linkDelAviso('clinica'), 'https://www.portalveterinario.ar/onboarding-clinica?desde=aviso&volvio=aviso-4-dias');
  assert.equal(linkDelAviso('alumnx'), 'https://www.portalveterinario.ar/onboarding-alumnx?desde=aviso&volvio=aviso-4-dias');
});

// ---------- Envío (con base de mentira) ----------
function armarMentira({ tokens = [], fallan = [] } = {}) {
  const borrados = [];
  const enviados = [];
  const marcas = [];
  const db = {
    collection: () => ({ get: async () => ({ docs: tokens.map((t) => ({ data: () => ({ token: t }) })) }) }),
    doc: (ruta) => ({ delete: async () => { borrados.push(ruta); } })
  };
  const mensajeria = {
    sendEachForMulticast: async (mensaje) => {
      enviados.push(mensaje);
      const responses = mensaje.tokens.map((t) => (fallan.includes(t)
        ? { success: false, error: { code: 'messaging/registration-token-not-registered' } }
        : { success: true }));
      return { successCount: responses.filter((r) => r.success).length, responses };
    }
  };
  const documento = (usuario) => ({ id: 'u1', data: () => usuario, ref: { update: async (d) => { marcas.push(d); } } });
  return { db, mensajeria, documento, borrados, enviados, marcas };
}

test('Con avisos activados: manda uno solo, al cuestionario, y deja la marca', async () => {
  const m = armarMentira({ tokens: ['t1', 't2'] });
  const r = await mandarAvisoOnboarding(m.db, m.mensajeria, m.documento(base({ rol: 'clinica' })));
  assert.equal(r, 'enviado');
  assert.equal(m.enviados.length, 1);
  assert.deepEqual(m.enviados[0].tokens, ['t1', 't2']);
  assert.equal(m.enviados[0].notification.title, TITULO_AVISO);
  assert.equal(m.enviados[0].webpush.fcmOptions.link, 'https://www.portalveterinario.ar/onboarding-clinica?desde=aviso&volvio=aviso-4-dias');
  assert.equal(m.marcas.length, 1);
  assert.equal(m.marcas[0].avisoRecordatorioEnviado, true);
  // La marca hace que al día siguiente ya no le corresponda
  assert.equal(correspondeAviso(base({ ...m.marcas[0] }), AHORA), false);
});

test('Sin dispositivos: no manda ni marca (si los activa después, le llega)', async () => {
  const m = armarMentira({ tokens: [] });
  const r = await mandarAvisoOnboarding(m.db, m.mensajeria, m.documento(base()));
  assert.equal(r, 'sin-dispositivos');
  assert.equal(m.enviados.length, 0);
  assert.equal(m.marcas.length, 0);
});

test('Si todos los dispositivos ya no existen: los borra y no marca', async () => {
  const m = armarMentira({ tokens: ['viejo'], fallan: ['viejo'] });
  const r = await mandarAvisoOnboarding(m.db, m.mensajeria, m.documento(base()));
  assert.equal(r, 'fallo');
  assert.deepEqual(m.borrados, ['usuarios/u1/dispositivosPush/viejo']);
  assert.equal(m.marcas.length, 0);
});
