import React, { useState } from 'react';

// Zona para "arrastrar y soltar" archivos. Se usa en todos los lugares donde se adjunta algo.
// Lo que se suelta pasa por la MISMA función que se usa al elegir el archivo (mismas validaciones).

const traeArchivos = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');

// Si se suelta un archivo afuera de una zona, frenamos al navegador:
// si no, abre el archivo y se pierde lo que la persona estaba escribiendo.
if (typeof window !== 'undefined') {
  window.addEventListener('dragover', (e) => {
    if (!traeArchivos(e) || e.defaultPrevented) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'none';
  });
  window.addEventListener('drop', (e) => { if (traeArchivos(e)) e.preventDefault(); });
}

// ¿El tipo del archivo está entre los que acepta el "accept" del input?
const tipoSirve = (archivo, accept) => accept.split(',').some((tipo) => (
  tipo.endsWith('/*') ? archivo.type.startsWith(tipo.slice(0, -1)) : archivo.type === tipo
));

const avisoDeTipo = (accept) => {
  if (accept === 'application/pdf') return 'Ese archivo no sirve: tiene que ser un PDF.';
  if (accept.includes('application/pdf')) return 'Ese archivo no sirve: tiene que ser una foto (JPG o PNG) o un PDF.';
  return 'Ese archivo no sirve: tiene que ser una imagen (JPG o PNG).';
};

export default function ZonaArrastre({
  as = 'div', // qué elemento dibuja: label, div o button
  onArchivos, // la misma función del onChange del input
  onRechazo, // cómo avisa la página que el archivo no sirve
  accept = 'image/*',
  multiple = false,
  max, // tope de archivos, solo si la función no lo controla
  bloqueada = false, // mientras se está subiendo algo
  claseEncima = 'border-[#2D6A6A]! bg-[#2D6A6A]/5!',
  className = '',
  children,
  ...resto
}) {
  const Etiqueta = as;
  const [encima, setEncima] = useState(false);

  const alPasarPorEncima = (e) => {
    if (!traeArchivos(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = bloqueada ? 'none' : 'copy';
    setEncima(!bloqueada);
  };

  const alSalir = (e) => {
    // Pasar de un elemento a otro de adentro no cuenta como salir
    if (!e.currentTarget.contains(e.relatedTarget)) setEncima(false);
  };

  const alSoltar = (e) => {
    if (!traeArchivos(e)) return;
    e.preventDefault();
    setEncima(false);
    if (bloqueada) return;
    const soltados = Array.from(e.dataTransfer.files);
    if (!soltados.length) return;
    const validos = soltados.filter((archivo) => tipoSirve(archivo, accept));
    if (!validos.length) { onRechazo(avisoDeTipo(accept)); return; }
    const elegidos = validos.slice(0, multiple ? max : 1);
    onArchivos({ target: { files: elegidos, value: '' } });
    if (multiple && validos.length < soltados.length) onRechazo(`Algunos archivos no se subieron. ${avisoDeTipo(accept)}`);
  };

  return (
    <Etiqueta
      {...resto}
      className={`${className} ${encima ? claseEncima : ''}`}
      onDragEnter={alPasarPorEncima}
      onDragOver={alPasarPorEncima}
      onDragLeave={alSalir}
      onDrop={alSoltar}
    >
      {children}
    </Etiqueta>
  );
}

// El agregado "o arrastrar": solo se ve con mouse (compu); en celular no aparece.
// "linea" lo pone chiquito en un renglón aparte, para los cuadraditos.
export function OArrastrar({ linea = false, texto = 'o arrastrar' }) {
  if (linea) return <span className="hidden pointer-fine:block text-[10px] font-semibold normal-case tracking-normal leading-tight text-center">{texto}</span>;
  return <span className="hidden pointer-fine:inline"> {texto}</span>;
}
