/** Abre el diálogo de impresión del navegador: ahí se imprime o se elige «Guardar como PDF». La hoja sale sin botones ni reproductor (ver `@media print`). */
export function ImprimirBoton({ texto = 'Imprimir / guardar como PDF' }: { texto?: string }) {
  return (
    <button className="no-imprimir" onClick={() => window.print()} title="Se abre el diálogo de impresión; ahí se puede elegir «Guardar como PDF»">
      {texto}
    </button>
  );
}
