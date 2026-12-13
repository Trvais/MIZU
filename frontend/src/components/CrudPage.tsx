import { FormEvent, ReactNode, useCallback, useState } from 'react';
import { http, useLista, useMutacion } from '../api/hooks';
import { useAuth } from '../auth/AuthContext';
import { BotonExportar, Buscador, Cargando, Confirmar, Encabezado, Modal, Paginacion, Vacio } from './Comunes';

export interface Campo {
  nombre: string;
  etiqueta: string;
  tipo?: 'text' | 'email' | 'number' | 'select' | 'checkbox' | 'textarea' | 'password';
  opciones?: { valor: string | number; texto: string }[];
  requerido?: boolean;
  /** Ancho en columnas de Bootstrap (1-12) */
  col?: number;
  /** Convierte a número (o null si está vacío) al enviar */
  numerico?: boolean;
  paso?: string;
  min?: number;
  ayuda?: string;
  placeholder?: string;
  soloCrear?: boolean;
  visible?: (valores: Valores) => boolean;
}

export interface ColumnaTabla<T> {
  titulo: string;
  render: (r: T) => ReactNode;
  clase?: string;
}

export type Valores = Record<string, string | boolean>;

interface Props<T extends { id: number; activo?: boolean }> {
  titulo: string;
  icono: string;
  endpoint: string;
  /** Módulo de permisos (ver/crear/editar/eliminar) */
  modulo: string;
  nombreEntidad: string;
  columnas: ColumnaTabla<T>[];
  campos: Campo[];
  valoresIniciales: Valores;
  aFormulario?: (r: T) => Valores;
  etiquetaRegistro: (r: T) => string;
  paramsExtra?: Record<string, unknown>;
  filtros?: ReactNode;
  acciones?: (r: T) => ReactNode;
  reporte?: string;
  embebido?: boolean;
  subtitulo?: string;
}

function convertir(campos: Campo[], v: Valores) {
  const salida: Record<string, unknown> = {};
  for (const c of campos) {
    if (!(c.nombre in v)) continue;
    const valor = v[c.nombre];
    if (c.tipo === 'checkbox') salida[c.nombre] = !!valor;
    else if (c.numerico || c.tipo === 'number') salida[c.nombre] = valor === '' || valor === undefined ? null : Number(valor);
    else salida[c.nombre] = typeof valor === 'string' ? valor.trim() : valor;
  }
  return salida;
}

export function CampoFormulario({ c, valores, setValor, editando }: { c: Campo; valores: Valores; setValor: (n: string, v: string | boolean) => void; editando: boolean }) {
  if (c.visible && !c.visible(valores)) return null;
  const valor = valores[c.nombre] ?? '';
  const id = `campo-${c.nombre}`;
  const deshabilitado = c.soloCrear && editando;
  return (
    <div className={`col-12 col-md-${c.col ?? 6}`}>
      {c.tipo === 'checkbox' ? (
        <div className="form-check form-switch mt-md-4">
          <input id={id} className="form-check-input" type="checkbox" checked={!!valor} onChange={(e) => setValor(c.nombre, e.target.checked)} />
          <label htmlFor={id} className="form-check-label">{c.etiqueta}</label>
        </div>
      ) : (
        <>
          <label htmlFor={id} className="form-label small mb-1">
            {c.etiqueta} {c.requerido && <span className="text-danger">*</span>}
          </label>
          {c.tipo === 'select' ? (
            <select id={id} className="form-select form-select-sm" value={String(valor)} required={c.requerido} disabled={deshabilitado} onChange={(e) => setValor(c.nombre, e.target.value)}>
              <option value="">{c.placeholder ?? 'Seleccione...'}</option>
              {c.opciones?.map((o) => (
                <option key={o.valor} value={o.valor}>{o.texto}</option>
              ))}
            </select>
          ) : c.tipo === 'textarea' ? (
            <textarea id={id} className="form-control form-control-sm" rows={2} value={String(valor)} required={c.requerido} onChange={(e) => setValor(c.nombre, e.target.value)} />
          ) : (
            <input
              id={id}
              className="form-control form-control-sm"
              type={c.tipo ?? 'text'}
              step={c.paso ?? (c.tipo === 'number' ? 'any' : undefined)}
              min={c.min}
              value={String(valor)}
              required={c.requerido}
              disabled={deshabilitado}
              placeholder={c.placeholder}
              onChange={(e) => setValor(c.nombre, e.target.value)}
            />
          )}
        </>
      )}
      {c.ayuda && <div className="form-text">{c.ayuda}</div>}
    </div>
  );
}

/** Pantalla CRUD configurable: tabla paginada con búsqueda, formulario en modal, activar/desactivar y eliminar */
export function CrudPage<T extends { id: number; activo?: boolean }>(p: Props<T>) {
  const { puede } = useAuth();
  const [pagina, setPagina] = useState(1);
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState<'' | 'true' | 'false'>('');
  const [editando, setEditando] = useState<T | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [valores, setValores] = useState<Valores>(p.valoresIniciales);
  const [aEliminar, setAEliminar] = useState<T | null>(null);

  const params = { page: pagina, pageSize: 15, q: busqueda, activo: estado, ...p.paramsExtra };
  const { data, isLoading, isFetching } = useLista<T>(p.endpoint, params);

  const cerrar = useCallback(() => setAbierto(false), []);
  const guardar = useMutacion(
    (v: Valores) => {
      const datos = convertir(p.campos, v);
      return editando ? http.put(`${p.endpoint}/${editando.id}`, datos) : http.post(p.endpoint, datos);
    },
    { exito: () => `${p.nombreEntidad} ${editando ? 'actualizado(a)' : 'creado(a)'} correctamente`, alExito: cerrar },
  );
  const cambiarEstado = useMutacion((r: T) => http.patch(`${p.endpoint}/${r.id}/estado`, { activo: !r.activo }), {
    exito: 'Estado actualizado',
  });
  const eliminar = useMutacion((r: T) => http.delete(`${p.endpoint}/${r.id}`), {
    exito: `${p.nombreEntidad} eliminado(a)`,
    alExito: () => setAEliminar(null),
  });

  const abrirNuevo = () => {
    setEditando(null);
    setValores(p.valoresIniciales);
    setAbierto(true);
  };
  const abrirEditar = (r: T) => {
    setEditando(r);
    setValores(p.aFormulario ? p.aFormulario(r) : (Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'boolean' ? v : v == null ? '' : String(v)])) as Valores));
    setAbierto(true);
  };
  const setValor = (n: string, v: string | boolean) => setValores((s) => ({ ...s, [n]: v }));
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    guardar.mutate(valores);
  };

  const cambiarBusqueda = useCallback((v: string) => {
    setBusqueda(v);
    setPagina(1);
  }, []);

  const contenido = (
    <>
      <div className="card shadow-sm">
        <div className="card-header bg-body d-flex flex-wrap gap-2 align-items-center">
          <Buscador valor={busqueda} onCambiar={cambiarBusqueda} />
          {p.campos.some((c) => c.nombre === 'activo') && (
            <select className="form-select form-select-sm" style={{ width: 'auto' }} value={estado} onChange={(e) => { setEstado(e.target.value as '' | 'true' | 'false'); setPagina(1); }}>
              <option value="">Todos</option>
              <option value="true">Activos</option>
              <option value="false">Inactivos</option>
            </select>
          )}
          {p.filtros}
          {isFetching && !isLoading && <span className="spinner-border spinner-border-sm text-secondary" />}
          <div className="ms-auto d-flex gap-2">
            {p.reporte && <BotonExportar reporte={p.reporte} params={{ q: busqueda }} />}
            {puede(`${p.modulo}:crear`) && (
              <button className="btn btn-sm btn-primary" onClick={abrirNuevo}>
                <i className="fa-solid fa-plus me-1" />
                Nuevo
              </button>
            )}
          </div>
        </div>
        <div className="table-responsive">
          {isLoading ? (
            <Cargando />
          ) : !data?.data.length ? (
            <Vacio />
          ) : (
            <table className="table table-hover table-sm align-middle mb-0">
              <thead className="table-light">
                <tr>
                  {p.columnas.map((c) => (
                    <th key={c.titulo} className={c.clase}>{c.titulo}</th>
                  ))}
                  <th className="text-end">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((r) => (
                  <tr key={r.id} className={r.activo === false ? 'text-secondary' : ''}>
                    {p.columnas.map((c) => (
                      <td key={c.titulo} className={c.clase}>{c.render(r)}</td>
                    ))}
                    <td className="text-end text-nowrap">
                      {p.acciones?.(r)}
                      {puede(`${p.modulo}:editar`) && (
                        <>
                          <button className="btn btn-sm btn-link" title="Editar" onClick={() => abrirEditar(r)}>
                            <i className="fa-solid fa-pen-to-square" />
                          </button>
                          {r.activo !== undefined && (
                            <button className={`btn btn-sm btn-link ${r.activo ? 'text-warning' : 'text-success'}`} title={r.activo ? 'Desactivar' : 'Activar'} onClick={() => cambiarEstado.mutate(r)}>
                              <i className={`fa-solid ${r.activo ? 'fa-toggle-on' : 'fa-toggle-off'}`} />
                            </button>
                          )}
                        </>
                      )}
                      {puede(`${p.modulo}:eliminar`) && (
                        <button className="btn btn-sm btn-link text-danger" title="Eliminar" onClick={() => setAEliminar(r)}>
                          <i className="fa-solid fa-trash" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {data && (
          <div className="card-footer bg-body">
            <Paginacion pagina={data.page} totalPaginas={data.totalPages} total={data.total} onCambiar={setPagina} />
          </div>
        )}
      </div>

      <Modal
        titulo={`${editando ? 'Editar' : 'Nuevo(a)'} ${p.nombreEntidad.toLowerCase()}`}
        abierto={abierto}
        onCerrar={cerrar}
      >
        <form id="form-crud" onSubmit={enviar} className="row g-3">
          {p.campos.map((c) => (
            <CampoFormulario key={c.nombre} c={c} valores={valores} setValor={setValor} editando={!!editando} />
          ))}
          <div className="col-12 d-flex justify-content-end gap-2 border-top pt-3">
            <button type="button" className="btn btn-light" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={guardar.isPending}>
              {guardar.isPending && <span className="spinner-border spinner-border-sm me-1" />}
              <i className="fa-solid fa-floppy-disk me-1" />
              Guardar
            </button>
          </div>
        </form>
      </Modal>

      <Confirmar
        abierto={!!aEliminar}
        titulo={`Eliminar ${p.nombreEntidad.toLowerCase()}`}
        mensaje={<>¿Eliminar <strong>{aEliminar && p.etiquetaRegistro(aEliminar)}</strong>? Esta acción no se puede deshacer. Si tiene movimientos asociados, desactívelo en su lugar.</>}
        textoBoton="Eliminar"
        procesando={eliminar.isPending}
        onConfirmar={() => aEliminar && eliminar.mutate(aEliminar)}
        onCerrar={() => setAEliminar(null)}
      />
    </>
  );

  if (p.embebido) return contenido;
  return (
    <>
      <Encabezado titulo={p.titulo} icono={p.icono} subtitulo={p.subtitulo} />
      {contenido}
    </>
  );
}
