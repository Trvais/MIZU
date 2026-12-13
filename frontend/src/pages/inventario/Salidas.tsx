import { FormEvent, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { http, useConfiguracion, useConsulta, useLista, useMutacion, useOpciones } from '../../api/hooks';
import type { Cliente, Producto, Salida, TipoSalida } from '../../api/tipos';
import { useAuth } from '../../auth/AuthContext';
import { BotonExportar, Buscador, Cargando, Confirmar, Dato, Encabezado, FiltroFechas, Insignia, Paginacion, Vacio } from '../../components/Comunes';
import { BotonQuitar, SelectorProducto } from '../../components/Lineas';
import { etiqueta, fmtCosto, fmtFecha, fmtFechaHora, fmtMoneda, fmtNumero, hoy } from '../../utils/formato';

/** Ventas/despachos (permiso "ventas") y mermas/ajustes (permiso "ajustes") comparten pantallas */
export type ModoSalida = 'ventas' | 'ajustes';

const INFO: Record<ModoSalida, { titulo: string; icono: string; subtitulo: string; ruta: string }> = {
  ventas: { titulo: 'Ventas y despachos', icono: 'fa-cart-shopping', subtitulo: 'Salidas de producto terminado a clientes', ruta: '/ventas' },
  ajustes: { titulo: 'Mermas y ajustes', icono: 'fa-scale-unbalanced', subtitulo: 'Pérdidas, daños y ajustes negativos de inventario', ruta: '/ajustes' },
};

export function Salidas({ modo }: { modo: ModoSalida }) {
  const { puede } = useAuth();
  const info = INFO[modo];
  const [f, setF] = useState({ page: 1, q: '', tipo: '', estado: '', desde: '', hasta: '' });
  const set = (c: Partial<typeof f>) => setF((s) => ({ ...s, page: 1, ...c }));
  const params = { ...f, pageSize: 20, grupo: modo };
  const { data, isLoading } = useLista<Salida>('/salidas', params);
  const filas = data?.data;

  return (
    <>
      <Encabezado titulo={info.titulo} icono={info.icono} subtitulo={info.subtitulo}>
        <BotonExportar reporte="salidas" params={{ ...params, page: undefined, pageSize: undefined }} />
        {puede(`${modo}:crear`) && (
          <Link to={`${info.ruta}/nueva`} className="btn btn-sm btn-primary"><i className="fa-solid fa-plus me-1" />{modo === 'ventas' ? 'Nueva venta' : 'Nueva merma / ajuste'}</Link>
        )}
      </Encabezado>
      <div className="card shadow-sm">
        <div className="card-header bg-body d-flex flex-wrap gap-2 align-items-center">
          <Buscador valor={f.q} onCambiar={(q) => set({ q })} placeholder={modo === 'ventas' ? 'Número, factura o cliente' : 'Número o motivo'} />
          {modo === 'ajustes' && (
            <select className="form-select form-select-sm" style={{ width: 'auto' }} value={f.tipo} onChange={(e) => set({ tipo: e.target.value })}>
              <option value="">Mermas y ajustes</option>
              <option value="MERMA">Solo mermas</option>
              <option value="AJUSTE_NEGATIVO">Solo ajustes (−)</option>
            </select>
          )}
          <select className="form-select form-select-sm" style={{ width: 'auto' }} value={f.estado} onChange={(e) => set({ estado: e.target.value })}>
            <option value="">Todos los estados</option>
            <option value="ACTIVA">Activas</option>
            <option value="ANULADA">Anuladas</option>
          </select>
          <FiltroFechas desde={f.desde} hasta={f.hasta} onCambiar={(desde, hasta) => set({ desde, hasta })} />
        </div>
        <div className="table-responsive">
          {isLoading ? <Cargando /> : !filas?.length ? <Vacio /> : (
            <table className="table table-sm table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Número</th><th>Fecha</th>
                  {modo === 'ventas' ? <><th>Cliente</th><th>Factura</th><th className="text-end">Subtotal</th><th className="text-end">IVA</th><th className="text-end">Total</th></> : <><th>Tipo</th><th>Motivo</th><th className="text-end">Costo</th></>}
                  <th>Estado</th><th>Usuario</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((s) => (
                  <tr key={s.id} className={s.estado === 'ANULADA' ? 'text-secondary text-decoration-line-through' : ''}>
                    <td><Link to={`${info.ruta}/${s.id}`}>{s.numero}</Link></td>
                    <td>{fmtFecha(s.fecha)}</td>
                    {modo === 'ventas' ? (
                      <><td>{s.cliente?.nombre}</td><td>{s.documento}</td><td className="text-end">{fmtMoneda(s.subtotal)}</td><td className="text-end">{fmtMoneda(s.iva)}</td><td className="text-end fw-semibold">{fmtMoneda(s.total)}</td></>
                    ) : (
                      <><td><Insignia valor={s.tipo} /></td><td>{s.motivo}</td><td className="text-end">{fmtMoneda(s.costoTotal)}</td></>
                    )}
                    <td><Insignia valor={s.estado} /></td>
                    <td className="small">{s.usuario?.nombre}</td>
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

interface LineaSalida { productoId: string; cantidad: string; precioUnitario: string; ivaPorcentaje: string }

export function NuevaSalida({ modo }: { modo: ModoSalida }) {
  const navegar = useNavigate();
  const info = INFO[modo];
  const esVenta = modo === 'ventas';
  const [tipo, setTipo] = useState<TipoSalida>(esVenta ? 'VENTA' : 'MERMA');
  const [cab, setCab] = useState({ clienteId: '', fecha: hoy(), documento: '', motivo: '', observaciones: '' });
  const [lineas, setLineas] = useState<LineaSalida[]>([{ productoId: '', cantidad: '', precioUnitario: '', ivaPorcentaje: '' }]);
  const config = useConfiguracion();
  const clientes = useOpciones<Cliente>(esVenta ? '/clientes' : null, { activo: true });
  const productos = useOpciones<Producto>('/productos', { activo: true, ...(esVenta ? { tipo: 'PRODUCTO_TERMINADO' } : {}) });
  const lista = productos.data?.data ?? [];
  const ivaActivo = esVenta && !!config.data?.ivaHabilitado;

  const guardar = useMutacion(
    () =>
      http.post<Salida>('/salidas', {
        tipo,
        ...cab,
        clienteId: esVenta ? Number(cab.clienteId) : null,
        detalles: lineas.map((l) => ({
          productoId: Number(l.productoId),
          cantidad: Number(l.cantidad),
          ...(esVenta ? { precioUnitario: Number(l.precioUnitario || 0), ivaPorcentaje: Number(l.ivaPorcentaje || 0) } : {}),
        })),
      }),
    { exito: (r) => `${r.numero} registrada; el stock fue actualizado`, alExito: (r) => navegar(`${info.ruta}/${r.id}`) },
  );

  const setLinea = (i: number, c: Partial<LineaSalida>) => setLineas((ls) => ls.map((l, j) => (j === i ? { ...l, ...c } : l)));
  const elegirProducto = (i: number, id: string) => {
    const p = lista.find((x) => String(x.id) === id);
    const iva = ivaActivo ? (p?.ivaPorcentaje ?? config.data?.ivaPorDefecto ?? 0) : 0;
    setLinea(i, { productoId: id, precioUnitario: p ? String(p.precioVenta) : '', ivaPorcentaje: String(iva) });
  };
  const calculo = lineas.map((l) => {
    const sub = Math.round(Number(l.cantidad || 0) * Number(l.precioUnitario || 0) * 100) / 100;
    const iva = Math.round(((sub * Number(l.ivaPorcentaje || 0)) / 100) * 100) / 100;
    return { sub, iva, total: sub + iva };
  });
  const totales = calculo.reduce((s, c) => ({ sub: s.sub + c.sub, iva: s.iva + c.iva, total: s.total + c.total }), { sub: 0, iva: 0, total: 0 });
  const excede = (l: LineaSalida) => {
    const p = lista.find((x) => String(x.id) === l.productoId);
    return p && Number(l.cantidad) > p.stockActual;
  };
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    guardar.mutate(undefined);
  };

  return (
    <>
      <Encabezado titulo={esVenta ? 'Nueva venta / despacho' : 'Nueva merma o ajuste'} icono={info.icono}>
        <Link to={info.ruta} className="btn btn-sm btn-light"><i className="fa-solid fa-arrow-left me-1" />Volver</Link>
      </Encabezado>
      <form onSubmit={enviar}>
        <div className="card shadow-sm mb-3">
          <div className="card-body row g-3">
            {esVenta ? (
              <>
                <div className="col-md-5">
                  <label className="form-label small">Cliente *</label>
                  <select className="form-select form-select-sm" required value={cab.clienteId} onChange={(e) => setCab({ ...cab, clienteId: e.target.value })}>
                    <option value="">Seleccione...</option>
                    {clientes.data?.data.map((c) => <option key={c.id} value={c.id}>{c.nombre} ({c.tipoDocumento} {c.documento})</option>)}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label small">Factura / remisión</label>
                  <input className="form-control form-control-sm" value={cab.documento} onChange={(e) => setCab({ ...cab, documento: e.target.value })} />
                </div>
              </>
            ) : (
              <>
                <div className="col-md-3">
                  <label className="form-label small">Tipo *</label>
                  <select className="form-select form-select-sm" value={tipo} onChange={(e) => setTipo(e.target.value as TipoSalida)}>
                    <option value="MERMA">Merma (pérdida / daño)</option>
                    <option value="AJUSTE_NEGATIVO">Ajuste negativo (conteo)</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label small">Motivo *</label>
                  <input className="form-control form-control-sm" required value={cab.motivo} onChange={(e) => setCab({ ...cab, motivo: e.target.value })} placeholder="Ej. Botellas aplastadas en bodega" />
                </div>
              </>
            )}
            <div className="col-md-3">
              <label className="form-label small">Fecha *</label>
              <input type="date" className="form-control form-control-sm" required max={hoy()} value={cab.fecha} onChange={(e) => setCab({ ...cab, fecha: e.target.value })} />
            </div>
            <div className="col-12">
              <label className="form-label small">Observaciones</label>
              <input className="form-control form-control-sm" value={cab.observaciones} onChange={(e) => setCab({ ...cab, observaciones: e.target.value })} />
            </div>
          </div>
        </div>

        <div className="card shadow-sm mb-3">
          <div className="card-header bg-body fw-semibold d-flex justify-content-between">
            Productos
            {esVenta && <span className="small text-secondary fw-normal">{ivaActivo ? `IVA habilitado (por defecto ${config.data?.ivaPorDefecto} %)` : 'IVA deshabilitado en la configuración'}</span>}
          </div>
          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0 lineas-documento">
              <thead className="table-light">
                <tr>
                  <th style={{ minWidth: 280 }}>Producto</th><th style={{ width: 120 }}>Cantidad</th>
                  {esVenta && <><th style={{ width: 140 }}>Precio unit.</th><th style={{ width: 100 }}>IVA %</th><th className="text-end">Subtotal</th><th className="text-end">IVA</th><th className="text-end">Total</th></>}
                  <th style={{ width: 50 }} />
                </tr>
              </thead>
              <tbody>
                {lineas.map((l, i) => (
                  <tr key={i}>
                    <td><SelectorProducto productos={lista} valor={l.productoId} onCambiar={(id) => elegirProducto(i, id)} excluir={lineas.map((x) => x.productoId)} /></td>
                    <td>
                      <input type="number" className={`form-control form-control-sm ${excede(l) ? 'is-invalid' : ''}`} min="0.001" step="any" required value={l.cantidad} onChange={(e) => setLinea(i, { cantidad: e.target.value })} />
                      {excede(l) && <div className="invalid-feedback">Supera el stock</div>}
                    </td>
                    {esVenta && (
                      <>
                        <td><input type="number" className="form-control form-control-sm" min="0" step="any" required value={l.precioUnitario} onChange={(e) => setLinea(i, { precioUnitario: e.target.value })} /></td>
                        <td>
                          <select className="form-select form-select-sm" value={l.ivaPorcentaje} disabled={!ivaActivo} onChange={(e) => setLinea(i, { ivaPorcentaje: e.target.value })}>
                            {[...new Set(['0', '5', '19', String(config.data?.ivaPorDefecto ?? 19), l.ivaPorcentaje].filter(Boolean))].map((v) => <option key={v} value={v}>{v} %</option>)}
                          </select>
                        </td>
                        <td className="text-end">{fmtMoneda(calculo[i].sub)}</td>
                        <td className="text-end">{fmtMoneda(calculo[i].iva)}</td>
                        <td className="text-end">{fmtMoneda(calculo[i].total)}</td>
                      </>
                    )}
                    <td><BotonQuitar onClick={() => setLineas(lineas.filter((_, j) => j !== i))} deshabilitado={lineas.length === 1} /></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={esVenta ? 4 : 2}>
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setLineas([...lineas, { productoId: '', cantidad: '', precioUnitario: '', ivaPorcentaje: '' }])}>
                      <i className="fa-solid fa-plus me-1" />Agregar producto
                    </button>
                  </td>
                  {esVenta && <><td className="text-end fw-semibold">{fmtMoneda(totales.sub)}</td><td className="text-end fw-semibold">{fmtMoneda(totales.iva)}</td><td className="text-end fw-bold">{fmtMoneda(totales.total)}</td></>}
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
        <div className="text-end">
          <button className="btn btn-primary" disabled={guardar.isPending}>
            {guardar.isPending && <span className="spinner-border spinner-border-sm me-1" />}
            <i className="fa-solid fa-floppy-disk me-1" />Registrar {esVenta ? 'venta' : 'salida'}
          </button>
        </div>
      </form>
    </>
  );
}

export function DetalleSalida({ modo }: { modo: ModoSalida }) {
  const { id } = useParams();
  const { puede } = useAuth();
  const info = INFO[modo];
  const [anular, setAnular] = useState(false);
  const { data: s, isLoading } = useConsulta<Salida>(`/salidas/${id}`);
  const mut = useMutacion((motivo: string) => http.post(`/salidas/${id}/anular`, { motivo }), { exito: 'Documento anulado; el stock fue devuelto', alExito: () => setAnular(false) });
  if (isLoading || !s) return <Cargando />;
  const esVenta = s.tipo === 'VENTA';

  return (
    <>
      <Encabezado titulo={`${etiqueta(s.tipo)} ${s.numero}`} icono={info.icono}>
        <Link to={info.ruta} className="btn btn-sm btn-light"><i className="fa-solid fa-arrow-left me-1" />Volver</Link>
        <button className="btn btn-sm btn-outline-secondary" onClick={() => window.print()}><i className="fa-solid fa-print me-1" />Imprimir</button>
        {s.estado === 'ACTIVA' && puede(`${modo}:eliminar`) && (
          <button className="btn btn-sm btn-outline-danger" onClick={() => setAnular(true)}><i className="fa-solid fa-ban me-1" />Anular</button>
        )}
      </Encabezado>
      {s.estado === 'ANULADA' && <div className="alert alert-secondary small"><i className="fa-solid fa-ban me-1" />Anulada el {fmtFechaHora(s.anuladaEn)}: {s.motivoAnulacion}</div>}
      <div className="card shadow-sm mb-3">
        <div className="card-body row">
          <div className="col-sm-6 col-lg-3"><Dato etiqueta="Fecha">{fmtFecha(s.fecha)}</Dato></div>
          {esVenta ? (
            <>
              <div className="col-sm-6 col-lg-3"><Dato etiqueta="Cliente">{s.cliente?.nombre}</Dato></div>
              <div className="col-sm-6 col-lg-2"><Dato etiqueta="Factura">{s.documento}</Dato></div>
            </>
          ) : (
            <div className="col-sm-6 col-lg-5"><Dato etiqueta="Motivo">{s.motivo}</Dato></div>
          )}
          <div className="col-sm-6 col-lg-2"><Dato etiqueta="Estado"><Insignia valor={s.estado} /></Dato></div>
          <div className="col-sm-6 col-lg-2"><Dato etiqueta="Registrado por">{s.usuario?.nombre}</Dato></div>
          {s.observaciones && <div className="col-12"><Dato etiqueta="Observaciones">{s.observaciones}</Dato></div>}
        </div>
      </div>
      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-sm align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Código</th><th>Producto</th><th className="text-end">Cantidad</th>
                {esVenta && <><th className="text-end">Precio</th><th className="text-end">IVA</th><th className="text-end">Total</th></>}
                <th className="text-end">Costo unit.</th>
              </tr>
            </thead>
            <tbody>
              {s.detalles?.map((d) => (
                <tr key={d.id}>
                  <td><code>{d.producto.codigo}</code></td>
                  <td>{d.producto.nombre}</td>
                  <td className="text-end">{fmtNumero(d.cantidad)} {d.producto.unidad.codigo}</td>
                  {esVenta && <><td className="text-end">{fmtMoneda(d.precioUnitario)}</td><td className="text-end">{fmtMoneda(d.valorIva)} <small className="text-secondary">({d.ivaPorcentaje}%)</small></td><td className="text-end">{fmtMoneda(d.total)}</td></>}
                  <td className="text-end text-secondary">{fmtCosto(d.costoUnitario)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              {esVenta ? (
                <>
                  <tr><td colSpan={5} className="text-end">Subtotal</td><td className="text-end">{fmtMoneda(s.subtotal)}</td><td /></tr>
                  <tr><td colSpan={5} className="text-end">IVA</td><td className="text-end">{fmtMoneda(s.iva)}</td><td /></tr>
                  <tr><td colSpan={5} className="text-end fw-bold">Total</td><td className="text-end fw-bold">{fmtMoneda(s.total)}</td><td className="text-end text-secondary small">Costo {fmtMoneda(s.costoTotal)}</td></tr>
                </>
              ) : (
                <tr><td colSpan={3} className="text-end fw-bold">Costo total</td><td className="text-end fw-bold">{fmtMoneda(s.costoTotal)}</td></tr>
              )}
            </tfoot>
          </table>
        </div>
      </div>
      <Confirmar
        abierto={anular}
        titulo={`Anular ${s.numero}`}
        mensaje="Las cantidades volverán al inventario con su costo original."
        pedirMotivo
        textoBoton="Anular"
        procesando={mut.isPending}
        onConfirmar={(m) => mut.mutate(m)}
        onCerrar={() => setAnular(false)}
      />
    </>
  );
}
