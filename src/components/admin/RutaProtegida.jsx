import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { CargaDemorada } from '../PantallaCarga';
import Navbar from '../Navbar';

export default function RutaProtegida({ useLayout = false }) {
  const { currentUser, loading } = useAuth();

  // Mientras Firebase confirma la sesión, mostramos pantalla en blanco
  // Esto evita el flasheo que redirige al login por error
  if (loading) {
    return <CargaDemorada />;
  }

  if (!currentUser) {
    return <Navigate to="/Login" replace />;
  }

  // Cuenta sin documento en "usuarios": primero tiene que elegir su tipo de cuenta
  if (currentUser.sinDocumento) {
    return <Navigate to="/completar-cuenta" replace />;
  }

  if (useLayout) {
    return (
      <div className="flex flex-col min-h-screen">
        <Navbar />
        <main className="pt-[72px] flex-grow">
          <Outlet />
        </main>
      </div>
    );
  }

  return <Outlet />;
}