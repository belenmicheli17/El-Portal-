import { useEffect, useState } from 'react';
import { ref, getDownloadURL } from 'firebase/storage';
import { storage } from '../../firebase';
import VisorPdf from '../VisorPdf';
import CirculoCarga from '../CirculoCarga';

// Muestra el currículum adentro de la página (PDF dibujado hoja por hoja, o la foto),
// sin abrir otra pestaña ni el visor de PDF del navegador.
// "link" es el que guarda la Bolsa (…/cv/<uid>/<archivo>); también acepta la ruta "cvs/<uid>/<archivo>".
const rutaDelCV = (link) => {
  const texto = String(link || '');
  const m = texto.match(/\/cv\/([^/?#]+)\/([^/?#]+)/) || texto.match(/^cvs\/([^/]+)\/([^/]+)$/);
  return m ? `cvs/${m[1]}/${decodeURIComponent(m[2])}` : '';
};

export default function VisorCV({ link }) {
  const [url, setUrl] = useState('');
  const [estado, setEstado] = useState('cargando'); // cargando | listo | sin-permiso | no-existe | error
  const ruta = rutaDelCV(link);
  const esFoto = /\.(jpe?g|png|webp)$/i.test(ruta);

  useEffect(() => {
    let cancelado = false;
    if (!ruta) return undefined;
    getDownloadURL(ref(storage, ruta))
      .then((u) => { if (!cancelado) { setUrl(u); setEstado('listo'); } })
      .catch((e) => {
        if (cancelado) return;
        if (e?.code === 'storage/unauthorized') setEstado('sin-permiso');
        else if (e?.code === 'storage/object-not-found') setEstado('no-existe');
        else { console.error('Error abriendo el CV:', e); setEstado('error'); }
      });
    return () => { cancelado = true; };
  }, [ruta]);

  const aviso = (texto) => <p className="text-[14px] text-[#666666] bg-[#F4F7F7] rounded-2xl p-4">{texto}</p>;
  if (!ruta) return aviso('No encontramos el currículum.');
  if (estado === 'cargando') return <div className="flex justify-center py-10"><CirculoCarga className="w-6 h-6" marca /></div>;
  if (estado === 'sin-permiso') return aviso('Este currículum lo ven solo las clínicas con la cuenta verificada.');
  if (estado === 'no-existe') return aviso('Este currículum ya no está disponible: puede que la persona lo haya reemplazado por uno nuevo.');
  if (estado === 'error') return aviso('No pudimos abrir el currículum. Probá de nuevo en un ratito.');
  return esFoto
    ? <img src={url} alt="Currículum" className="w-full rounded-2xl border border-gray-100 bg-[#F4F7F7]" />
    : <VisorPdf url={url} textoError="No pudimos mostrar el currículum acá. Probá de nuevo en un ratito." />;
}
