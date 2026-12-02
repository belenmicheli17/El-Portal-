import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { CargaDemorada } from '../PantallaCarga';

export default function RutaProtegidaAdmin({ children }) {
  const { currentUser, loading } = useAuth();

  if (loading) {
    return <CargaDemorada />;
  }

  const esAdmin = currentUser?.rol === 'admin';

  if (!esAdmin) {
    return <Navigate to="/" replace />;
  }

  return children;
}