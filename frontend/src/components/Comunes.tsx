import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { descargar } from '../api/cliente';
import { useAuth } from '../auth/AuthContext';
import { useToast } from './Toasts';
import { COLOR_ESTADO, etiqueta, hoy, sumarDias } from '../utils/formato';

export function Cargando({ pantallaCompleta, texto = 'Cargando...' }: { pantallaCompleta?: boolean; texto?: string }) {
  return (
    <div className={`d-flex align-items-center justify-content-center text-secondary ${pantallaCompleta ? 'vh-100' : 'py-5'}`}>
      <div className="spinner-border spinner-border-sm me-2" role="status" />
      {texto}
    </div>
  );
}

export function Encabezado({ titulo, icono, subtitulo, children }: { titulo: string; icono: string; subtitulo?: string; children?: ReactNode }) {
  return (
    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h1 className="h4 mb-0">
          <i className={`fa-solid ${icono} text-primary me-2`} />
          {titulo}
        </h1>
        {subtitulo && <div className="text-secondary small">{subtitulo}</div>}
      </div>
      <div className="d-flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Insignia({ valor, texto }: { valor: string; texto?: string }) {
  return <span className={`badge text-bg-${COLOR_ESTADO[valor] ?? 'secondary'}`}>{texto ?? etiqueta(valor)}</span>;
}

export function Paginacion({
  pagina, totalPaginas, total, onCambiar,
}: { pagina: number; totalPaginas: number; total: number; onCambiar: (p: number) => void }) {
  if (total === 0) return null;
  return (
    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2 small">
      <span className="text-secondary">{total} registro(s)</span>
      <div className="btn-group btn-group-sm">
        <button className="btn btn-outline-secondary" disabled={pagina <= 1} onClick={() => onCambiar(1)} title="Primera">
          <i className="fa-solid fa-angles-left" />
        </button>
        <button className="btn btn-outline-secondary" disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)} title="Anterior">
          <i className="fa-solid fa-angle-left" />
        </button>
        <span className="btn btn-outline-secondary disabled">
          {pagina} / {totalPaginas}
        </span>
        <button className="btn btn-outline-secondary" disabled={pagina >= totalPaginas} onClick={() => onCambiar(pagina + 1)} title="Siguiente">
          <i className="fa-solid fa-angle-right" />
        </button>
        <button className="btn btn-outline-secondary" disabled={pagina >= totalPaginas} onClick={() => onCambiar(totalPaginas)} title="Última">
          <i className="fa-solid fa-angles-right" />
        </button>
      </div>
    </div>
  );
}

/** Caja de búsqueda con retardo para no consultar en cada tecla */
export function Buscador({ valor, onCambiar, placeholder = 'Buscar...' }: { valor: string; onCambiar: (v: string) => void; placeholder?: string }) {
  const [texto, setTexto] = useState(valor);
  useEffect(() => setTexto(valor), [valor]);
  useEffect(() => {
    const t = setTimeout(() => texto !== valor && onCambiar(texto), 350);
    return () => clearTimeout(t);
  }, [texto, valor, onCambiar]);
  return (
    <div className="input-group input-group-sm" style={{ maxWidth: 320 }}>
      <span className="input-group-text">
        <i className="fa-solid fa-magnifying-glass" />
      </span>
      <input className="form-control" value={texto} placeholder={placeholder} onChange={(e) => setTexto(e.target.value)} />
    </div>
  );
}

export function Modal({
  titulo, abierto, onCerrar, children, pie, tamano = 'lg',
}: { titulo: ReactNode; abierto: boolean; onCerrar: () => void; children: ReactNode; pie?: ReactNode; tamano?: 'sm' | 'lg' | 'xl' }) {
  useEffect(() => {
    if (!abierto) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar();
    document.addEventListener('keydown', esc);
    document.body.classList.add('modal-open');
    return () => {
      document.removeEventListener('keydown', esc);
      document.body.classList.remove('modal-open');
    };
  }, [abierto, onCerrar]);
  if (!abierto) return null;
  return (
    <>
      <div className="modal d-block" tabIndex={-1} role="dialog" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
        <div className={`modal-dialog modal-${tamano} modal-dialog-scrollable modal-fullscreen-sm-down`}>
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title">{titulo}</h5>
              <button type="button" className="btn-close" aria-label="Cerrar" onClick={onCerrar} />
            </div>
            <div className="modal-body">{children}</div>
            {pie && <div className="modal-footer">{pie}</div>}
          </div>
        </div>
      </div>
      <div className="modal-backdrop show" />
    </>
  );
}

/** Confirmación con motivo obligatorio opcional (anulaciones, cancelaciones) */
export function Confirmar({
  abierto, titulo, mensaje, pedirMotivo, textoBoton = 'Confirmar', peligro = true, procesando, onConfirmar, onCerrar,
}: {
  abierto: boolean; titulo: string; mensaje: ReactNode; pedirMotivo?: boolean; textoBoton?: string; peligro?: boolean;
  procesando?: boolean; onConfirmar: (motivo: string) => void; onCerrar: () => void;
}) {
  const [motivo, setMotivo] = useState('');
  useEffect(() => {
    if (abierto) setMotivo('');
  }, [abierto]);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    onConfirmar(motivo.trim());
  };
  return (
    <Modal titulo={titulo} abierto={abierto} onCerrar={onCerrar} tamano="sm">
      <form onSubmit={enviar}>
        <div className="mb-3">{mensaje}</div>
        {pedirMotivo && (
          <div className="mb-3">
            <label className="form-label">Motivo *</label>
            <textarea className="form-control" rows={2} required minLength={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus />
          </div>
        )}
        <div className="d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-light" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" className={`btn btn-${peligro ? 'danger' : 'primary'}`} disabled={procesando}>
            {procesando && <span className="spinner-border spinner-border-sm me-1" />}
            {textoBoton}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Filtro de rango de fechas con atajos */
export function FiltroFechas({ desde, hasta, onCambiar }: { desde: string; hasta: string; onCambiar: (d: string, h: string) => void }) {
  const h = hoy();
  const atajos: [string, string, string][] = [
    ['Hoy', h, h],
    ['7 días', sumarDias(h, -6), h],
    ['30 días', sumarDias(h, -29), h],
    ['Este mes', `${h.slice(0, 8)}01`, h],
    ['90 días', sumarDias(h, -89), h],
    ['Año', `${h.slice(0, 4)}-01-01`, h],
  ];
  return (
    <div className="d-flex flex-wrap align-items-center gap-2">
      <div className="input-group input-group-sm" style={{ width: 'auto' }}>
        <span className="input-group-text">Desde</span>
        <input type="date" className="form-control" value={desde} max={hasta || undefined} onChange={(e) => onCambiar(e.target.value, hasta)} />
        <span className="input-group-text">Hasta</span>
        <input type="date" className="form-control" value={hasta} min={desde || undefined} onChange={(e) => onCambiar(desde, e.target.value)} />
      </div>
      <div className="dropdown">
        <button className="btn btn-sm btn-outline-secondary dropdown-toggle" data-bs-toggle="dropdown" type="button">
          <i className="fa-regular fa-calendar me-1" />
          Rango
        </button>
        <ul className="dropdown-menu">
          {atajos.map(([t, d, hh]) => (
            <li key={t}>
              <button className="dropdown-item" type="button" onClick={() => onCambiar(d, hh)}>
                {t}
              </button>
            </li>
          ))}
          <li><hr className="dropdown-divider" /></li>
          <li>
            <button className="dropdown-item" type="button" onClick={() => onCambiar('', '')}>
              Todas las fechas
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}

/** Botón desplegable para exportar a Excel o PDF (solo con permiso reportes:ver) */
export function BotonExportar({ reporte, params = {} }: { reporte: string; params?: Record<string, unknown> }) {
  const { puede } = useAuth();
  const toast = useToast();
  const [ocupado, setOcupado] = useState(false);
  if (!puede('reportes:ver')) return null;
  const exportar = async (formato: 'xlsx' | 'pdf') => {
    setOcupado(true);
    try {
      const limpios = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null));
      await descargar(`/reportes/${reporte}`, { ...limpios, formato });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo exportar');
    } finally {
      setOcupado(false);
    }
  };
  return (
    <div className="dropdown">
      <button className="btn btn-sm btn-outline-success dropdown-toggle" data-bs-toggle="dropdown" disabled={ocupado} type="button">
        {ocupado ? <span className="spinner-border spinner-border-sm me-1" /> : <i className="fa-solid fa-file-export me-1" />}
        Exportar
      </button>
      <ul className="dropdown-menu dropdown-menu-end">
        <li>
          <button className="dropdown-item" type="button" onClick={() => exportar('xlsx')}>
            <i className="fa-solid fa-file-excel text-success me-2" />
            Excel (.xlsx)
          </button>
        </li>
        <li>
          <button className="dropdown-item" type="button" onClick={() => exportar('pdf')}>
            <i className="fa-solid fa-file-pdf text-danger me-2" />
            PDF
          </button>
        </li>
      </ul>
    </div>
  );
}

export function Vacio({ texto = 'No hay registros para mostrar.', icono = 'fa-inbox' }: { texto?: string; icono?: string }) {
  return (
    <div className="text-center text-secondary py-5">
      <i className={`fa-solid ${icono} fa-2x mb-2 opacity-50`} />
      <div>{texto}</div>
    </div>
  );
}

export function Dato({ etiqueta: et, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="mb-2">
      <div className="text-secondary small">{et}</div>
      <div className="fw-medium">{children || <span className="text-secondary">—</span>}</div>
    </div>
  );
}
