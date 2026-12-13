import { KeyboardEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react';

export interface OpcionMenu {
  texto: ReactNode;
  /** Clases del ícono Font Awesome sin el prefijo 'fas', ej. 'fa-heart-pulse text-danger' */
  icono?: string;
  onClick: () => void;
  activo?: boolean;
  peligro?: boolean;
  deshabilitado?: boolean;
  /** Dibuja un separador antes de la opción */
  separadorAntes?: boolean;
  /** Contenido adicional alineado a la derecha (ej. un contador) */
  extra?: ReactNode;
}

/** Mueve el foco entre las opciones con las flechas, Inicio y Fin (patrón ARIA de menú) */
export function navegarConTeclado(e: KeyboardEvent<HTMLElement>, lista: HTMLElement | null) {
  if (!lista || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
  const items = [...lista.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)')];
  if (!items.length) return;
  e.preventDefault();
  const actual = items.indexOf(document.activeElement as HTMLButtonElement);
  const siguiente =
    e.key === 'Home' ? 0
    : e.key === 'End' ? items.length - 1
    : e.key === 'ArrowDown' ? (actual + 1) % items.length
    : (actual - 1 + items.length) % items.length;
  items[siguiente].focus();
}

/**
 * Lista de opciones con el marcado estándar del sistema:
 * <ul class="dropdown-menu show" role="menu"><li><button role="menuitem" class="dropdown-item"><i class="fas ...">
 */
export function ListaMenu({
  opciones, abierto, encabezado, className = '', listaRef, onElegir, onKeyDown, id, etiqueta,
}: {
  opciones: OpcionMenu[];
  abierto: boolean;
  encabezado?: ReactNode;
  className?: string;
  listaRef?: React.Ref<HTMLUListElement>;
  onElegir?: () => void;
  onKeyDown?: (e: KeyboardEvent<HTMLUListElement>) => void;
  id?: string;
  etiqueta?: string;
}) {
  return (
    <ul id={id} ref={listaRef} className={clases('dropdown-menu', abierto && 'show', className)} role="menu" aria-label={etiqueta} onKeyDown={onKeyDown}>
      {encabezado && (
        <li>
          <h6 className="dropdown-header">{encabezado}</h6>
        </li>
      )}
      {opciones.map((o, i) => (
        <MenuItem key={i} opcion={o} onElegir={onElegir} />
      ))}
    </ul>
  );
}

function MenuItem({ opcion: o, onElegir }: { opcion: OpcionMenu; onElegir?: () => void }) {
  return (
    <>
      {o.separadorAntes && (
        <li>
          <hr className="dropdown-divider" />
        </li>
      )}
      <li>
        <button
          type="button"
          role="menuitem"
          className={clases('dropdown-item d-flex align-items-center', o.activo && 'active', o.peligro && 'text-danger')}
          aria-current={o.activo ? 'page' : undefined}
          disabled={o.deshabilitado}
          onClick={() => {
            o.onClick();
            onElegir?.();
          }}
        >
          {o.icono && <i className={`fas ${o.icono} fa-fw me-2`} aria-hidden="true" />}
          <span className="flex-grow-1 text-truncate">{o.texto}</span>
          {o.extra}
        </button>
      </li>
    </>
  );
}

const clases = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

let contador = 0;

/** Botón con menú desplegable controlado por React (cierra con clic fuera, Escape o al elegir) */
export function MenuDesplegable({
  boton, claseBoton = 'btn btn-sm btn-outline-secondary dropdown-toggle', opciones, encabezado, alinearFin, deshabilitado, etiqueta, contenedor = 'div',
}: {
  boton: ReactNode;
  claseBoton?: string;
  opciones: OpcionMenu[];
  encabezado?: ReactNode;
  alinearFin?: boolean;
  deshabilitado?: boolean;
  etiqueta?: string;
  contenedor?: 'div' | 'li';
}) {
  const [abierto, setAbierto] = useState(false);
  const [id] = useState(() => `menu-${++contador}`);
  const raiz = useRef<HTMLElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const disparador = useRef<HTMLButtonElement>(null);

  const cerrar = useCallback((devolverFoco = false) => {
    setAbierto(false);
    if (devolverFoco) disparador.current?.focus();
  }, []);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) cerrar();
    };
    document.addEventListener('mousedown', fuera);
    // Al abrir, el foco pasa a la primera opción habilitada
    lista.current?.querySelector<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)')?.focus();
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierto, cerrar]);

  const teclas = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cerrar(true);
    } else if (e.key === 'Tab') {
      cerrar();
    } else {
      navegarConTeclado(e, lista.current);
    }
  };

  const Contenedor = contenedor;
  return (
    <Contenedor ref={raiz as React.Ref<HTMLDivElement & HTMLLIElement>} className={clases('dropdown', contenedor === 'li' && 'nav-item')}>
      <button
        ref={disparador}
        type="button"
        className={clases(claseBoton, abierto && 'show')}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={id}
        aria-label={etiqueta}
        disabled={deshabilitado}
        onClick={() => setAbierto((a) => !a)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !abierto) {
            e.preventDefault();
            setAbierto(true);
          }
        }}
      >
        {boton}
      </button>
      <ListaMenu
        id={id}
        listaRef={lista}
        opciones={opciones}
        abierto={abierto}
        encabezado={encabezado}
        etiqueta={etiqueta}
        className={clases('shadow', alinearFin && 'dropdown-menu-end')}
        onElegir={() => cerrar(true)}
        onKeyDown={teclas}
      />
    </Contenedor>
  );
}
