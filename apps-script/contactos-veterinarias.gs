// Contactos del día (panel admin del Portal).
// Pegar en el Sheet "Proveedores para la Cartilla – contactos" > Extensiones > Apps Script.
// Lee la pestaña "Veterinarias" (Nombre | Check | Contacto | Provincia) y usa la columna E ("Enviado el")
// para saber cuántas se mandaron hoy. El texto sale de la pestaña "Mensaje veterinarias" (celda A2).

const CLAVE = 'CAMBIAR-POR-UNA-CLAVE-LARGA'; // la misma que va en VITE_CONTACTOS_CLAVE
const HOJA = 'Veterinarias';
const HOJA_MENSAJE = 'Mensaje veterinarias';
const POR_DIA = 25;
const ZONA = 'America/Argentina/Buenos_Aires';

function hoyTexto() { return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd'); }
function responder(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Saca el link de la celda de Contacto: texto con link, fórmula HYPERLINK o número suelto
function leerContacto(texto, formula, rich) {
  let link = '';
  const url = rich && rich.getLinkUrl();
  if (url) link = url;
  else if (formula) { const m = formula.match(/"(https?:[^"]+)"/); if (m) link = m[1]; }
  else if (/^https?:/i.test(String(texto))) link = String(texto);
  let tel = '';
  const deLink = link.match(/wa\.me\/(\d+)|phone=(\d+)/);
  if (deLink) tel = deLink[1] || deLink[2];
  else if (!link) { const d = String(texto).replace(/\D/g, ''); if (d.length >= 10) tel = d; }
  return { tel, link: tel ? '' : link };
}

function doGet(e) {
  if (!e.parameter || e.parameter.t !== CLAVE) return responder({ error: 'clave' });
  const sh = SpreadsheetApp.getActive().getSheetByName(HOJA);
  const n = sh.getLastRow() - 1;
  if (n < 1) return responder({ hoy: [], pendientes: [], porDia: POR_DIA });
  const vals = sh.getRange(2, 1, n, 5).getValues();
  const col = sh.getRange(2, 3, n, 1);
  const formulas = col.getFormulas();
  const rich = col.getRichTextValues();
  const hoy = hoyTexto();
  const hechasHoy = [], pendientes = [];
  vals.forEach((f, i) => {
    const c = leerContacto(f[2], formulas[i][0], rich[i][0]);
    const item = { fila: i + 2, nombre: f[0], provincia: f[3], tel: c.tel, link: c.link };
    if (!item.nombre || (!c.tel && !c.link)) return;
    const enviado = f[4] instanceof Date ? Utilities.formatDate(f[4], ZONA, 'yyyy-MM-dd') : String(f[4]);
    if (f[1] === true && enviado === hoy) hechasHoy.push(item);
    else if (f[1] !== true) pendientes.push(item);
  });
  const mensaje = String(SpreadsheetApp.getActive().getSheetByName(HOJA_MENSAJE).getRange('A2').getValue());
  return responder({
    porDia: POR_DIA, mensaje,
    hoy: hechasHoy,
    pendientes: pendientes.slice(0, Math.max(0, POR_DIA - hechasHoy.length)),
    quedan: pendientes.length
  });
}

// Tildar / destildar una fila
function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  if (d.t !== CLAVE) return responder({ error: 'clave' });
  const sh = SpreadsheetApp.getActive().getSheetByName(HOJA);
  const fila = Number(d.fila);
  if (!(fila >= 2 && fila <= sh.getLastRow())) return responder({ error: 'fila' });
  sh.getRange(fila, 2).setValue(!!d.hecho);
  const fecha = sh.getRange(fila, 5);
  fecha.setNumberFormat('@');
  fecha.setValue(d.hecho ? hoyTexto() : '');
  return responder({ ok: true });
}
