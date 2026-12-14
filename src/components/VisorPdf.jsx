import { useEffect, useRef, useState } from 'react';
import urlTrabajadorPdf from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import CirculoCarga from './CirculoCarga';

// Visor de PDF dentro de la página: dibuja cada hoja como imagen.
// Hace falta porque el navegador del celu no muestra PDFs adentro de la página (los manda a abrir aparte).
// pdf.js se carga recién cuando se abre un PDF, así no pesa en el resto del sitio.
// nitidezExtra: en pantalla completa se dibuja con más detalle para que se lea bien con zoom.
// oscuro: textos claros, para fondo negro.
export default function VisorPdf({ url, textoError = 'No pudimos mostrar el PDF acá.', nitidezExtra = 1, oscuro = false }) {
  const contenedor = useRef(null);
  const [estado, setEstado] = useState('cargando'); // cargando | listo | error
  useEffect(() => {
    let cancelado = false;
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = urlTrabajadorPdf;
        const pdf = await pdfjs.getDocument({ url }).promise;
        const caja = contenedor.current;
        if (!caja || cancelado) return;
        caja.innerHTML = '';
        const ancho = caja.clientWidth || 600;
        for (let n = 1; n <= pdf.numPages && !cancelado; n++) {
          const hoja = await pdf.getPage(n);
          const base = hoja.getViewport({ scale: 1 });
          // Más detalle cuando se va a ampliar, sin pasarse de un tamaño que el celu aguante
          const nitidez = Math.min((window.devicePixelRatio || 1) * nitidezExtra, 2400 / ancho);
          const vista = hoja.getViewport({ scale: (ancho / base.width) * nitidez });
          const lienzo = document.createElement('canvas');
          lienzo.width = vista.width;
          lienzo.height = vista.height;
          lienzo.style.width = '100%';
          lienzo.className = 'block rounded-xl bg-white shadow-sm mb-3';
          caja.appendChild(lienzo);
          await hoja.render({ canvasContext: lienzo.getContext('2d'), viewport: vista }).promise;
        }
        if (!cancelado) setEstado('listo');
      } catch (e) {
        console.error('No se pudo mostrar el PDF:', e);
        if (!cancelado) setEstado('error');
      }
    })();
    return () => { cancelado = true; };
  }, [url, nitidezExtra]);
  return (
    <div className="w-full self-start">
      {estado === 'cargando' && <p className={`flex items-center justify-center gap-2 text-[15px] md:text-[14px] font-medium py-10 ${oscuro ? 'text-white/80' : 'text-[#666666]'}`}><CirculoCarga className="w-5 h-5" /> Cargando el PDF…</p>}
      {estado === 'error' && <p className={`text-center text-[15px] md:text-[14px] font-medium py-10 ${oscuro ? 'text-white/80' : 'text-[#666666]'}`}>{textoError}</p>}
      <div ref={contenedor} className="w-full" />
    </div>
  );
}
