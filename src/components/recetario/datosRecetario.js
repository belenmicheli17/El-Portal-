// Arma lo que va escrito en el recetario a partir del perfil.
// La hoja (HojaRecetario.jsx) es la misma para todos: para sumar otro rol
// (por ejemplo, clínicas) solo hay que escribir otra función como esta.

const SITIO = 'https://www.portalveterinario.ar';

// Lo que cada veterinario puede elegir mostrar u ocultar.
// Nombre y matrícula van siempre (sin eso no es un recetario) y el QR también.
// La nota libre aparece solo si escriben algo.
export const OPCIONES_PROFESIONAL = [
  { id: 'especialidad', label: 'Especialidad' },
  { id: 'matricula2', label: 'Segunda matrícula' },
  { id: 'mail', label: 'Mail' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'provincia', label: 'Provincia' },
];

// La palabra "veterinario/a" va siempre. Sale del perfil (tituloGenero) y se puede cambiar.
export const TITULOS = { veterinaria: 'Veterinaria', veterinario: 'Veterinario', neutro: 'Veterinaria/o' };

export const MOSTRAR_POR_DEFECTO = {
  especialidad: true, matricula2: false, mail: true, whatsapp: false, provincia: false,
};

export const LARGO_NOTA = 120;

// Letras posibles para el nombre. "escala" compensa que algunas cursivas se ven más chicas.
export const LETRAS_NOMBRE = {
  clasica: { label: 'Clásica', familia: "'Lora', serif", escala: 1 },
  caligrafica: { label: 'Caligráfica', familia: "'Pinyon Script', cursive", escala: 1.15 },
  cursiva: { label: 'Cursiva clara', familia: "'Dancing Script', cursive", escala: 1.03 },
  retro: { label: 'Cursiva firme', familia: "'Niconne', cursive", escala: 1.15 },
};

const limpio = (t) => (t || '').trim().replace(/\s+/g, ' ');
const matricula = (tipo, numero) => (limpio(numero) ? `${(tipo || 'MP') === 'MN' ? 'M.N.' : 'M.P.'} ${limpio(numero)}` : '');

export function recetarioProfesional(perfil, mostrar = MOSTRAR_POR_DEFECTO) {
  const matriculas = [
    matricula(perfil.tipoMatricula, perfil.matricula),
    mostrar.matricula2 ? matricula(perfil.tipoMatricula2, perfil.matricula2) : '',
  ].filter(Boolean).join('  ·  ');

  return {
    titulo: TITULOS[perfil.tituloGenero] || TITULOS.neutro,
    linea1: limpio(perfil.nombre),
    linea2: limpio(perfil.apellido),
    bajada: mostrar.especialidad ? limpio(perfil.especialidad) : '',
    destacado: matriculas,
    contacto: [
      { icono: 'mail', texto: mostrar.mail ? limpio(perfil.emailContacto) : '' },
      { icono: 'telefono', texto: mostrar.whatsapp ? limpio(perfil.whatsappNum) : '' },
      // "Tierra del Fuego, Antártida e Islas..." queda en "Tierra del Fuego"
      { icono: 'provincia', texto: mostrar.provincia ? limpio(perfil.provincia).split(',')[0] : '' },
    ].filter((c) => c.texto),
    // El "desde=recetario" queda impreso: sirve para contar después cuánta gente entra por el QR
    qrUrl: `${SITIO}/${perfil.slug ? `profesional/${perfil.slug}` : 'cartilla'}?desde=recetario`,
    nota: limpio(perfil.notaRecetario).slice(0, LARGO_NOTA),
  };
}
