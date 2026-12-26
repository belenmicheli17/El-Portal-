// La hoja del recetario. Es un dibujo (SVG) medido en milímetros sobre una hoja A5,
// así se ve igual en pantalla y al imprimir, y se puede achicar sin perder calidad.
import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { IdCard, Mail, Phone, MapPin } from 'lucide-react';
import '@fontsource/lora/400.css';
import '@fontsource/lora/400-italic.css';
import '@fontsource/lora/500.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';

const LORA = "'Lora', serif";
const ATK = "'Atkinson Hyperlegible', sans-serif";
const PT = 0.3528; // un punto de imprenta, en milímetros
const LINEA = 1.2 * PT; // todas las líneas tienen el mismo grosor
const GRIS = '#333333';
const ICONOS = { matricula: IdCard, mail: Mail, telefono: Phone, provincia: MapPin };
const ICONO = 4; // lado del ícono, en milímetros

// Mide cuánto ocupa un texto, para achicarlo si no entra
function ancho(texto, tam, familia, peso = 400) {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = `${peso} 100px ${familia}`;
  return (ctx.measureText(texto).width / 100) * tam;
}
const ajustar = (texto, puntos, maximo, familia, peso) => {
  const tam = puntos * PT;
  const w = ancho(texto, tam, familia, peso);
  return w > maximo ? tam * (maximo / w) : tam;
};

// Espera a que carguen las letras antes de medir
function useLetrasListas() {
  const [listas, setListas] = useState(false);
  useEffect(() => {
    Promise.all([
      document.fonts.load(`400 20px ${LORA}`),
      document.fonts.load(`italic 400 20px ${LORA}`),
      document.fonts.load(`500 20px ${LORA}`),
      document.fonts.load(`400 20px ${ATK}`),
      document.fonts.load(`700 20px ${ATK}`),
    ]).finally(() => setListas(true));
  }, []);
  return listas;
}

function Qr({ url, x, y, lado, color }) {
  const { cuadros, total } = useMemo(() => {
    const { modules } = QRCode.create(url, { errorCorrectionLevel: 'M' });
    let d = '';
    for (let f = 0; f < modules.size; f++) {
      for (let c = 0; c < modules.size; c++) {
        if (modules.get(f, c)) d += `M${c} ${f}h1v1h-1z`;
      }
    }
    return { cuadros: d, total: modules.size };
  }, [url]);
  return (
    <path d={cuadros} fill={color} transform={`translate(${x} ${y}) scale(${lado / total})`} />
  );
}

export default function HojaRecetario({ datos, color = '#1A3D3D', className = '' }) {
  useLetrasListas(); // al terminar de cargar, se vuelve a dibujar con las medidas reales
  const { linea1, linea2, bajada, destacado, contacto, qrUrl } = datos;

  const tam1 = ajustar(linea1, 31, 120, LORA);
  const tam2 = ajustar(linea2, 44, 110, LORA);
  const tamBajada = ajustar(bajada, 15, 110, LORA, 500);
  const anchoBajada = bajada ? ancho(bajada, tamBajada, LORA, 500) : 0;

  // Pie: con QR, los datos de la izquierda tienen menos lugar
  const maxPie = (qrUrl ? 68 : 120) - 6; // 6 = lugar del ícono
  const pie = [
    destacado && { icono: 'matricula', texto: destacado, puntos: 13, peso: 700, color },
    ...contacto.map((c) => ({ ...c, puntos: 12, peso: 400, color: GRIS })),
  ].filter(Boolean);
  const paso = 6.2;
  const primero = 192 - ((pie.length - 1) * paso) / 2 + 1.5; // centrado con el QR

  const linea = { stroke: color, strokeWidth: LINEA, fill: 'none' };

  return (
    <svg viewBox="0 0 148 210" className={className} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recetario">
      <rect width="148" height="210" fill="#FFFFFF" />
      {/* Esquinas */}
      <path d="M123 7H141V25" {...linea} />
      <path d="M7 185V203H25" {...linea} />

      <text x="14" y="24" fontFamily={LORA} fontSize={tam1} fill={color}>{linea1}</text>
      <text x="24" y="38" fontFamily={LORA} fontSize={tam2} fill={color}>{linea2}</text>
      {bajada && (
        <>
          <text x="24" y="46" fontFamily={LORA} fontWeight="500" fontSize={tamBajada} fill={color}>{bajada}</text>
          <path d={`M24 49H${24 + anchoBajada}`} {...linea} />
        </>
      )}

      <text x="14" y="64" fontFamily={LORA} fontStyle="italic" fontSize={17 * PT} fill={GRIS}>Rp./</text>

      <path d="M14 177H134" {...linea} />

      {pie.map((r, i) => {
        const Icono = ICONOS[r.icono];
        const y = primero + i * paso;
        return (
          <g key={r.icono}>
            <Icono x="14" y={y - 3.4} width={ICONO} height={ICONO} color={color} strokeWidth={1.8} />
            <text x="20" y={y} fontFamily={ATK} fontWeight={r.peso}
              fontSize={ajustar(r.texto, r.puntos, maxPie, ATK, r.peso)} fill={r.color}>
              {r.texto}
            </text>
          </g>
        );
      })}

      {qrUrl && (
        <>
          <Qr url={qrUrl} x={119} y={181} lado={22} color={color} />
          {['Encontrá mi', 'perfil en la', 'Cartilla', 'veterinaria'].map((t, i) => (
            <text key={t} x="116" y={185.6 + i * 5.1} textAnchor="end" fontFamily={ATK}
              fontWeight={i > 1 ? 700 : 400} fontSize={12 * PT} fill={color}>{t}</text>
          ))}
        </>
      )}
    </svg>
  );
}
