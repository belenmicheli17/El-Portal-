import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithCustomToken } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import { auth, functions } from '../firebase';
import { useAuth } from '../context/AuthContext';

// ============================================================
// Lógica de las cuentas de prueba de la admin (ver el sitio como cada rol).
// La usan la solapa amarilla (components/admin/BannerModoPrueba.jsx)
// y el «ecosistema de admin» (pages/EcosistemaAdmin.jsx). Un solo lugar para las dos.
// ============================================================

// Cuentas de prueba a las que se puede saltar
export const CUENTAS_PRUEBA = [
  { rol: 'profesional', etiqueta: 'Profesional', onboarding: '/onboarding' },
  { rol: 'clinica', etiqueta: 'Clínica', onboarding: '/onboarding-clinica' },
  { rol: 'proveedor', etiqueta: 'Proveedor' }, // los proveedores no tienen cuestionario de alta
  { rol: 'alumnx', etiqueta: 'Estudiante', onboarding: '/onboarding-alumnx' },
];

// Para abrir el cuestionario de otra cuenta: primero se entra a esa cuenta (la página se recarga)
// y después se abre el cuestionario. Esto guarda adónde ir mientras tanto.
const CLAVE_IR_A = 'modoPruebaIrA';

// alNavegar: se llama cuando se abre algo sin recargar la página (por ejemplo, para cerrar la solapa)
export function useCuentasPrueba({ alNavegar, revisarIrA = false } = {}) {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [enModoPrueba, setEnModoPrueba] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const esAdmin = currentUser?.rol === 'admin';

  // Cada vez que cambia la cuenta, revisamos si la sesión trae la marca del servidor
  useEffect(() => {
    let cancelado = false;
    const revisarMarca = async () => {
      if (!auth.currentUser) {
        setEnModoPrueba(false);
        return;
      }
      try {
        const resultado = await auth.currentUser.getIdTokenResult();
        if (!cancelado) {
          setEnModoPrueba(Boolean(resultado.claims.impersonadaPor));
        }
      } catch (err) {
        console.error('Error revisando la sesión de prueba:', err);
        if (!cancelado) setEnModoPrueba(false);
      }
    };
    revisarMarca();
    return () => { cancelado = true; };
  }, [currentUser?.uid]);

  // Si veníamos de tocar "cuestionario" de otra cuenta, al llegar lo abrimos.
  // Solo lo hace la solapa (que está siempre montada), para que no se abra dos veces.
  useEffect(() => {
    if (!revisarIrA || !enModoPrueba || !currentUser?.rol) return;
    let destino = null;
    try { destino = JSON.parse(sessionStorage.getItem(CLAVE_IR_A) || 'null'); } catch { destino = null; }
    if (destino && destino.rol === currentUser.rol) {
      sessionStorage.removeItem(CLAVE_IR_A);
      navigate(destino.ruta, { state: { correccion: true, vistaPrueba: true } });
    }
  }, [revisarIrA, enModoPrueba, currentUser?.rol, navigate]);

  // Salta directo a la cuenta de prueba de otro rol
  const handleSaltar = async (rol, aunqueSeaLaMisma = false) => {
    if (currentUser?.rol === rol && !aunqueSeaLaMisma) return; // ya estás en esa cuenta
    setIsLoading(true);
    setError('');
    try {
      const entrarComoPrueba = httpsCallable(functions, 'entrarComoPrueba');
      const respuesta = await entrarComoPrueba({ rolDestino: rol });
      await signInWithCustomToken(auth, respuesta.data.token);
      // Recarga completa para que toda la plataforma arranque con la cuenta nueva
      window.location.assign('/ecosistema');
    } catch (err) {
      console.error('Error saltando de cuenta de prueba:', err);
      setError('No hay una cuenta de prueba con ese rol o no pudimos entrar.');
      setIsLoading(false);
    }
  };

  // Abre el cuestionario de alta de un rol (si no estás en esa cuenta, primero entra a ella)
  const irAlOnboarding = (rol, ruta) => {
    if (currentUser?.rol === rol && enModoPrueba) {
      navigate(ruta, { state: { correccion: true, vistaPrueba: true } });
      alNavegar?.();
      return;
    }
    try { sessionStorage.setItem(CLAVE_IR_A, JSON.stringify({ rol, ruta })); } catch { /* sin memoria */ }
    handleSaltar(rol, true);
  };

  // Botón Admin: si ya sos admin va al panel; si estás en una cuenta de prueba, vuelve a tu cuenta
  const handleAdmin = async () => {
    if (esAdmin) {
      navigate('/admin');
      alNavegar?.();
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const volverDeCuentaPrueba = httpsCallable(functions, 'volverDeCuentaPrueba');
      const respuesta = await volverDeCuentaPrueba();
      await signInWithCustomToken(auth, respuesta.data.token);
      // Recarga completa: así toda la plataforma arranca ya como admin y no te rechaza la puerta del panel
      window.location.assign('/admin');
    } catch (err) {
      console.error('Error volviendo a la cuenta de la admin:', err);
      setError('No pudimos volver a tu cuenta. Probá de nuevo o cerrá sesión.');
      setIsLoading(false);
    }
  };

  return { cuentas: CUENTAS_PRUEBA, currentUser, esAdmin, enModoPrueba, isLoading, error, handleSaltar, irAlOnboarding, handleAdmin };
}
