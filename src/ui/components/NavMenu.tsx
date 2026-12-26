import { useEffect, useRef, useState } from 'react';
import type { Entrada } from '../buscador';
import { usePersistentLibrary } from '../hooks';
import { GROUPS, pageLabel } from '../nav';
import { userTunes } from '../repertorioTemas';

/**
 * Menú desplegable de pantallas, en lugar de pestañas: un solo botón con el nombre de la pantalla donde estás; al tocarlo se abre la
 * lista de todas, agrupadas, y elegir una lo cierra. Se cierra también con Escape o tocando afuera.
 */
export function NavMenu({ page }: { page: string }) {
  const [open, setOpen] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);

  // cambiar de pantalla (con el menú o con un enlace de adentro de la app) lo cierra
  useEffect(() => setOpen(false), [page]);

  useEffect(() => {
    if (!open) return;
    const afuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setOpen(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        boton.current?.focus();
      }
    };
    document.addEventListener('pointerdown', afuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', afuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [open]);

  // el índice viaja recién al abrir el menú
  const [lib] = usePersistentLibrary();
  const [texto, setTexto] = useState('');
  const [hallados, setHallados] = useState<Entrada[]>([]);
  useEffect(() => {
    if (!open) return setTexto('');
    let vivo = true;
    void import('../buscador').then((b) => vivo && setHallados(b.buscarFuncion(texto, userTunes(lib)))).catch(() => undefined);
    return () => { vivo = false; };
  }, [open, texto, lib]);
  const busca = texto.trim() !== '';

  const actual = pageLabel(page);
  return (
    <nav className="menuwrap" ref={caja} aria-label="Secciones">
      <button
        ref={boton}
        className={`menubtn ${open ? 'on' : ''}`}
        aria-expanded={open}
        aria-controls="menu-pantallas"
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden>☰</span> <span className="menuactual">{actual}</span>
        <span className="sr"> (menú de pantallas)</span> <span aria-hidden>{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div id="menu-pantallas" className="menupanel">
          <div className="menubuscar">
            <input type="search" value={texto} placeholder="¿Qué querés hacer?" aria-label="Buscar una función o un tema" onChange={(e) => setTexto(e.target.value)} />
            {busca && (hallados.length ? (
              <ul aria-label="Resultados">{hallados.map((h) => <li key={h.titulo}><a href={h.href} onClick={() => setOpen(false)}>{h.titulo}</a></li>)}</ul>
            ) : <p className="muted small" role="status">Nada con esas palabras. Probá con otra.</p>)}
          </div>
          {!busca && GROUPS.map((g) => (
            <div key={g.id} className="menugrupo">
              <p className="menutit">{g.label}</p>
              <ul>
                {g.pages.map(([id, label]) => (
                  <li key={id}>
                    <a href={`#/${id}`} className={id === page ? 'on' : ''} aria-current={id === page ? 'page' : undefined}>
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </nav>
  );
}
