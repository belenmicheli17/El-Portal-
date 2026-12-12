// Pruebas de los mails del Portal (api/_mailsPortal.js y api/_mailHtml.js).
// Arman cada mail con datos de ejemplo y revisan que no quede nada sin reemplazar,
// que tengan el diseño único y su versión de texto simple. No mandan nada.
// Para correrlas: en la carpeta del proyecto escribir  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  mailBienvenida, mailAprobacion, mailRechazo, mailTeFaltaPoco, mailRecuperarClave,
  mailPerfilIncompleto, mailAvisoOferta, mailAprobacionEstudiante, mailTeFaltaPocoEstudiante
} from '../api/_mailsPortal.js';
import { armarMailPerfilListo } from '../api/_mailPerfilListo.js';

const SITIO = 'https://www.portalveterinario.ar';

// Cada mail del Portal, con datos de ejemplo
const MAILS = {
  'bienvenida profesional': mailBienvenida({ nombre: 'Lucía Fernández', rol: 'profesional' }),
  'bienvenida clínica': mailBienvenida({ nombre: '', rol: 'clinica' }),
  'aprobación profesional': mailAprobacion({ nombre: 'Mercedes', rol: 'profesional' }),
  'aprobación clínica': mailAprobacion({ nombre: 'Clínica Sur', rol: 'clinica' }),
  rechazo: mailRechazo({ nombre: 'Juan', motivo: 'La foto de la matrícula <no> se lee.\nMandala de nuevo.' }),
  'te falta poco': mailTeFaltaPoco({ rol: 'clinica', link: `${SITIO}/onboarding-clinica?volvio=mail-te-falta-poco` }),
  'recuperar clave': mailRecuperarClave({ link: `${SITIO}/restablecer-clave?mode=resetPassword&oobCode=ABC123` }),
  'perfil incompleto': mailPerfilIncompleto({
    saludo: 'Hola Ana', porcentaje: '35', faltantes: 'foto, servicios', linkEditor: `${SITIO}/ecosistema`,
    linkPagina: `${SITIO}/profesional/ana-perez`, consejo: 'Copiá este link y ponelo en la bio de tu Instagram.'
  }),
  'aviso de oferta': mailAvisoOferta({
    nombre: 'Pablo', puesto: 'Cirugía · Clínica', clinica: 'Clínica Sur', zona: 'San Martín · Neuquén',
    jornada: 'Mañana', linkOferta: `${SITIO}/bolsa-de-trabajo?oferta=of1`, linkBaja: `${SITIO}/api/baja-avisos?u=u1&t=firma`
  }),
  'aprobación estudiante': { asunto: '¡Tu cuenta de estudiante está verificada!', ...mailAprobacionEstudiante('Sofía') },
  'te falta poco estudiante': { asunto: 'Te falta poco para terminar tu perfil de estudiante', ...mailTeFaltaPocoEstudiante('Sofía') },
  'perfil listo': armarMailPerfilListo({ esClinica: false, nombre: 'Lucía Fernández', slug: 'lucia-fernandez' }),
  'perfil listo clínica': armarMailPerfilListo({ esClinica: true, nombre: 'Clínica Sur', slug: 'clinica-sur', placeId: 'abc' })
};

for (const [nombre, mail] of Object.entries(MAILS)) {
  test(`Mail «${nombre}»: completo, sin datos sin reemplazar y con el diseño único`, () => {
    assert.ok(mail.asunto && mail.asunto.length > 5, 'falta el asunto');
    // Nada de plantillas de Brevo ni huecos sin llenar
    for (const resto of ['{{', '}}', 'params.', 'templateId', 'undefined', 'null', 'NaN', '[object']) {
      assert.ok(!mail.html.includes(resto), `el HTML tiene «${resto}»`);
      assert.ok(!mail.texto.includes(resto), `el texto tiene «${resto}»`);
    }
    // Diseño «Estilo A»: logo, caja de 600, firma y pie
    assert.match(mail.html, /Portal Veterinario<span style="color:#2D6A6A;">\.<\/span>/);
    assert.match(mail.html, /width="600"[^>]*style="width:600px;max-width:100%;"/);
    // Sin emojis (el sitio no los usa)
    assert.ok(!/\p{Extended_Pictographic}/u.test(mail.html), 'el mail tiene emojis');
    assert.match(mail.html, /Belén, de Portal Veterinario/);
    assert.match(mail.html, /La red profesional exclusiva para medicina veterinaria\./);
    assert.ok(!/<script|<img/i.test(mail.html), 'no tiene que tener scripts ni imágenes');
    // Versión de texto simple: sin etiquetas
    assert.ok(mail.texto.length > 40);
    assert.ok(!/<\/?(p|a|br|span|strong|div|table|td|tr|h1)\b/i.test(mail.texto), 'el texto simple tiene etiquetas HTML');
  });
}

test('Los datos de cada mail llegan bien (links, motivo, oferta)', () => {
  assert.match(MAILS['te falta poco'].html, /onboarding-clinica\?volvio=mail-te-falta-poco/);
  assert.match(MAILS['te falta poco'].texto, /volvio=mail-te-falta-poco/);
  assert.match(MAILS['recuperar clave'].html, /oobCode=ABC123/);
  // El motivo del rechazo se muestra, pero sin dejar pasar etiquetas
  assert.match(MAILS.rechazo.html, /&lt;no&gt; se lee\.<br>Mandala de nuevo\./);
  assert.match(MAILS.rechazo.texto, /<no> se lee\./);
  assert.match(MAILS['perfil incompleto'].asunto, /35%/);
  assert.match(MAILS['perfil incompleto'].html, /foto, servicios/);
  assert.match(MAILS['aviso de oferta'].html, /baja-avisos\?u=u1&t=firma/);
  assert.match(MAILS['aviso de oferta'].html, /Clínica Sur/);
  assert.match(MAILS['aprobación profesional'].html, /Hola Mercedes,/);
  assert.match(MAILS['bienvenida clínica'].html, /onboarding-clinica/);
  // Sin nombre (o con el "colega" de relleno) saluda sin nombre
  assert.match(mailBienvenida({ nombre: 'colega' }).html, />Hola,</);
});

test('Ningún archivo de api/ usa plantillas de Brevo (templateId)', () => {
  const carpeta = new URL('../api/', import.meta.url);
  for (const archivo of readdirSync(carpeta).filter((a) => a.endsWith('.js'))) {
    const codigo = readFileSync(new URL(archivo, carpeta), 'utf8');
    assert.ok(!/templateId/.test(codigo), `${archivo} todavía usa templateId`);
  }
});
