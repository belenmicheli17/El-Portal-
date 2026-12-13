// Puerta de entrada del ícono instalado en el celu o la compu (manifest: start_url "/app").
// La admin va directo al panel; el resto, a donde corresponde según su cuenta (sin cuenta: a la Cartilla).
// Además, a la admin le cambia el "manifest" por uno con accesos de admin (mantener apretado el ícono en Android).
import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { marcarIdaACartilla } from '../utils/instalarApp';

export default function AbrirApp() {
  const { currentUser } = useAuth();
  if (currentUser?.rol === 'admin') return <Navigate to="/admin" replace />;
  if (currentUser) return <Navigate to="/ecosistema" replace />;
  // Visitante sin cuenta que abre el ícono: va directo a la Cartilla (para eso lo agregó)
  // Dejamos anotado que ya fue, así si después toca el logo ve el inicio (ver inicio.jsx)
  marcarIdaACartilla();
  return <Navigate to="/Cartilla" replace />;
}

// Usa el manifest de admin cuando la que está adentro es la admin (así, al instalar el ícono, trae sus accesos)
export function ManifestSegunCuenta() {
  const { currentUser } = useAuth();
  const esAdmin = currentUser?.rol === 'admin';
  useEffect(() => {
    const link = document.querySelector('link[rel="manifest"]');
    if (link) link.setAttribute('href', esAdmin ? '/manifest-admin.webmanifest' : '/manifest.webmanifest');
  }, [esAdmin]);
  return null;
}
