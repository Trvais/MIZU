import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { http, useConsulta, useLista, useMutacion, useOpciones } from '../../api/hooks';
import type { OrdenProduccion, Producto } from '../../api/tipos';
import { Can, useAuth } from '../../auth/AuthContext';
import { BotonExportar, Buscador, Cargando, Confirmar, Dato, Encabezado, FiltroFechas, Insignia, Modal, Paginacion, Vacio } from '../../components/Comunes';
import { fmtCosto, fmtFecha, fmtFechaHora, fmtMoneda, fmtNumero, hoy } from '../../utils/formato';

export function Produccion() {
  const [f, setF] = useState({ page: 1, q: '', estado: '', desde: '', hasta: '' });
  const set = (c: Partial<typeof f>) => setF((s) => ({ ...s, page: 1, ...c }));
  const { data, isLoading } = useLista<OrdenProduccion>('/produccion', { ...f, pageSize: 20 });

  return (
    <>
      <Encabezado titulo="Órdenes de producción" icono="fa-industry" subtitulo="Lotes por presentación: planificada → en proceso → finalizada">
        <BotonExportar reporte="produccion" params={{ ...f, page: undefined }} />
        <Can permiso="produccion:crear">
          <Link to="/produccion/nueva" className="btn btn-sm btn-primary"><i className="fa-solid fa-plus me-1" />Planificar lote</Link>
        </Can>
      </Encabezado>
      <div className="card shadow-sm">
        <div className="card-header bg-body d-flex flex-wrap gap-2 align-items-center">
          <Buscador valor={f.q} onCambiar={(q) => set({ q })} placeholder="Lote o producto" />
          <div className="btn-group btn-group-sm" role="group">
            {['', 'PLANIFICADA', 'EN_PROCESO', 'FINALIZADA', 'CANCELADA'].map((e) => (
              <button key={e} type="button" className={`btn ${f.estado === e ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => set({ estado: e })}>
                {e ? { PLANIFICADA: 'Planificadas', EN_PROCESO: 'En proceso', FINALIZADA: 'Finalizadas', CANCELADA: 'Canceladas' }[e] : 'Todas'}
              </button>
            ))}
          </div>
          <FiltroFechas desde={f.desde} hasta={f.hasta} onCambiar={(desde, hasta) => set({ desde, hasta })} />
        </div>
        <div className="table-responsive">
          {isLoading ? <Cargando /> : !data?.data.length ? <Vacio /> : (
            <table className="table table-sm table-hover align-middle mb-0">
              <thead className="table-light">
                <tr><th>Lote</th><th>Fecha plan.</th><th>Producto</th><th>Presentación</th><th className="text-end">Planificado</th><th className="text-end">Producido</th><th className="text-end">Costo unit.</th><th>Estado</th></tr>
              </thead>
              <tbody>
                {data.data.map((o) => (
                  <tr key={o.id}>
                    <td><Link to={`/produccion/${o.id}`} className="fw-semibold">{o.lote}</Link></td>
                    <td>{fmtFecha(o.fechaPlanificada)}</td>
                    <td>{o.producto.nombre}</td>
                    <td>{o.producto.presentacion?.nombre}</td>
                    <td className="text-end">{fmtNumero(o.cantidadPlanificada)} <small className="text-secondary">{o.producto.unidad.codigo}</small></td>
                    <td className="text-end">{o.cantidadProducida != null ? fmtNumero(o.cantidadProducida) : '—'}</td>
                    <td className="text-end">{o.estado === 'FINALIZADA' ? fmtCosto(o.costoUnitario) : '—'}</td>
                    <td><Insignia valor={o.estado} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {data && <div className="card-footer bg-body"><Paginacion pagina={data.page} totalPaginas={data.totalPages} total={data.total} onCambiar={(page) => setF((s) => ({ ...s, page }))} /></div>}
      </div>
    </>
  );
}

interface Requerimientos {
  alcanza: boolean;
  costoEstimado: number;
  items: { insumoId: number; codigo: string; nombre: string; unidad: string; porUnidad: number; requerido: number; disponible: number; faltante: number; costoEstimado: number }[];
}

/** Tabla de insumos requeridos vs disponibles */
function TablaRequerimientos({ productoId, cantidad }: { productoId: string; cantidad: string }) {
  const [debounced, setDebounced] = useState(cantidad);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(cantidad), 400);
    return () => clearTimeout(t);
  }, [cantidad]);
  const ok = !!productoId && Number(debounced) > 0;
  const { data, isFetching, error } = useConsulta<Requerimientos>(ok ? '/produccion/requerimientos' : null, { productoId, cantidad: debounced });
  if (!ok) return <div className="text-secondary small">Seleccione el producto y la cantidad para ver los insumos requeridos.</div>;
  if (error) return <div className="alert alert-warning small mb-0">El producto no tiene receta configurada.</div>;
  if (!data) return <Cargando />;
  return (
    <>
      <div className={`alert small py-2 ${data.alcanza ? 'alert-success' : 'alert-warning'}`}>
        <i className={`fa-solid ${data.alcanza ? 'fa-circle-check' : 'fa-triangle-exclamation'} me-1`} />
        {data.alcanza ? 'Hay insumos suficientes para este lote.' : 'Faltan insumos: puede planificar, pero no podrá iniciar la orden hasta reponerlos.'}
        {isFetching && <span className="spinner-border spinner-border-sm ms-2" />}
      </div>
      <div className="table-responsive">
        <table className="table table-sm mb-0">
          <thead className="table-light"><tr><th>Insumo</th><th className="text-end">Por unidad</th><th className="text-end">Requerido</th><th className="text-end">Disponible</th><th className="text-end">Faltante</th><th className="text-end">Costo est.</th></tr></thead>
          <tbody>
            {data.items.map((i) => (
              <tr key={i.insumoId} className={i.faltante > 0 ? 'table-warning' : ''}>
                <td>{i.nombre} <small className="text-secondary">({i.codigo})</small></td>
                <td className="text-end">{fmtNumero(i.porUnidad)}</td>
                <td className="text-end">{fmtNumero(i.requerido)} {i.unidad}</td>
                <td className="text-end">{fmtNumero(i.disponible)}</td>
                <td className="text-end text-danger">{i.faltante > 0 ? fmtNumero(i.faltante) : ''}</td>
                <td className="text-end">{fmtMoneda(i.costoEstimado)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={5} className="text-end fw-semibold">Costo estimado del lote</td><td className="text-end fw-semibold">{fmtMoneda(data.costoEstimado)}</td></tr></tfoot>
        </table>
      </div>
    </>
  );
}

export function NuevaOrden() {
  const navegar = useNavigate();
  const [v, setV] = useState({ productoId: '', cantidadPlanificada: '', fechaPlanificada: hoy(), observaciones: '' });
  const productos = useOpciones<Producto>('/productos', { activo: true, tipo: 'PRODUCTO_TERMINADO' });
  const crear = useMutacion(
    () => http.post<OrdenProduccion>('/produccion', { ...v, productoId: Number(v.productoId), cantidadPlanificada: Number(v.cantidadPlanificada) }),
    { exito: (o) => `Lote ${o.lote} planificado`, alExito: (o) => navegar(`/produccion/${o.id}`) },
  );
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    crear.mutate(undefined);
  };
  const conReceta = productos.data?.data.filter((p) => p.receta?._count.items) ?? [];

  return (
    <>
      <Encabezado titulo="Planificar lote de producción" icono="fa-industry">
        <Link to="/produccion" className="btn btn-sm btn-light"><i className="fa-solid fa-arrow-left me-1" />Volver</Link>
      </Encabezado>
      <form onSubmit={enviar} className="row g-3">
        <div className="col-lg-4">
          <div className="card shadow-sm">
            <div className="card-body">
              <label className="form-label small">Producto / presentación *</label>
              <select className="form-select form-select-sm mb-3" required value={v.productoId} onChange={(e) => setV({ ...v, productoId: e.target.value })}>
                <option value="">Seleccione...</option>
                {conReceta.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
              {productos.data && conReceta.length < productos.data.data.length && (
                <div className="form-text mb-3">Solo aparecen productos con receta. <Link to="/recetas">Configurar recetas</Link></div>
              )}
              <label className="form-label small">Cantidad a producir *</label>
              <input type="number" className="form-control form-control-sm mb-3" min="0.001" step="any" required value={v.cantidadPlanificada} onChange={(e) => setV({ ...v, cantidadPlanificada: e.target.value })} />
              <label className="form-label small">Fecha planificada *</label>
              <input type="date" className="form-control form-control-sm mb-3" required value={v.fechaPlanificada} onChange={(e) => setV({ ...v, fechaPlanificada: e.target.value })} />
              <label className="form-label small">Observaciones</label>
              <textarea className="form-control form-control-sm mb-3" rows={2} value={v.observaciones} onChange={(e) => setV({ ...v, observaciones: e.target.value })} />
              <div className="form-text mb-3">El número de lote se genera automáticamente (L-AAAAMMDD-NN). Planificar no mueve inventario.</div>
              <button className="btn btn-primary w-100" disabled={crear.isPending}><i className="fa-solid fa-calendar-check me-1" />Planificar</button>
            </div>
          </div>
        </div>
        <div className="col-lg-8">
          <div className="card shadow-sm">
            <div className="card-header bg-body fw-semibold">Insumos requeridos según receta</div>
            <div className="card-body"><TablaRequerimientos productoId={v.productoId} cantidad={v.cantidadPlanificada} /></div>
          </div>
        </div>
      </form>
    </>
  );
}

const PASOS = ['PLANIFICADA', 'EN_PROCESO', 'FINALIZADA'] as const;

export function DetalleOrden() {
  const { id } = useParams();
  const { puede } = useAuth();
  const { data: o, isLoading } = useConsulta<OrdenProduccion>(`/produccion/${id}`);
  const [modal, setModal] = useState<'' | 'editar' | 'iniciar' | 'finalizar' | 'cancelar'>('');
  const [reales, setReales] = useState<Record<number, string>>({});
  const [fechaInicio, setFechaInicio] = useState(hoy());
  const [fin, setFin] = useState({ cantidadProducida: '', fechaProduccion: hoy(), observaciones: '' });
  const [edicion, setEdicion] = useState({ cantidadPlanificada: '', fechaPlanificada: '', observaciones: '' });
  const cerrar = () => setModal('');

  const iniciar = useMutacion(
    () => http.post(`/produccion/${id}/iniciar`, { fecha: fechaInicio, consumos: Object.entries(reales).map(([insumoId, c]) => ({ insumoId: Number(insumoId), cantidadReal: Number(c || 0) })) }),
    { exito: 'Orden iniciada: los insumos fueron descontados del inventario', alExito: cerrar },
  );
  const finalizar = useMutacion(
    () => http.post(`/produccion/${id}/finalizar`, { ...fin, cantidadProducida: Number(fin.cantidadProducida) }),
    { exito: 'Lote finalizado: el producto terminado ingresó al inventario', alExito: cerrar },
  );
  const editar = useMutacion(
    () => http.put(`/produccion/${id}`, { productoId: o!.productoId, ...edicion, cantidadPlanificada: Number(edicion.cantidadPlanificada) }),
    { exito: 'Orden actualizada', alExito: cerrar },
  );
  const cancelar = useMutacion((motivo: string) => http.post(`/produccion/${id}/cancelar`, { motivo }), { exito: 'Orden cancelada', alExito: cerrar });

  if (isLoading || !o) return <Cargando />;

  const abrirIniciar = () => {
    setReales(Object.fromEntries((o.consumos ?? []).map((c) => [c.insumoId, String(c.cantidadTeorica)])));
    setFechaInicio(hoy());
    setModal('iniciar');
  };
  const abrirFinalizar = () => {
    setFin({ cantidadProducida: String(o.cantidadPlanificada), fechaProduccion: hoy(), observaciones: '' });
    setModal('finalizar');
  };
  const abrirEditar = () => {
    setEdicion({ cantidadPlanificada: String(o.cantidadPlanificada), fechaPlanificada: o.fechaPlanificada.slice(0, 10), observaciones: o.observaciones ?? '' });
    setModal('editar');
  };
  const pasoActual = PASOS.indexOf(o.estado as (typeof PASOS)[number]);
  const mensajeCancelar = {
    PLANIFICADA: 'La orden no ha movido inventario; solo cambiará a cancelada.',
    EN_PROCESO: 'Los insumos consumidos se devolverán al inventario.',
    FINALIZADA: 'Se retirará el producto terminado del inventario y se devolverán los insumos. No es posible si el lote ya fue vendido.',
    CANCELADA: '',
  }[o.estado];

  return (
    <>
      <Encabezado titulo={`Lote ${o.lote}`} icono="fa-industry" subtitulo={`${o.producto.nombre} · ${o.producto.presentacion?.nombre ?? ''}`}>
        <Link to="/produccion" className="btn btn-sm btn-light"><i className="fa-solid fa-arrow-left me-1" />Volver</Link>
        {o.estado === 'PLANIFICADA' && puede('produccion:editar') && (
          <>
            <button className="btn btn-sm btn-outline-primary" onClick={abrirEditar}><i className="fa-solid fa-pen me-1" />Editar</button>
            <button className="btn btn-sm btn-warning" onClick={abrirIniciar}><i className="fa-solid fa-play me-1" />Iniciar producción</button>
          </>
        )}
        {o.estado === 'EN_PROCESO' && puede('produccion:editar') && (
          <button className="btn btn-sm btn-success" onClick={abrirFinalizar}><i className="fa-solid fa-flag-checkered me-1" />Finalizar lote</button>
        )}
        {o.estado !== 'CANCELADA' && puede('produccion:eliminar') && (
          <button className="btn btn-sm btn-outline-danger" onClick={() => setModal('cancelar')}><i className="fa-solid fa-ban me-1" />{o.estado === 'FINALIZADA' ? 'Anular lote' : 'Cancelar'}</button>
        )}
      </Encabezado>

      {o.estado === 'CANCELADA' ? (
        <div className="alert alert-secondary small"><i className="fa-solid fa-ban me-1" />Orden cancelada: {o.motivoCancelacion}</div>
      ) : (
        <div className="card shadow-sm mb-3">
          <div className="card-body d-flex justify-content-between flex-wrap gap-2">
            {PASOS.map((p, i) => (
              <div key={p} className={`flex-fill text-center ${i <= pasoActual ? 'text-primary fw-semibold' : 'text-secondary'}`}>
                <i className={`fa-solid ${i < pasoActual ? 'fa-circle-check' : i === pasoActual ? 'fa-circle-dot' : 'fa-circle'} me-1`} />
                {{ PLANIFICADA: 'Planificada', EN_PROCESO: 'En proceso (insumos descontados)', FINALIZADA: 'Finalizada (producto ingresado)' }[p]}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="row g-3 mb-3">
        <div className="col-lg-4">
          <div className="card shadow-sm h-100">
            <div className="card-body">
              <Dato etiqueta="Estado"><Insignia valor={o.estado} /></Dato>
              <Dato etiqueta="Cantidad planificada">{fmtNumero(o.cantidadPlanificada)} {o.producto.unidad.codigo}</Dato>
              <Dato etiqueta="Cantidad producida">{o.cantidadProducida != null ? `${fmtNumero(o.cantidadProducida)} ${o.producto.unidad.codigo}` : ''}</Dato>
              <Dato etiqueta="Fecha planificada">{fmtFecha(o.fechaPlanificada)}</Dato>
              <Dato etiqueta="Inicio / fin">{[fmtFechaHora(o.fechaInicio), fmtFechaHora(o.fechaFin)].filter(Boolean).join(' → ')}</Dato>
              <Dato etiqueta="Fecha de producción">{fmtFecha(o.fechaProduccion)}</Dato>
              <Dato etiqueta="Costo del lote">{o.estado === 'FINALIZADA' ? `${fmtMoneda(o.costoTotal)} (${fmtCosto(o.costoUnitario)} c/u)` : ''}</Dato>
              <Dato etiqueta="Creada por">{o.usuario?.nombre}</Dato>
              {o.observaciones && <Dato etiqueta="Observaciones">{o.observaciones}</Dato>}
            </div>
          </div>
        </div>
        <div className="col-lg-8">
          <div className="card shadow-sm h-100">
            <div className="card-header bg-body fw-semibold">Consumo de insumos</div>
            <div className="table-responsive">
              <table className="table table-sm align-middle mb-0">
                <thead className="table-light"><tr><th>Insumo</th><th className="text-end">Teórico (receta)</th><th className="text-end">Real</th><th className="text-end">Diferencia</th><th className="text-end">Stock actual</th><th className="text-end">Costo</th></tr></thead>
                <tbody>
                  {o.consumos?.map((c) => {
                    const dif = c.cantidadReal != null ? c.cantidadReal - c.cantidadTeorica : null;
                    return (
                      <tr key={c.id}>
                        <td>{c.insumo.nombre} <small className="text-secondary">({c.insumo.codigo})</small></td>
                        <td className="text-end">{fmtNumero(c.cantidadTeorica)} {c.insumo.unidad.codigo}</td>
                        <td className="text-end">{c.cantidadReal != null ? fmtNumero(c.cantidadReal) : '—'}</td>
                        <td className={`text-end ${dif && dif > 0 ? 'text-danger' : 'text-success'}`}>{dif ? (dif > 0 ? '+' : '') + fmtNumero(dif) : ''}</td>
                        <td className={`text-end ${o.estado === 'PLANIFICADA' && c.insumo.stockActual < c.cantidadTeorica ? 'text-danger fw-semibold' : ''}`}>{fmtNumero(c.insumo.stockActual)}</td>
                        <td className="text-end">{c.cantidadReal != null ? fmtMoneda(c.cantidadReal * c.costoUnitario) : ''}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <Modal titulo="Editar orden planificada" abierto={modal === 'editar'} onCerrar={cerrar} tamano="sm">
        <form onSubmit={(e) => { e.preventDefault(); editar.mutate(undefined); }}>
          <label className="form-label small">Cantidad *</label>
          <input type="number" className="form-control form-control-sm mb-2" min="0.001" step="any" required value={edicion.cantidadPlanificada} onChange={(e) => setEdicion({ ...edicion, cantidadPlanificada: e.target.value })} />
          <label className="form-label small">Fecha planificada *</label>
          <input type="date" className="form-control form-control-sm mb-2" required value={edicion.fechaPlanificada} onChange={(e) => setEdicion({ ...edicion, fechaPlanificada: e.target.value })} />
          <label className="form-label small">Observaciones</label>
          <textarea className="form-control form-control-sm mb-3" rows={2} value={edicion.observaciones} onChange={(e) => setEdicion({ ...edicion, observaciones: e.target.value })} />
          <button className="btn btn-primary w-100" disabled={editar.isPending}>Guardar</button>
        </form>
      </Modal>

      <Modal titulo={`Iniciar producción del lote ${o.lote}`} abierto={modal === 'iniciar'} onCerrar={cerrar}>
        <form onSubmit={(e) => { e.preventDefault(); iniciar.mutate(undefined); }}>
          <p className="small text-secondary">Confirme las cantidades reales que se consumirán (por defecto las de la receta). Se descontarán del inventario de inmediato.</p>
          <table className="table table-sm align-middle">
            <thead><tr><th>Insumo</th><th className="text-end">Teórico</th><th className="text-end">Disponible</th><th style={{ width: 150 }}>Real</th></tr></thead>
            <tbody>
              {o.consumos?.map((c) => (
                <tr key={c.id}>
                  <td>{c.insumo.nombre}</td>
                  <td className="text-end">{fmtNumero(c.cantidadTeorica)}</td>
                  <td className={`text-end ${c.insumo.stockActual < Number(reales[c.insumoId] || 0) ? 'text-danger fw-semibold' : ''}`}>{fmtNumero(c.insumo.stockActual)}</td>
                  <td><input type="number" className="form-control form-control-sm" min="0" step="any" required value={reales[c.insumoId] ?? ''} onChange={(e) => setReales({ ...reales, [c.insumoId]: e.target.value })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row g-2 align-items-end">
            <div className="col-sm-6">
              <label className="form-label small">Fecha de consumo</label>
              <input type="date" className="form-control form-control-sm" max={hoy()} required value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} />
            </div>
            <div className="col-sm-6 text-end">
              <button className="btn btn-warning" disabled={iniciar.isPending}><i className="fa-solid fa-play me-1" />Iniciar y descontar insumos</button>
            </div>
          </div>
        </form>
      </Modal>

      <Modal titulo={`Finalizar lote ${o.lote}`} abierto={modal === 'finalizar'} onCerrar={cerrar} tamano="sm">
        <form onSubmit={(e) => { e.preventDefault(); finalizar.mutate(undefined); }}>
          <label className="form-label small">Cantidad producida ({o.producto.unidad.codigo}) *</label>
          <input type="number" className="form-control form-control-sm mb-1" min="0.001" step="any" required value={fin.cantidadProducida} onChange={(e) => setFin({ ...fin, cantidadProducida: e.target.value })} />
          <div className="form-text mb-2">Planificado: {fmtNumero(o.cantidadPlanificada)}. El costo del lote se reparte entre lo producido.</div>
          <label className="form-label small">Fecha de producción *</label>
          <input type="date" className="form-control form-control-sm mb-2" max={hoy()} required value={fin.fechaProduccion} onChange={(e) => setFin({ ...fin, fechaProduccion: e.target.value })} />
          <label className="form-label small">Observaciones</label>
          <textarea className="form-control form-control-sm mb-3" rows={2} value={fin.observaciones} onChange={(e) => setFin({ ...fin, observaciones: e.target.value })} />
          <button className="btn btn-success w-100" disabled={finalizar.isPending}><i className="fa-solid fa-flag-checkered me-1" />Finalizar e ingresar al inventario</button>
        </form>
      </Modal>

      <Confirmar
        abierto={modal === 'cancelar'}
        titulo={o.estado === 'FINALIZADA' ? `Anular lote ${o.lote}` : `Cancelar orden ${o.lote}`}
        mensaje={mensajeCancelar}
        pedirMotivo
        textoBoton={o.estado === 'FINALIZADA' ? 'Anular lote' : 'Cancelar orden'}
        procesando={cancelar.isPending}
        onConfirmar={(m) => cancelar.mutate(m)}
        onCerrar={cerrar}
      />
    </>
  );
}
