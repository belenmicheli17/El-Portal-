import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Sparkles, ArrowRight } from 'lucide-react';
import { hayCargaALaVista } from './PantallaCarga';
import { NovedadAccesoDirecto } from './BannerCartillaCelu';

// Las novedades se cargan en public/novedades.json: esa misma lista arma la tarjeta y el aviso del celu
const DIAS_EN_INICIO = 14;
const clave = (id) => `pv-novedad-cerrada-${id}`;
const estaCerrada = (id) => { try { return !!localStorage.getItem(clave(id)); } catch { return false; } };
const cerrar = (id) => { try { localStorage.setItem(clave(id), '1'); } catch { /* solo se esconde ahora */ } };

const vigente = (n) => {
  const dias = (Date.now() - new Date(`${n.fecha}T00:00:00`).getTime()) / 86400000;
  return !n.ejemplo && dias >= 0 && dias < DIAS_EN_INICIO;
};

// Dibujos hechos con código, en 3:4. Cada novedad nombra el suyo en el campo «dibujo»
const DIBUJOS = {
  receta: (
    <svg viewBox="0 0 600 800">
      <rect x="70" y="90" width="460" height="760" rx="44" fill="#fff" />
      <path d="M70 134a44 44 0 0 1 44-44h372a44 44 0 0 1 44 44v106H70z" fill="#1A3D3D" />
      <rect x="130" y="145" width="240" height="30" rx="15" fill="#fff" />
      <rect x="130" y="192" width="150" height="20" rx="10" fill="#4DB6AC" />
      <text x="125" y="370" fontFamily="Montserrat, sans-serif" fontWeight="900" fontSize="110" fill="#FF9800">Rp/</text>
      {[430, 500, 570, 640].map((y, i) => (
        <rect key={y} x="130" y={y} width={i % 2 ? 250 : 340} height="24" rx="12" fill="#DCE7E6" />
      ))}
      <circle cx="430" cy="710" r="70" fill="#4DB6AC" />
      <path d="M397 712l24 24 44-48" fill="none" stroke="#fff" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};

// Si a una novedad le falta el dibujo, va el celu con el ícono del Portal
function Celu() {
  return (
    <span className="pv-tel" aria-hidden="true">
      <span className="pv-pant">
        <b className="pv-isla" />
        <span className="pv-grilla">
          <i /><i /><i /><i /><i />
          <span className="pv-mio"><img src="/iconos/icono-192.png" alt="" /><u>Portal Vet</u></span>
        </span>
      </span>
    </span>
  );
}

// La tarjeta en sí (la usan el inicio y el historial del panel)
export function TarjetaNovedad({ novedad, entra = true, onAbrir, onCerrar, className = '' }) {
  const dibujo = DIBUJOS[novedad.dibujo];
  return (
    <div className={`pv-nov ${entra ? 'pv-nov-entra' : ''} ${className}`}>
      {onCerrar && <button type="button" onClick={onCerrar} aria-label="Cerrar la novedad" className="pv-nov-x"><X className="w-4 h-4" /></button>}
      <div className="pv-nov-caja">
        <button type="button" onClick={onAbrir} className="pv-nov-abre">
          <span className="pv-nov-texto">
            <em><Sparkles aria-hidden="true" />Novedad</em>
            <strong>{novedad.titulo}</strong>
            <span className="pv-nov-sub">{novedad.bajada}</span>
            <span className="pv-nov-boton">{novedad.boton} <ArrowRight aria-hidden="true" /></span>
          </span>
        </button>
        {dibujo ? <span className="pv-dibujo" aria-hidden="true">{dibujo}</span> : <Celu />}
      </div>
    </div>
  );
}

// En el inicio: la novedad nueva si hay una; si no, la tarjeta del acceso directo de siempre
export default function NovedadDelInicio() {
  const navigate = useNavigate();
  const [novedad, setNovedad] = useState(undefined); // undefined = todavía buscando
  const [entra, setEntra] = useState(false);

  useEffect(() => {
    fetch('/novedades.json', { cache: 'no-store' })
      .then((r) => r.json())
      .then((lista) => setNovedad(lista.find((n) => vigente(n) && !estaCerrada(n.id)) || null))
      .catch(() => setNovedad(null));
  }, []);

  useEffect(() => {
    let t = null;
    const probar = () => {
      if (hayCargaALaVista()) t = setTimeout(probar, 150);
      else setEntra(true);
    };
    t = setTimeout(probar, 100);
    return () => clearTimeout(t);
  }, []);

  if (novedad === undefined) return null;
  if (!novedad) return <NovedadAccesoDirecto />;
  const quitar = () => { cerrar(novedad.id); setNovedad(null); };
  return (
    <TarjetaNovedad
      novedad={novedad}
      entra={entra}
      onCerrar={quitar}
      onAbrir={() => { cerrar(novedad.id); navigate(novedad.link); }}
    />
  );
}
