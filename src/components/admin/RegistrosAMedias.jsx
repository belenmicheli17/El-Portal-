import React, { useState } from 'react';
import { ClipboardList, Bell, BellOff, Mail, ChevronDown, Copy, Check } from 'lucide-react';
import { avanceDelAlta, textoComoVolvio } from '../../data/pasosOnboarding';
import { auth } from '../../firebase';

// ============================================================
// «Registros a medias» (panel admin > Usuarios)
// Quienes empezaron el alta y no la terminaron (onboardingCompleto en false):
// en qué paso quedaron, cuánto completaron, cuándo se registraron y qué recordatorios les llegaron.
// Usa la lista de usuarios que ya carga GestionUsuarios (no hace lecturas aparte).
// El botón «Reenviar mail» usa api/recordatorio-onboarding.js.
// Va en: src/components/admin/RegistrosAMedias.jsx
// ============================================================
const TIPOS = { profesional: 'Profesional', clinica: 'Clínica', alumnx: 'Estudiante' };
const POR_TANDA = 10;
const UN_DIA = 24 * 60 * 60 * 1000;

// La fecha puede venir como texto ISO o como fecha de Firestore
const aFecha = (valor) => {
  if (!valor) return null;
  if (typeof valor.toDate === 'function') return valor.toDate();
  if (typeof valor === 'object' && typeof valor.seconds === 'number') return new Date(valor.seconds * 1000);
  const fecha = new Date(valor);
  return isNaN(fecha.getTime()) ? null : fecha;
};
const fechaCorta = (valor) => {
  const f = aFecha(valor);
  return f ? f.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }) : '';
};
const haceCuanto = (fecha) => {
  if (!fecha) return '';
  const dias = Math.floor((Date.now() - fecha.getTime()) / UN_DIA);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'hace 1 día';
  return `hace ${dias} días`;
};

// Etiqueta chiquita (mismo estilo que las de Cuentas sin completar)
const Etiqueta = ({ children, tono = 'verde', title }) => (
  <span title={title} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${
    tono === 'verde' ? 'bg-[#2D6A6A]/10 text-[#2D6A6A]' : tono === 'gris' ? 'bg-[#F4F7F7] text-[#666666]' : tono === 'rojo' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'
  }`}>
    {children}
  </span>
);

export default function RegistrosAMedias({ usuarios = [], cargando = false }) {
  const [abierto, setAbierto] = useState(false);
  const [cantidad, setCantidad] = useState(POR_TANDA);
  const [mailCopiado, setMailCopiado] = useState('');
  // Estado del botón por cuenta: { uid: { enviando, fecha, error } }
  const [envios, setEnvios] = useState({});

  const reenviar = async (u) => {
    if (!window.confirm(`¿Mandar el mail «Te falta poco» a ${u.email}?`)) return;
    setEnvios((e) => ({ ...e, [u.uid]: { enviando: true } }));
    try {
      const token = await auth.currentUser.getIdToken();
      const respuesta = await fetch('/api/recordatorio-onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ uid: u.uid })
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) throw new Error(datos.error || `Error ${respuesta.status}`);
      setEnvios((e) => ({ ...e, [u.uid]: { fecha: datos.fecha } }));
    } catch (error) {
      console.error('No se pudo reenviar el mail:', error);
      setEnvios((e) => ({ ...e, [u.uid]: { error: true } }));
    }
  };

  // Solo los tipos de cuenta que tienen cuestionario de alta, sin las cuentas de prueba
  const aMedias = usuarios
    .filter((u) => u.onboardingCompleto === false && TIPOS[u.rol] && u.esPrueba !== true)
    .map((u) => ({ ...u, _fecha: aFecha(u.fechaRegistro), _avance: avanceDelAlta(u) }))
    // Las más recientes primero
    .sort((a, b) => (b._fecha?.getTime() || 0) - (a._fecha?.getTime() || 0));

  const visibles = aMedias.slice(0, cantidad);

  const copiarUno = async (email) => {
    try {
      await navigator.clipboard.writeText(email);
      setMailCopiado(email);
      setTimeout(() => setMailCopiado((actual) => (actual === email ? '' : actual)), 2000);
    } catch (e) {
      console.error('No se pudo copiar el mail:', e);
    }
  };

  return (
    // Compacto y cerrado por defecto: va dentro de la caja de herramientas de Gestión Usuarios
    <div className="px-4 py-3">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="w-full flex items-center gap-3 text-left cursor-pointer"
      >
        <div className="w-8 h-8 rounded-lg bg-[#2D6A6A]/10 flex items-center justify-center shrink-0"><ClipboardList className="w-4 h-4 text-[#2D6A6A]" /></div>
        <h3 className="flex-1 min-w-0 font-['Montserrat'] font-bold text-[#1A3D3D] text-[14px]">
          Registros a medias
          {!cargando && aMedias.length > 0 && (
            <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#2D6A6A]/10 text-[#2D6A6A]">{aMedias.length}</span>
          )}
        </h3>
        <ChevronDown className={`w-4 h-4 text-[#2D6A6A] shrink-0 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>
      {abierto && (
        <p className="mt-3 text-[#666666] text-[13px] font-medium">
          Empezaron el alta y no la terminaron: en qué paso quedaron y qué recordatorios les llegaron.
        </p>
      )}

      {abierto && (
        <>
          {cargando && <p className="mt-4 text-[13px] font-medium text-[#666666]">Cargando…</p>}

          {!cargando && aMedias.length === 0 && (
            <p className="mt-4 text-[13px] font-medium text-[#2D6A6A]">No hay registros a medias.</p>
          )}

          {visibles.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="py-3 pr-4 text-[11px] font-bold text-[#666666] uppercase tracking-widest">Quién</th>
                    <th className="py-3 pr-4 text-[11px] font-bold text-[#666666] uppercase tracking-widest">Dónde quedó</th>
                    <th className="py-3 pr-4 text-[11px] font-bold text-[#666666] uppercase tracking-widest whitespace-nowrap">Registro</th>
                    <th className="py-3 text-[11px] font-bold text-[#666666] uppercase tracking-widest">Recordatorios</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {visibles.map((u) => {
                    const nombre = String(u.nombreCompleto || [u.nombre, u.apellido].filter(Boolean).join(' ') || '').trim();
                    const a = u._avance;
                    const envio = envios[u.uid] || {};
                    const mailEnviado = !!envio.fecha || u.recordatorioEnviado === true;
                    return (
                      <tr key={u.uid} className="align-top">
                        {/* Nombre, mail y tipo de cuenta */}
                        <td className="py-3 pr-4 min-w-[190px]">
                          <p className="text-[14px] font-semibold text-[#1A3D3D]">{nombre || 'Sin nombre todavía'}</p>
                          {u.email ? (
                            <button
                              type="button"
                              onClick={() => copiarUno(u.email)}
                              title="Copiar el mail"
                              className="inline-flex items-center gap-1 text-[13px] text-[#666666] hover:text-[#1A3D3D] break-all text-left"
                            >
                              {u.email}
                              {mailCopiado === u.email ? <Check className="w-3.5 h-3.5 text-[#2D6A6A] shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0 opacity-60" />}
                            </button>
                          ) : <p className="text-[13px] text-[#666666]">—</p>}
                          <div className="mt-1 flex flex-wrap gap-1"><Etiqueta tono="gris">{TIPOS[u.rol]}</Etiqueta>
                            {/* Si volvió por un recordatorio (mail o aviso), lo mostramos */}
                            {textoComoVolvio(u.volvioPor) && <Etiqueta>{textoComoVolvio(u.volvioPor)}</Etiqueta>}
                          </div>
                        </td>

                        {/* Paso y porcentaje */}
                        <td className="py-3 pr-4 min-w-[200px]">
                          <p className="text-[13px] text-[#1A3D3D]">
                            {a.enEncuesta
                              ? <>Hizo los {a.total} pasos · <span className="font-semibold">falta la pregunta final</span></>
                              : <>Paso {a.paso} de {a.total}: <span className="font-semibold">{a.nombre}</span></>}
                          </p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 w-24 rounded-full bg-[#F4F7F7] overflow-hidden" aria-hidden="true">
                              <div className="h-full rounded-full bg-[#2D6A6A]" style={{ width: `${a.porcentaje}%` }} />
                            </div>
                            <span className="text-[12px] font-bold text-[#2D6A6A]">{a.porcentaje}%</span>
                          </div>
                        </td>

                        {/* Fecha de registro */}
                        <td className="py-3 pr-4 whitespace-nowrap">
                          <p className="text-[13px] text-[#1A3D3D]">{u._fecha ? u._fecha.toLocaleDateString('es-AR') : '—'}</p>
                          <p className="text-[12px] text-[#666666]">{haceCuanto(u._fecha)}</p>
                        </td>

                        {/* Avisos y mails */}
                        <td className="py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {u.avisosDesactivados === true ? (
                              <Etiqueta tono="ambar" title="Tocó «Desactivar» en el banner de avisos"><BellOff className="w-3 h-3" /> Avisos desactivados</Etiqueta>
                            ) : u.avisosPush === true ? (
                              <Etiqueta><Bell className="w-3 h-3" /> Avisos activados</Etiqueta>
                            ) : (
                              <Etiqueta tono="gris"><BellOff className="w-3 h-3" /> Sin avisos</Etiqueta>
                            )}
                            {u.avisoRecordatorioEnviado === true && (
                              <Etiqueta title="Aviso push «Te falta poco» (a los 4 días)"><Bell className="w-3 h-3" /> Aviso 4 días {fechaCorta(u.avisoRecordatorioFecha)}</Etiqueta>
                            )}
                            {mailEnviado && (
                              <Etiqueta title={u.recordatorioMessageId ? `Brevo aceptó el mail (comprobante ${u.recordatorioMessageId}). No confirma que haya llegado a la bandeja.` : 'Mail «Te falta poco»'}><Mail className="w-3 h-3" /> Mail enviado {fechaCorta(envio.fecha || u.recordatorioFecha)}</Etiqueta>
                            )}
                            {!mailEnviado && u.recordatorioError && (
                              <Etiqueta tono="rojo" title={`${u.recordatorioError}. Se vuelve a intentar mañana.`}><Mail className="w-3 h-3" /> Mail falló {fechaCorta(u.recordatorioErrorFecha)}</Etiqueta>
                            )}
                          </div>
                          {u.email && (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => reenviar(u)}
                                disabled={envio.enviando || !!envio.fecha}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2D6A6A]/30 text-[12px] font-bold text-[#2D6A6A] hover:bg-[#2D6A6A]/10 disabled:opacity-50 cursor-pointer disabled:cursor-default whitespace-nowrap"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                {envio.enviando ? 'Enviando…' : envio.fecha ? 'Enviado' : mailEnviado ? 'Reenviar mail' : 'Enviar mail'}
                              </button>
                              {envio.error && <span className="text-[12px] font-medium text-red-600">No se pudo enviar</span>}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {aMedias.length > cantidad && (
            <button
              type="button"
              onClick={() => setCantidad((c) => c + POR_TANDA)}
              className="mt-4 text-[12px] font-bold text-[#2D6A6A] hover:text-[#1A3D3D] underline underline-offset-2"
            >
              Ver más ({aMedias.length - cantidad})
            </button>
          )}
        </>
      )}
    </div>
  );
}
