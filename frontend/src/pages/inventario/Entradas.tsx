import { FormEvent, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { http, useConsulta, useLista, useMutacion, useOpciones } from '../../api/hooks';
import type { Entrada, Producto, Proveedor } from '../../api/tipos';
import { Can, useAuth } from '../../auth/AuthContext';
import { BotonExportar, Buscador, Cargando, Confirmar, Dato, Encabezado, FiltroFechas, Insignia, Paginacion, Vacio } from '../../components/Comunes';
import { BotonQuitar, SelectorProducto } from '../../components/Lineas';
import { etiqueta, fmtCosto, fmtFecha, fmtFechaHora, fmtMoneda, fmtNumero, hoy } from '../../utils/formato';

export function Entradas() {
  const [f, setF] = useState({ page: 1, q: '', tipo: '', estado: '', desde: '', hasta: '' });
  const set = (c: Partial<typeof f>) => setF((s) => ({ ...s, page: 1, ...c }));
  const { data, isLoading } = useLista<Entrada>('/entradas', { ...f, pageSize: 20 });

  return (
    <>
      <Encabezado titulo="Entradas de inventario" icono="fa-truck-ramp-box" subtitulo="Compras a proveedores y ajustes positivos">
        <BotonExportar reporte="entradas" params={{ ...f, page: undefined }} />
        <Can permiso="entradas:crear">
          <Link to="/entradas/nueva" className="btn btn-sm btn-primary"><i className="fa-solid fa-plus me-1" />Nueva entrada</Link>
        </Can>
      </Encabezado>
      <div className="card shadow-sm">
        <div className="card-header bg-body d-flex flex-wrap gap-2 align-items-center">
          <Buscador valor={f.q} onCambiar={(q) => set({ q })} placeholder="Número, factura o proveedor" />
          <select className="form-select form-select-sm" style={{ width: 'auto' }} value={f.tipo} onChange={(e) => set({ tipo: e.target.value })}>
            <option value="">Todos los tipos</option>
            <option value="COMPRA">Compras</option>
            <option value="AJUSTE_POSITIVO">Ajustes (+)</option>
          </select>
          <select className="form-select form-select-sm" style={{ width: 'auto' }} value={f.estado} onChange={(e) => set({ estado: e.target.value })}>
            <option value="">Todos los estados</option>
            <option value="ACTIVA">Activas</option>
            <option value="ANULADA">Anuladas</option>
          </select>
          <FiltroFechas desde={f.desde} hasta={f.hasta} onCambiar={(desde, hasta) => set({ desde, hasta })} />
        </div>
        <div className="table-responsive">
          {isLoading ? <Cargando /> : !data?.data.length ? <Vacio /> : (
            <table className="table table-sm table-hover align-middle mb-0">
              <thead className="table-light">
                <tr><th>Número</th><th>Fecha</th><th>Tipo</th><th>Proveedor / motivo</th><th>Factura</th><th className="text-end">Ítems</th><th className="text-end">Total</th><th>Estado</th><th>Usuario</th></tr>
              </thead>
              <tbody>
                {data.data.map((e) => (
                  <tr key={e.id} className={e.estado === 'ANULADA' ? 'text-secondary text-decoration-line-through' : ''}>
                    <td><Link to={`/entradas/${e.id}`}>{e.numero}</Link></td>
                    <td>{fmtFecha(e.fecha)}</td>
                    <td><Insignia valor={e.tipo} /></td>
                    <td>{e.proveedor?.razonSocial ?? e.motivo}</td>
                    <td>{e.documento}</td>
                    <td className="text-end">{e._count?.detalles}</td>
                    <td className="text-end">{fmtMoneda(e.total)}</td>
                    <td><Insignia valor={e.estado} /></td>
                    <td className="small">{e.usuario?.nombre}</td>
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

interface LineaEntrada { productoId: string; cantidad: string; costoUnitario: string }

export function NuevaEntrada() {
  const navegar = useNavigate();
  const [tipo, setTipo] = useState<'COMPRA' | 'AJUSTE_POSITIVO'>('COMPRA');
  const [cab, setCab] = useState({ proveedorId: '', fecha: hoy(), documento: '', motivo: '', observaciones: '' });
  const [lineas, setLineas] = useState<LineaEntrada[]>([{ productoId: '', cantidad: '', costoUnitario: '' }]);
  const proveedores = useOpciones<Proveedor>('/proveedores', { activo: true });
  const productos = useOpciones<Producto>('/productos', { activo: true });
  const lista = productos.data?.data ?? [];

  const guardar = useMutacion(
    () =>
      http.post<Entrada>('/entradas', {
        tipo,
        ...cab,
        proveedorId: cab.proveedorId ? Number(cab.proveedorId) : null,
        detalles: lineas.map((l) => ({
          productoId: Number(l.productoId),
          cantidad: Number(l.cantidad),
          ...(l.costoUnitario !== '' ? { costoUnitario: Number(l.costoUnitario) } : {}),
        })),
      }),
    { exito: (r) => `Entrada ${r.numero} registrada; el stock fue actualizado`, alExito: (r) => navegar(`/entradas/${r.id}`) },
  );

  const setLinea = (i: number, c: Partial<LineaEntrada>) => setLineas((ls) => ls.map((l, j) => (j === i ? { ...l, ...c } : l)));
  const elegirProducto = (i: number, id: string) => {
    const p = lista.find((x) => String(x.id) === id);
    setLinea(i, { productoId: id, costoUnitario: p ? String(Math.round(p.costoPromedio * 100) / 100) : '' });
  };
  const total = lineas.reduce((s, l) => s + Number(l.cantidad || 0) * Number(l.costoUnitario || 0), 0);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    guardar.mutate(undefined);
  };

  return (
    <>
      <Encabezado titulo="Nueva entrada" icono="fa-truck-ramp-box">
        <Link to="/entradas" className="btn btn-sm btn-light"><i className="fa-solid fa-arrow-left me-1" />Volver</Link>
      </Encabezado>
      <form onSubmit={enviar}>
        <div className="card shadow-sm mb-3">
          <div className="card-body row g-3">
            <div className="col-12">
              <div className="btn-group" role="group">
                <input type="radio" className="btn-check" id="t-compra" checked={tipo === 'COMPRA'} onChange={() => setTipo('COMPRA')} />
                <label className="btn btn-outline-primary btn-sm" htmlFor="t-compra"><i className="fa-solid fa-cart-flatbed me-1" />Compra a proveedor</label>
                <input type="radio" className="btn-check" id="t-ajuste" checked={tipo === 'AJUSTE_POSITIVO'} onChange={() => setTipo('AJUSTE_POSITIVO')} />
                <label className="btn btn-outline-primary btn-sm" htmlFor="t-ajuste"><i className="fa-solid fa-plus-minus me-1" />Ajuste positivo</label>
              </div>
            </div>
            {tipo === 'COMPRA' ? (
              <>
                <div className="col-md-5">
                  <label className="form-label small">Proveedor *</label>
                  <select className="form-select form-select-sm" required value={cab.proveedorId} onChange={(e) => setCab({ ...cab, proveedorId: e.target.value })}>
                    <option value="">Seleccione...</option>
                    {proveedores.data?.data.map((p) => <option key={p.id} value={p.id}>{p.razonSocial} ({p.documento})</option>)}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label small">Factura / documento</label>
                  <input className="form-control form-control-sm" value={cab.documento} onChange={(e) => setCab({ ...cab, documento: e.target.value })} placeholder="Ej. FE-12345" />
                </div>
              </>
            ) : (
              <div className="col-md-9">
                <label className="form-label small">Motivo del ajuste *</label>
                <input className="form-control form-control-sm" required value={cab.motivo} onChange={(e) => setCab({ ...cab, motivo: e.target.value })} placeholder="Ej. Sobrante en conteo físico" />
              </div>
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
          <div className="card-header bg-body fw-semibold">Productos</div>
          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0 lineas-documento">
              <thead className="table-light">
                <tr><th style={{ minWidth: 280 }}>Producto</th><th style={{ width: 130 }}>Cantidad</th><th style={{ width: 160 }}>Costo unitario</th><th className="text-end" style={{ width: 150 }}>Subtotal</th><th style={{ width: 50 }} /></tr>
              </thead>
              <tbody>
                {lineas.map((l, i) => (
                  <tr key={i}>
                    <td><SelectorProducto productos={lista} valor={l.productoId} onCambiar={(id) => elegirProducto(i, id)} excluir={lineas.map((x) => x.productoId)} /></td>
                    <td><input type="number" className="form-control form-control-sm" min="0.001" step="any" required value={l.cantidad} onChange={(e) => setLinea(i, { cantidad: e.target.value })} /></td>
                    <td><input type="number" className="form-control form-control-sm" min="0" step="any" required={tipo === 'COMPRA'} value={l.costoUnitario} onChange={(e) => setLinea(i, { costoUnitario: e.target.value })} /></td>
                    <td className="text-end">{fmtMoneda(Number(l.cantidad || 0) * Number(l.costoUnitario || 0))}</td>
                    <td><BotonQuitar onClick={() => setLineas(lineas.filter((_, j) => j !== i))} deshabilitado={lineas.length === 1} /></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setLineas([...lineas, { productoId: '', cantidad: '', costoUnitario: '' }])}>
                      <i className="fa-solid fa-plus me-1" />Agregar producto
                    </button>
                  </td>
                  <td className="text-end fw-bold">{fmtMoneda(total)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
        <div className="text-end">
          <button className="btn btn-primary" disabled={guardar.isPending}>
            {guardar.isPending && <span className="spinner-border spinner-border-sm me-1" />}
            <i className="fa-solid fa-floppy-disk me-1" />Registrar entrada
          </button>
        </div>
      </form>
    </>
  );
}

export function DetalleEntrada() {
  const { id } = useParams();
  const { puede } = useAuth();
  const [anular, setAnular] = useState(false);
  const { data: e, isLoading } = useConsulta<Entrada>(`/entradas/${id}`);
  const mut = useMutacion((motivo: string) => http.post(`/entradas/${id}/anular`, { motivo }), { exito: 'Entrada anulada; el stock fue revertido', alExito: () => setAnular(false) });
  if (isLoading || !e) return <Cargando />;

  return (
    <>
      <Encabezado titulo={`Entrada ${e.numero}`} icono="fa-truck-ramp-box" subtitulo={etiqueta(e.tipo)}>
        <Link to="/entradas" className="btn btn-sm btn-light"><i className="fa-solid fa-arrow-left me-1" />Volver</Link>
        <button className="btn btn-sm btn-outline-secondary" onClick={() => window.print()}><i className="fa-solid fa-print me-1" />Imprimir</button>
        {e.estado === 'ACTIVA' && puede('entradas:eliminar') && (
          <button className="btn btn-sm btn-outline-danger" onClick={() => setAnular(true)}><i className="fa-solid fa-ban me-1" />Anular</button>
        )}
      </Encabezado>
      {e.estado === 'ANULADA' && (
        <div className="alert alert-secondary small"><i className="fa-solid fa-ban me-1" />Anulada el {fmtFechaHora(e.anuladaEn)}: {e.motivoAnulacion}</div>
      )}
      <div className="card shadow-sm mb-3">
        <div className="card-body row">
          <div className="col-sm-6 col-lg-3"><Dato etiqueta="Fecha">{fmtFecha(e.fecha)}</Dato></div>
          <div className="col-sm-6 col-lg-3"><Dato etiqueta="Proveedor">{e.proveedor?.razonSocial}</Dato></div>
          <div className="col-sm-6 col-lg-2"><Dato etiqueta="Factura">{e.documento}</Dato></div>
          <div className="col-sm-6 col-lg-2"><Dato etiqueta="Estado"><Insignia valor={e.estado} /></Dato></div>
          <div className="col-sm-6 col-lg-2"><Dato etiqueta="Registrado por">{e.usuario?.nombre}</Dato></div>
          {e.motivo && <div className="col-12"><Dato etiqueta="Motivo">{e.motivo}</Dato></div>}
          {e.observaciones && <div className="col-12"><Dato etiqueta="Observaciones">{e.observaciones}</Dato></div>}
        </div>
      </div>
      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-sm align-middle mb-0">
            <thead className="table-light"><tr><th>Código</th><th>Producto</th><th className="text-end">Cantidad</th><th className="text-end">Costo unitario</th><th className="text-end">Subtotal</th></tr></thead>
            <tbody>
              {e.detalles?.map((d) => (
                <tr key={d.id}>
                  <td><code>{d.producto.codigo}</code></td>
                  <td>{d.producto.nombre}</td>
                  <td className="text-end">{fmtNumero(d.cantidad)} {d.producto.unidad.codigo}</td>
                  <td className="text-end">{fmtCosto(d.costoUnitario)}</td>
                  <td className="text-end">{fmtMoneda(d.subtotal)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={4} className="text-end fw-bold">Total</td><td className="text-end fw-bold">{fmtMoneda(e.total)}</td></tr></tfoot>
          </table>
        </div>
      </div>
      <Confirmar
        abierto={anular}
        titulo={`Anular entrada ${e.numero}`}
        mensaje="Se retirarán del inventario las cantidades de esta entrada. Si la mercancía ya fue consumida o vendida, la anulación no será posible."
        pedirMotivo
        textoBoton="Anular entrada"
        procesando={mut.isPending}
        onConfirmar={(m) => mut.mutate(m)}
        onCerrar={() => setAnular(false)}
      />
    </>
  );
}
