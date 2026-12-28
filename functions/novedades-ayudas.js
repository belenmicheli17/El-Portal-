// Cuál novedad toca avisar hoy. «enviadas» es lo que ya salió: { id: fecha }
const DIAS_PARA_AVISAR = 14;

function novedadPendiente(lista, enviadas, hoy) {
  return (lista || []).find((n) => {
    if (!n || n.ejemplo || !n.id || !n.aviso || !n.fecha || enviadas[n.id]) return false;
    const dias = (Date.parse(hoy) - Date.parse(n.fecha)) / 86400000;
    return dias >= 0 && dias < DIAS_PARA_AVISAR;
  }) || null;
}

module.exports = { novedadPendiente };
