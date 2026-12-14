import { useState, useEffect } from 'react';

// Barra de cupos: muestra cuántos lugares quedan (ej. "Quedan 37 lugares de 75 para acceso vitalicio").
// El número se lo pedimos a una función de Vercel, así no dependemos de las reglas de seguridad de Firestore.
// Se puede reutilizar cambiando las propiedades (por ejemplo, para clínicas).
export default function BarraCupos({
  endpoint = '/api/cupos-vitalicios',
  limite = 75,
  textoQuedan = 'para ser socio vitalicio.',
  textoAgotado = 'lugares vitalicios ya fueron ocupados.',
  pie = <>Después del límite, el acceso será por suscripción. <strong className="text-white font-black">¡Registrate ahora!</strong></>,
  integrada = false, // true = sin caja propia, para usarla adentro de otra caja
  ancha = false, // true = versión grande, para usarla a lo ancho en PC
  color = '#4DB6AC', // color de la barra y del número (cada tipo de cuenta tiene el suyo)
  etiqueta = '', // título chico arriba de la barra (ej: "Profesionales")
  claro = false, // true = textos oscuros, para usarla sobre un fondo claro
  legible = false, // true = letra más grande en el celu (16px; 14px en PC), como en el login
}) {
  const [total, setTotal] = useState(null);

  useEffect(() => {
    let cancelado = false;
    const cargarTotal = async () => {
      try {
        const respuesta = await fetch(endpoint);
        if (!respuesta.ok) throw new Error('Respuesta no válida: ' + respuesta.status);
        const datos = await respuesta.json();
        if (!cancelado) setTotal(Number(datos.total) || 0);
      } catch (error) {
        // Si falla, no mostramos la barra antes que mostrar un número incorrecto
        // (con "legible" la caja queda dibujada, con «…» en vez del número)
        console.error('Error cargando los cupos:', error);
      }
    };
    cargarTotal();
    return () => { cancelado = true; };
  }, [endpoint]);

  // Mientras carga: sin "legible" no se muestra nada (como siempre); con "legible" (login) se dibuja
  // de entrada con su tamaño final, la barra vacía y «…» en el número, así nada salta al llegar el dato.
  const cargando = total === null;
  if (cargando && !legible) return null;

  const quedan = cargando ? null : Math.max(limite - total, 0);
  const porcentaje = cargando ? 0 : Math.min((total / limite) * 100, 100);

  return (
    <div className={integrada ? 'mb-4 md:mb-2.5' : `mb-5 bg-[#1A3D3D] rounded-2xl border border-[#1A3D3D] ${ancha ? 'p-6 md:p-7' : 'p-5'}`}>
      {etiqueta && (
        <p className={`${legible ? 'text-[15px] md:text-[12px]' : 'text-[15px] md:text-[11px]'} font-bold uppercase tracking-[0.08em] md:tracking-[0.2em] mb-1.5 md:mb-0.5`} style={{ color }}>{etiqueta}</p>
      )}
      <div className="flex items-center justify-between mb-3 md:mb-1.5">
        <p className={`${ancha ? 'text-[18px]' : legible ? 'text-[16px] md:text-[14px]' : 'text-[15px] md:text-[12px]'} font-black ${claro ? 'text-[#1A3D3D]' : 'text-white'} leading-snug font-['Montserrat']`}>
          {cargando || quedan > 0
            ? <>Quedan <span style={{ color }}>{cargando ? '…' : quedan} lugares</span> de {limite} {textoQuedan}</>
            : <>Los {limite} {textoAgotado}</>
          }
        </p>
      </div>
      <div className={`w-full h-3 md:h-2 ${claro ? 'bg-white' : 'bg-white/20'} rounded-full overflow-hidden mb-3 md:mb-1.5`}>
        <div
          className="h-full rounded-full transition-all duration-700 motion-reduce:transition-none"
          style={{ width: `${cargando ? 0 : porcentaje === 0 ? 2 : porcentaje}%`, backgroundColor: porcentaje > 80 ? '#F87171' : color }}
        />
      </div>
      {pie && (
        <p className={`${ancha ? 'text-[15px] md:text-[14px]' : 'text-[15px] md:text-[13px]'} ${claro ? 'text-[#666666]' : 'text-white/50'} font-medium`}>
          {pie}
        </p>
      )}
    </div>
  );
}