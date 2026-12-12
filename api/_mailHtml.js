// Diseño único de todos los mails del Portal («Estilo A»): fondo gris verdoso, logo de texto arriba,
// caja blanca con título, texto, botón ancho, firma de Belén y pie. Brevo los manda igual; esto es solo el HTML.
// Está hecho "a la antigua" (tablas y estilos dentro de cada etiqueta) porque Gmail y Outlook
// ignoran casi todo lo moderno. Sin imágenes ni JavaScript: se ve igual aunque bloqueen las imágenes.
// Empieza con "_" para que Vercel no lo publique como una función aparte.

export const escaparHtml = (t) => String(t || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const SITIO = 'https://www.portalveterinario.ar';
export const REMITENTE = { name: 'Portal Veterinario', email: 'hola@portalveterinario.ar' };

// Letras: Montserrat e Inter si la casilla las tiene (Apple Mail, celulares); si no, Arial
const TITULAR = "Montserrat,'Helvetica Neue',Arial,sans-serif";
const CUERPO = "Inter,'Helvetica Neue',Arial,sans-serif";

// Caja gris suave para destacar datos dentro del texto (un link, el motivo de un rechazo, los datos de una oferta)
export const cajaDestacada = (contenido) =>
  `<span style="display:block;margin-top:10px;background:#F4F7F7;border:1px solid #E3ECEC;border-radius:12px;padding:14px 16px;color:#1A3D3D;">${contenido}</span>`;

// Pasa el HTML de un párrafo a texto simple (para la versión sin diseño del mail)
export function aTextoPlano(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<span [^>]*display:block[^>]*>/gi, '\n')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, link, texto) => {
      const limpio = texto.replace(/<[^>]+>/g, '').trim();
      return limpio && !link.includes(limpio.replace(/\s/g, '')) ? `${limpio} (${link})` : link;
    })
    .replace(/<\/(p|div|span|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Botón ancho (hecho con una tabla para que Outlook lo respete)
function botonHtml(texto, enlace, secundario = false) {
  const fondo = secundario ? '#FFFFFF' : '#2D6A6A';
  const color = secundario ? '#2D6A6A' : '#FFFFFF';
  const borde = secundario ? 'border:2px solid #2D6A6A;' : '';
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:${secundario ? '12px' : '0'};">
            <tr><td align="center" bgcolor="${fondo}" style="background:${fondo};border-radius:14px;${borde}">
              <a href="${enlace}" target="_blank" style="display:block;padding:${secundario ? '16px' : '18px'} 24px;font-family:${TITULAR};font-weight:700;font-size:17px;line-height:1.3;color:${color};text-decoration:none;border-radius:14px;">${escaparHtml(texto)}</a>
            </td></tr>
          </table>`;
}

/**
 * Arma un mail completo con el diseño del Portal.
 * - titulo: el título grande (texto simple).
 * - parrafos: lista de párrafos (pueden traer HTML simple: <strong>, <a>, <br>). Lo que venga de la persona, escapado antes.
 * - icono (opcional): un emoji que va en el cuadradito verde de arriba.
 * - boton / enlace: el botón principal. botonSecundario / enlaceSecundario (opcionales): uno con borde, abajo.
 * - posdata (opcional): aclaración en letra más chica, debajo del botón.
 * - firma: «¿Dudas? Respondé este mail…» (true por defecto).
 * - preaviso (opcional): la línea que muestran Gmail y el celu al lado del asunto.
 * Devuelve { html, texto }: el texto es la versión sin diseño (la usan algunas casillas y ayuda a no caer en spam).
 */
export function armarMail({ titulo, parrafos = [], icono = '', boton = '', enlace = '', botonSecundario = '', enlaceSecundario = '', posdata = '', firma = true, preaviso = '' }) {
  const html = `<!DOCTYPE html>
<html lang="es" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<title>${escaparHtml(titulo)}</title>
<style>
  /* En el celu la caja usa todo el ancho y tiene menos margen (Gmail y Apple Mail lo respetan) */
  @media only screen and (max-width:620px) {
    .pv-exterior { padding:24px 10px !important; }
    .pv-caja { padding:30px 22px !important; }
    .pv-titulo { font-size:23px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:#F4F7F7;-webkit-text-size-adjust:100%;">
  ${preaviso ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F4F7F7;font-size:1px;line-height:1px;">${escaparHtml(preaviso)}</div>` : ''}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F4F7F7" style="background:#F4F7F7;">
    <tr><td align="center" class="pv-exterior" style="padding:40px 16px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
        <!-- Logo de texto -->
        <tr><td align="center" style="padding:0 0 24px 0;font-family:${TITULAR};font-weight:800;font-size:24px;letter-spacing:-0.5px;color:#1A3D3D;">
          Portal Veterinario<span style="color:#2D6A6A;">.</span>
        </td></tr>
        <!-- Franja suave arriba de la caja (reemplaza las burbujas difuminadas, que los mails no muestran) -->
        <tr><td style="height:6px;line-height:6px;font-size:0;background:#CFE9E5;border-radius:24px 24px 0 0;">&nbsp;</td></tr>
        <!-- Caja blanca -->
        <tr><td class="pv-caja" bgcolor="#FFFFFF" style="background:#FFFFFF;border-radius:0 0 24px 24px;padding:40px 44px;font-family:${CUERPO};">
          ${icono ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:20px;"><tr><td align="center" valign="middle" width="56" height="56" bgcolor="#E6F4F2" style="width:56px;height:56px;background:#E6F4F2;border-radius:16px;font-size:28px;line-height:56px;text-align:center;">${icono}</td></tr></table>` : ''}
          <h1 class="pv-titulo" style="margin:0 0 16px 0;font-family:${TITULAR};font-weight:800;font-size:26px;line-height:1.25;color:#1A3D3D;">${escaparHtml(titulo)}</h1>
          ${parrafos.map((p, i) => `<p style="margin:0 0 ${i === parrafos.length - 1 && boton ? '28px' : '14px'} 0;font-family:${CUERPO};font-size:17px;line-height:1.6;color:#2F3E3E;">${p}</p>`).join('\n          ')}
          ${boton && enlace ? botonHtml(boton, enlace) : ''}
          ${botonSecundario && enlaceSecundario ? botonHtml(botonSecundario, enlaceSecundario, true) : ''}
          ${posdata ? `<p style="margin:24px 0 0 0;font-family:${CUERPO};font-size:15px;line-height:1.6;color:#4A5757;">${posdata}</p>` : ''}
          ${firma ? `<p style="margin:24px 0 0 0;font-family:${CUERPO};font-size:15px;line-height:1.6;color:#4A5757;">¿Dudas? Respondé este mail y te contestamos.<br>Belén, de Portal Veterinario</p>` : ''}
        </td></tr>
        <!-- Pie -->
        <tr><td align="center" style="padding:24px 12px 0 12px;font-family:${CUERPO};font-size:13px;line-height:1.6;color:#6B7A7A;">
          La red profesional exclusiva para medicina veterinaria.<br>
          <a href="${SITIO}" target="_blank" style="color:#6B7A7A;text-decoration:underline;">portalveterinario.ar</a> · <a href="https://www.instagram.com/portalveterinario.ar" target="_blank" style="color:#6B7A7A;text-decoration:underline;">Instagram</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const texto = [
    titulo,
    ...parrafos.map(aTextoPlano),
    boton && enlace ? `${boton}: ${enlace}` : '',
    botonSecundario && enlaceSecundario ? `${botonSecundario}: ${enlaceSecundario}` : '',
    aTextoPlano(posdata),
    firma ? '¿Dudas? Respondé este mail y te contestamos.\nBelén, de Portal Veterinario' : '',
    `Portal Veterinario · La red profesional exclusiva para medicina veterinaria.\n${SITIO}`
  ].filter(Boolean).join('\n\n');

  return { html, texto };
}

// Versión de antes (solo el HTML), para los que ya la usaban
export const armarMailHtml = (datos) => armarMail(datos).html;
