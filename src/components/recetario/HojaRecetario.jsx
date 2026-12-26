// La hoja del recetario. Es un dibujo (SVG) medido en milímetros sobre una hoja A5,
// así se ve igual en pantalla y al imprimir, y se puede achicar sin perder calidad.
import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { IdCard, Mail, Phone, MapPin } from 'lucide-react';
import '@fontsource/pinyon-script/400.css';
import '@fontsource/dancing-script/400.css';
import '@fontsource/niconne/400.css';
import '@fontsource/lora/400.css';
import '@fontsource/lora/400-italic.css';
import '@fontsource/lora/500.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';

const LORA = "'Lora', serif";
const ATK = "'Atkinson Hyperlegible', sans-serif";
// Letras posibles para el nombre. "escala" compensa que algunas cursivas se ven más chicas.
export const LETRAS_NOMBRE = {
  clasica: { label: 'Clásica', familia: LORA, escala: 1 },
  caligrafica: { label: 'Caligráfica', familia: "'Pinyon Script', cursive", escala: 1.15 },
  cursiva: { label: 'Cursiva clara', familia: "'Dancing Script', cursive", escala: 1.03 },
  retro: { label: 'Cursiva firme', familia: "'Niconne', cursive", escala: 1.15 },
};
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

// Parte un texto largo en dos renglones parejos
function enDosRenglones(texto) {
  const palabras = texto.split(' ');
  let mejor = [texto];
  for (let i = 1; i < palabras.length; i++) {
    const dos = [palabras.slice(0, i).join(' '), palabras.slice(i).join(' ')];
    const largo = (r) => Math.max(...r.map((t) => t.length));
    if (mejor.length === 1 || largo(dos) < largo(mejor)) mejor = dos;
  }
  // Una sola palabra larguísima (ej: una dirección web): se corta al medio
  if (mejor.length === 1) {
    const medio = Math.ceil(texto.length / 2);
    return [texto.slice(0, medio), texto.slice(medio)];
  }
  return mejor;
}

// Si el texto entra con letra cómoda va en un renglón; si no, en dos
function acomodar(texto, puntos, minimo, maximo, familia, peso) {
  if (!texto) return { renglones: [], tam: puntos * PT };
  const uno = ajustar(texto, puntos, maximo, familia, peso);
  const renglones = uno < minimo * PT ? enDosRenglones(texto) : [texto];
  const tam = Math.min(...renglones.map((t) => ajustar(t, puntos, maximo, familia, peso)));
  return { renglones, tam };
}

// Un mail muy largo se parte antes del arroba, para que se pueda leer
function partirMail(c, maximo) {
  const corte = c.texto.indexOf('@');
  if (c.icono !== 'mail' || corte < 1 || ajustar(c.texto, 12, maximo, ATK) >= 9 * PT) return [c];
  return [{ ...c, texto: c.texto.slice(0, corte) }, { ...c, icono: '', id: 'mail2', texto: c.texto.slice(corte) }];
}

// Espera a que carguen las letras antes de medir
function useLetrasListas() {
  const [listas, setListas] = useState(false);
  useEffect(() => {
    Promise.all([
      ...Object.values(LETRAS_NOMBRE).map((l) => document.fonts.load(`400 20px ${l.familia}`)),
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

export default function HojaRecetario({ datos, color = '#1A3D3D', letra = 'clasica', lugarTitulo = 'debajo', className = '' }) {
  useLetrasListas(); // al terminar de cargar, se vuelve a dibujar con las medidas reales
  const { titulo, linea1, linea2, bajada, destacado, contacto, qrUrl, nota } = datos;

  const { familia, escala } = LETRAS_NOMBRE[letra] || LETRAS_NOMBRE.clasica;
  const tam1 = ajustar(linea1, 31 * escala, 120, familia);
  const apellido = acomodar(linea2, 44 * escala, 28 * escala, 110, familia);
  if (apellido.renglones.length > 1) apellido.tam = Math.min(apellido.tam, 34 * escala * PT);
  const especialidad = acomodar(bajada, 15, 11, 110, LORA, 500);
  const anchoBajada = Math.max(0, ...especialidad.renglones.map((t) => ancho(t, especialidad.tam, LORA, 500)));

  // Si el apellido o la especialidad ocupan dos renglones, todo lo de abajo se corre
  const extraApellido = apellido.renglones.length > 1 ? 12 : 0;
  const extraTitulo = lugarTitulo === 'debajo' ? 6 : 0;
  const yTitulo = lugarTitulo === 'arriba' ? 13 : 46 + extraApellido;
  const yBajada = 46 + extraApellido + extraTitulo;
  const extraBajada = especialidad.renglones.length > 1 ? 6 : 0;
  const ySubrayado = (bajada ? yBajada + extraBajada : yTitulo) + 3;
  const anchoTitulo = ancho(titulo, 15 * PT, LORA, 500);

  // Pie: datos a la izquierda del QR, centrados con él y sin tocar la esquina
  const maxPie = 62;
  const pie = [
    lugarTitulo === 'matricula' && { id: 'titulo', icono: '', texto: titulo, puntos: 13, peso: 700, color },
    destacado && { icono: 'matricula', texto: destacado, puntos: 13, peso: 700, color },
    ...contacto.flatMap((c) => partirMail(c, maxPie)).map((c) => ({ ...c, puntos: 12, peso: 400, color: GRIS })),
  ].filter(Boolean);
  const paso = Math.min(6.2, 17.4 / Math.max(1, pie.length - 1));
  const primero = Math.min(193.5 - ((pie.length - 1) * paso) / 2, 201 - (pie.length - 1) * paso);
  const topePuntos = pie.length > 4 ? 10.5 : 13;

  const nota1 = acomodar(nota, 11, 10.9, 120, ATK);

  const linea = { stroke: color, strokeWidth: LINEA, fill: 'none' };

  return (
    <svg viewBox="0 0 148 210" fontWeight="400" className={className} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recetario">
      <rect width="148" height="210" fill="#FFFFFF" />
      {/* Esquinas */}
      <path d="M123 7H141V25" {...linea} />
      <path d="M7 185V203H25" {...linea} />

      <text x="14" y="24" fontFamily={familia} fontSize={tam1} fill={color}>{linea1}</text>
      {apellido.renglones.map((t, i) => (
        <text key={i} x="24" y={38 + i * 12} fontFamily={familia} fontSize={apellido.tam} fill={color}>{t}</text>
      ))}
      {lugarTitulo !== 'matricula' && (
        <text x={lugarTitulo === 'arriba' ? 14 : 24} y={yTitulo} fontFamily={LORA} fontWeight="500" fontSize={15 * PT} fill={color}>{titulo}</text>
      )}
      {especialidad.renglones.map((t, i) => (
        <text key={i} x="24" y={yBajada + i * 6} fontFamily={LORA} fontWeight="500" fontSize={especialidad.tam} fill={color}>{t}</text>
      ))}
      {(bajada || lugarTitulo === 'debajo') && (
        <path d={`M24 ${ySubrayado}H${24 + Math.max(anchoBajada, lugarTitulo === 'debajo' ? anchoTitulo : 0)}`} {...linea} />
      )}

      <text x="14" y={64 + extraApellido + extraTitulo + extraBajada} fontFamily={LORA} fontStyle="italic" fontSize={17 * PT} fill={GRIS}>Rp./</text>

      {nota1.renglones.map((t, i) => (
        <text key={i} x="14" y={173 - (nota1.renglones.length - 1 - i) * 4.8} fontFamily={ATK} fontSize={nota1.tam} fill={GRIS}>{t}</text>
      ))}

      <path d="M14 177H134" {...linea} />

      {pie.map((r, i) => {
        const Icono = ICONOS[r.icono];
        const y = primero + i * paso;
        return (
          <g key={r.id || r.icono}>
            {Icono && <Icono x="14" y={y - 3.4} width={ICONO} height={ICONO} color={color} strokeWidth={1.8} />}
            <text x="20" y={y} fontFamily={ATK} fontWeight={r.peso}
              fontSize={ajustar(r.texto, Math.min(r.puntos, topePuntos), maxPie, ATK, r.peso)} fill={r.color}>
              {r.texto}
            </text>
          </g>
        );
      })}

          <Qr url={qrUrl} x={119} y={181} lado={22} color={color} />
          {['Encontrá mi', 'perfil en la', 'Cartilla', 'veterinaria'].map((t, i) => (
            <text key={t} x="116" y={185.6 + i * 5.1} textAnchor="end" fontFamily={ATK}
              fontWeight={i > 1 ? 700 : 400} fontSize={12 * PT} fill={color}>{t}</text>
          ))}
    </svg>
  );
}
