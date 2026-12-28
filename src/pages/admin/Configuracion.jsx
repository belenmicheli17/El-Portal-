import React, { useState, useEffect } from 'react';
import { 
  Settings, Save, AlertTriangle, 
  CreditCard, Bell, Globe, Mail, Instagram, Check
} from 'lucide-react';
import { db } from '../../firebase';
import { collection, doc, getDoc, getDocs, setDoc, deleteField, writeBatch } from 'firebase/firestore';

import CirculoCarga from '../../components/CirculoCarga';

// Campos viejos que ya no se usan, por colección
const CAMPOS_VIEJOS = [
  { coleccion: 'profesionales', titulo: 'Profesionales', campos: ['cuentaPassword', 'cuentaEmail', 'cuentaTelefono'] },
  { coleccion: 'clinicas', titulo: 'Clínicas', campos: ['cuentaPassword', 'cuentaEmail', 'cuentaTelefono', 'subtitulo'] },
  { coleccion: 'proveedores', titulo: 'Proveedores', campos: ['cuentaPassword'] },
];
const NOMBRE_CAMPO = {
  cuentaPassword: 'Contraseña guardada',
  cuentaEmail: 'Mail de acceso',
  cuentaTelefono: 'Teléfono de la cuenta',
  subtitulo: 'Subtítulo',
};

// Revisar solo cuenta. Borrar saca únicamente los campos viejos de «profesionales»
function RevisionDatosViejos() {
  const [resultado, setResultado] = useState(null);
  const [revisando, setRevisando] = useState(false);

  const [confirmando, setConfirmando] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [aviso, setAviso] = useState('');

  const camposProfesionales = CAMPOS_VIEJOS[0].campos;
  const hayParaBorrar = resultado?.[0]?.filas?.some((f) => f.conCampo > 0);

  const borrar = async () => {
    setBorrando(true);
    setAviso('');
    try {
      const snap = await getDocs(collection(db, 'profesionales'));
      const conRestos = snap.docs.filter((d) => camposProfesionales.some((c) => c in d.data()));
      // Un «lote» guarda todos los cambios juntos: se hacen todos o ninguno (tope de 500)
      for (let i = 0; i < conRestos.length; i += 500) {
        const lote = writeBatch(db);
        conRestos.slice(i, i + 500).forEach((d) =>
          lote.update(d.ref, Object.fromEntries(camposProfesionales.map((c) => [c, deleteField()])))
        );
        await lote.commit();
      }
      setAviso(`Listo: se limpiaron ${conRestos.length} perfiles.`);
      await revisar();
    } catch (error) {
      console.error('No se pudieron borrar los datos viejos:', error);
      setAviso('No se pudo borrar. Volvé a intentar.');
    } finally {
      setBorrando(false);
      setConfirmando(false);
    }
  };

  const revisar = async () => {
    setRevisando(true);
    const grupos = await Promise.all(CAMPOS_VIEJOS.map(async ({ coleccion, titulo, campos }) => {
      try {
        const snap = await getDocs(collection(db, coleccion));
        const filas = campos.map((campo) => {
          const conCampo = snap.docs.filter((d) => campo in d.data());
          const conDato = conCampo.filter((d) => String(d.data()[campo] ?? '').trim() !== '');
          return { campo, conCampo: conCampo.length, conDato: conDato.length };
        });
        return { titulo, total: snap.size, filas };
      } catch (error) {
        console.error(`No se pudo revisar ${coleccion}:`, error);
        return { titulo, error: true };
      }
    }));
    setResultado(grupos);
    setRevisando(false);
  };

  return (
    <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden max-w-4xl mt-8">
      <div className="bg-[#F4F7F7] px-8 py-5 border-b border-gray-100 flex items-center gap-3">
        <AlertTriangle className="w-5 h-5 text-[#2D6A6A]" />
        <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[16px]">Datos viejos en los perfiles</h2>
      </div>
      <div className="p-8 space-y-6">
        <p className="text-[#666666] text-[15px] font-medium">
          Cuenta cuántos perfiles guardan datos que ya no se usan. No muestra datos personales ni borra nada.
        </p>
        <button
          type="button" onClick={revisar} disabled={revisando} aria-busy={revisando}
          className="px-8 py-4 rounded-2xl font-black text-[12px] uppercase tracking-widest bg-[#1A3D3D] text-white hover:bg-[#2D6A6A] transition-all flex items-center gap-2 disabled:opacity-50"
        >
          {revisando ? <><CirculoCarga className="w-5 h-5" /> Revisando...</> : 'Revisar ahora'}
        </button>
        {resultado?.map((grupo) => (
          <div key={grupo.titulo} className="border-t border-gray-100 pt-5">
            <h3 className="text-[#1A3D3D] font-bold text-[15px] mb-3">
              {grupo.titulo}{!grupo.error && ` (${grupo.total} perfiles)`}
            </h3>
            {grupo.error ? (
              <p className="text-[#666666] text-[15px] md:text-[13px]">No se pudo leer: las reglas de Firebase no dan permiso.</p>
            ) : grupo.filas.map((f) => (
              <div key={f.campo} className="flex justify-between gap-4 py-1.5 text-[15px] md:text-[13px]">
                <span className="text-[#666666]">{NOMBRE_CAMPO[f.campo]}</span>
                <span className="text-[#1A3D3D] font-bold text-right">
                  {f.conDato} con dato{f.conCampo > f.conDato && ` · ${f.conCampo - f.conDato} vacíos`}
                </span>
              </div>
            ))}
          </div>
        ))}
        {aviso && <p role="status" className="text-[#1A3D3D] font-bold text-[15px]">{aviso}</p>}
        {hayParaBorrar && !confirmando && (
          <button
            type="button" onClick={() => setConfirmando(true)}
            className="px-8 py-4 rounded-2xl font-black text-[12px] uppercase tracking-widest border border-red-200 text-red-600 hover:bg-red-50 transition-all"
          >
            Borrar datos viejos de profesionales
          </button>
        )}
        {hayParaBorrar && confirmando && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-5 space-y-4">
            <p className="text-[#333333] text-[15px] font-medium">
              Se borran la copia del mail de acceso y los campos viejos de contraseña y teléfono. No se puede deshacer.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button" onClick={borrar} disabled={borrando} aria-busy={borrando}
                className="px-6 py-3 rounded-2xl font-black text-[12px] uppercase tracking-widest bg-red-600 text-white hover:bg-red-700 flex items-center gap-2 disabled:opacity-50"
              >
                {borrando ? <><CirculoCarga className="w-5 h-5" /> Borrando...</> : 'Sí, borrar'}
              </button>
              <button
                type="button" onClick={() => setConfirmando(false)} disabled={borrando}
                className="px-6 py-3 rounded-2xl font-black text-[12px] uppercase tracking-widest bg-white border border-gray-200 text-[#666666] disabled:opacity-50"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
export default function Configuracion() {
  const [config, setConfig] = useState({
    mostrarBanner: false,
    textoBanner: '',
    comisionCapacitaciones: '10',
    emailSoporte: '',
    instagramUrl: '',
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const docSnap = await getDoc(doc(db, 'settings', 'globales'));
        if (docSnap.exists()) {
          setConfig(prev => ({ ...prev, ...docSnap.data() }));
        }
      } catch (error) {
        console.error("Error cargando configuración:", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchConfig();
  }, []);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setConfig(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleGuardar = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'globales'), config);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (error) {
      console.error("Error guardando:", error);
      alert("Hubo un error al guardar.");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) return (
    <div className="flex justify-center py-20">
      <CirculoCarga className="w-8 h-8" marca />
    </div>
  );

  return (
    <div className="animate-in fade-in duration-500 pb-24">
      <div className="mb-8">
        <h1 className="text-[28px] font-black font-['Montserrat'] text-[#1A3D3D] tracking-tight mb-2 flex items-center gap-3">
          <Settings className="w-8 h-8 text-[#2D6A6A]" /> Configuración Global
        </h1>
        <p className="text-[#666666] text-[15px] font-medium">
          Ajustá las variables principales y el estado general de la plataforma.
        </p>
      </div>

      <form onSubmit={handleGuardar} className="space-y-8 max-w-4xl">
        
        {/* TARJETA 1: Estado y Avisos */}
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="bg-[#F4F7F7] px-8 py-5 border-b border-gray-100 flex items-center gap-3">
            <Globe className="w-5 h-5 text-[#2D6A6A]" />
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[16px]">Estado y Avisos</h2>
          </div>
          
          <div className="p-8 space-y-8">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[#1A3D3D] font-bold text-[15px] flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#4DB6AC]" /> Banner de Anuncios
                </h3>
                <label className="relative inline-flex items-center cursor-pointer">
                  <span className="mr-3 text-[12px] font-bold uppercase tracking-widest text-[#666666]">
                    {config.mostrarBanner ? 'Activado' : 'Oculto'}
                  </span>
                  <input type="checkbox" name="mostrarBanner" checked={config.mostrarBanner} onChange={handleChange} className="sr-only peer" />
                  <div className="w-11 h-6 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#2D6A6A]"></div>
                </label>
              </div>
              <div className={`transition-opacity duration-300 ${config.mostrarBanner ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
                <label className="block text-[11px] font-bold text-[#666666] uppercase tracking-widest mb-2">Texto del Banner</label>
                <input 
                  type="text" name="textoBanner" value={config.textoBanner} onChange={handleChange}
                  placeholder="Ej: Mantenimiento programado este domingo..."
                  className="w-full bg-[#F4F7F7] border border-gray-200 rounded-2xl px-5 py-4 text-[14px] font-medium focus:outline-none focus:border-[#2D6A6A] focus:bg-white text-[#333333] transition-all"
                />
              </div>
            </div>
          </div>
        </div>

        {/* TARJETA 2: Comisión */}
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="bg-[#F4F7F7] px-8 py-5 border-b border-gray-100 flex items-center gap-3">
            <CreditCard className="w-5 h-5 text-[#2D6A6A]" />
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[16px]">Comisión por Capacitación</h2>
          </div>
          <div className="p-8">
            <div className="max-w-md">
              <label className="block text-[11px] font-bold text-[#666666] uppercase tracking-widest mb-2">Porcentaje que retiene Portal Veterinario (%)</label>
              <div className="relative">
                <input 
                  type="number" name="comisionCapacitaciones" value={config.comisionCapacitaciones} onChange={handleChange} min="1" max="50"
                  className="w-full bg-[#F4F7F7] border border-gray-200 rounded-2xl px-5 py-4 text-[16px] font-black focus:outline-none focus:border-[#2D6A6A] focus:bg-white text-[#1A3D3D] transition-all"
                />
                <span className="absolute right-5 top-1/2 -translate-y-1/2 text-[#666666] font-bold text-lg">%</span>
              </div>
              <p className="text-[12px] text-[#666666] mt-2 font-medium">Actualmente el organizador recibe el {100 - Number(config.comisionCapacitaciones || 10)}% del precio por cada alumno inscripto.</p>
            </div>
          </div>
        </div>

        {/* TARJETA 3: Contacto */}
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="bg-[#F4F7F7] px-8 py-5 border-b border-gray-100 flex items-center gap-3">
            <Mail className="w-5 h-5 text-[#2D6A6A]" />
            <h2 className="font-['Montserrat'] font-black text-[#1A3D3D] text-[16px]">Datos de Contacto Públicos</h2>
          </div>
          {/* Estos dos datos se muestran en el pie de página del sitio. Vacíos = quedan los de siempre. */}
          <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-[11px] font-bold text-[#666666] uppercase tracking-widest mb-2">Email de Soporte</label>
              <input type="email" name="emailSoporte" value={config.emailSoporte} onChange={handleChange} placeholder="portalveterinario.ar@gmail.com"
                className="w-full bg-[#F4F7F7] border border-gray-200 rounded-2xl px-5 py-4 text-[14px] font-medium focus:outline-none focus:border-[#2D6A6A] focus:bg-white text-[#333333] transition-all" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#666666] uppercase tracking-widest mb-2">Instagram</label>
              <input type="url" name="instagramUrl" value={config.instagramUrl} onChange={handleChange} placeholder="https://www.instagram.com/portalveterinario.ar/"
                className="w-full bg-[#F4F7F7] border border-gray-200 rounded-2xl px-5 py-4 text-[14px] font-medium focus:outline-none focus:border-[#2D6A6A] focus:bg-white text-[#333333] transition-all" />
            </div>
          </div>
        </div>

        {/* Barra flotante de guardado */}
        <div className="fixed bottom-0 left-0 right-0 lg:left-72 bg-white/80 backdrop-blur-md border-t border-gray-200 p-4 md:p-6 flex justify-end z-40">
          <button aria-busy={isSaving} 
            type="submit" disabled={isSaving || saved}
            className={`w-full sm:w-auto px-8 py-4 rounded-2xl font-black text-[12px] uppercase tracking-widest transition-all duration-300 shadow-xl flex items-center justify-center gap-2 ${
              saved ? 'bg-[#4DB6AC] text-white' : 'bg-[#1A3D3D] text-white hover:bg-[#2D6A6A] hover:-translate-y-1'
            } disabled:opacity-50`}
          >
            {isSaving ? <><CirculoCarga className="w-5 h-5" /> Guardando...</> : 
             saved ? <><Check className="w-5 h-5" /> ¡Guardado!</> : 
             <><Save className="w-5 h-5" /> Guardar Configuraciones</>}
          </button>
        </div>
      </form>

      <RevisionDatosViejos />
    </div>
  );
}