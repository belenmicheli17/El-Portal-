// Etiqueta del rol: cada tipo de cuenta con su color suave.
// La usan Gestión de usuarios, el Dashboard del panel y el ecosistema de admin.
export const ESTILO_ROL = {
  profesional: { texto: 'Profesional', clase: 'bg-[#2D6A6A]/10 text-[#2D6A6A]' },
  clinica: { texto: 'Clínica', clase: 'bg-[#4DB6AC]/15 text-[#1F7A70]' },
  alumnx: { texto: 'Estudiante', clase: 'bg-rose-50 text-rose-500' },
  proveedor: { texto: 'Proveedor', clase: 'bg-purple-50 text-purple-500' },
  admin: { texto: 'Admin', clase: 'bg-[#FF9800]/10 text-[#C77700]' }
};
export const estiloRol = (rol) => ESTILO_ROL[rol] || { texto: rol || 'Sin rol', clase: 'bg-gray-100 text-[#666666]' };
