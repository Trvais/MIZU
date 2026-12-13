import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useConsulta, useLista, useOpciones } from '../../api/hooks';
import type { Producto, Ref } from '../../api/tipos';
import { BotonExportar, Buscador, Cargando, Encabezado, FiltroFechas, Insignia, Paginacion, Vacio } from '../../components/Comunes';
import { etiqueta, fmtCosto, fmtFecha, fmtMoneda, fmtNumero } from '../../utils/formato';

interface Resumen { productos: number; valorTotal: number; valorProductoTerminado: number; valorInsumos: number; bajos: number; agotados: number }

export function Stock() {
  const [params] = useSearchParams();
  const [f, setF] = useState({ page: 1, q: '', tipo: '', categoriaId: '', estado: params.get('estado') ?? '' });
  const set = (c: Partial<typeof f>) => setF((s) => ({ ...s, page: 1, ...c }));
  const { data, isLoading } = useLista<Producto>('/stock', { ...f, pageSize: 25 });
  const resumen = useConsulta<Resumen>('/stock/resumen');
  const categorias = useOpciones<Ref>('/catalogos/categorias', { activo: true });
  const r = resumen.data;

  return (
    <>
      <Encabezado titulo="Stock y kardex" icono="fa-boxes-stacked" subtitulo="Existencias en tiempo real de la bodega principal">
        <BotonExportar reporte="stock" params={{ ...f, page: undefined }} />
      </Encabezado>
      {r && (
        <div className="row g-3 mb-3">
          <div className="col-6 col-lg-3"><div className="kpi"><div className="kpi-titulo">Valor del inventario</div><div className="kpi-valor">{fmtMoneda(r.valorTotal)}</div></div></div>
          <div className="col-6 col-lg-3"><div className="kpi"><div className="kpi-titulo">Producto terminado</div><div className="kpi-valor">{fmtMoneda(r.valorProductoTerminado)}</div></div></div>
          <div className="col-6 col-lg-3"><div className="kpi"><div className="kpi-titulo">Insumos</div><div className="kpi-valor">{fmtMoneda(r.valorInsumos)}</div></div></div>
          <div className="col-6 col-lg-3">
            <button className="kpi border-0 w-100 text-start" onClick={() => set({ estado: 'bajo' })}>
              <div className="kpi-titulo">Alertas de stock</div>
              <div className="kpi-valor">
                <span className="text-warning">{r.bajos} bajo(s)</span> · <span className="text-danger">{r.agotados} agotado(s)</span>
              </div>
            </button>
          </div>
        </div>
      )}
      <div className="card shadow-sm">
        <div className="card-header bg-body d-flex flex-wrap gap-2 align-items-center">
          <Buscador valor={f.q} onCambiar={(q) => set({ q })} placeholder="Código o nombre" />
          <select className="form-select form-select-sm" style={{ width: 'auto' }} value={f.tipo} onChange={(e) => set({ tipo: e.target.value })}>
            <option value="">Todos los tipos</option>
            <option value="PRODUCTO_TERMINADO">Producto terminado</option>
            <option value="INSUMO">Insumos</option>
          </select>
          <select className="form-select form-select-sm" style={{ width: 'auto' }} value={f.categoriaId} onChange={(e) => set({ categoriaId: e.target.value })}>
            <option value="">Todas las categorías</option>
            {categorias.data?.data.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <select className="form-select form-select-sm" style={{ width: 'auto' }} value={f.estado} onChange={(e) => set({ estado: e.target.value })}>
            <option value="">Todos los estados</option>
            <option value="bajo">Stock bajo o agotado</option>
            <option value="agotado">Agotados</option>
            <option value="ok">Stock suficiente</option>
          </select>
        </div>
        <div className="table-responsive">
          {isLoading ? <Cargando /> : !data?.data.length ? <Vacio /> : (
            <table className="table table-sm table-hover align-middle mb-0">
              <thead className="table-light">
                <tr><th>Código</th><th>Producto</th><th>Tipo</th><th className="text-end">Stock</th><th className="text-end">Mínimo</th><th className="text-end">Costo prom.</th><th className="text-end">Valor</th><th>Estado</th><th /></tr>
              </thead>
              <tbody>
                {data.data.map((p) => (
                  <tr key={p.id}>
                    <td><code>{p.codigo}</code></td>
                    <td>{p.nombre}<div className="small text-secondary">{p.presentacion?.nombre ?? p.categoria?.nombre}</div></td>
                    <td><Insignia valor={p.tipo} texto={p.tipo === 'INSUMO' ? 'Insumo' : 'Terminado'} /></td>
                    <td className="text-end fw-semibold">{fmtNumero(p.stockActual)} <small className="text-secondary">{p.unidad?.codigo}</small></td>
                    <td className="text-end text-secondary">{fmtNumero(p.stockMinimo)}</td>
                    <td className="text-end">{fmtCosto(p.costoPromedio)}</td>
                    <td className="text-end">{fmtMoneda(p.valorInventario)}</td>
                    <td><Insignia valor={p.estadoStock ?? 'ok'} /></td>
                    <td><Link to={`/stock/kardex/${p.id}`} className="btn btn-sm btn-link" title="Ver kardex"><i className="fa-solid fa-clock-rotate-left me-1" />Kardex</Link></td>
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

interface Movimiento {
  id: number;
  fecha: string;
  tipo: string;
  cantidad: number;
  saldo: number;
  costoUnitario: number;
  costoPromedio: number;
  referencia: string;
  descripcion: string | null;
  entradaId: number | null;
  salidaId: number | null;
  ordenProduccionId: number | null;
  usuario: { nombre: string };
}
interface Kardex {
  producto: Producto;
  resumen: { entradas: number; salidas: number; neto: number };
  data: Movimiento[];
  total: number;
  page: number;
  totalPages: number;
}

function enlaceDocumento(m: Movimiento) {
  if (m.entradaId) return `/entradas/${m.entradaId}`;
  if (m.salidaId) return m.tipo === 'VENTA' || m.referencia.startsWith('VEN') ? `/ventas/${m.salidaId}` : `/ajustes/${m.salidaId}`;
  if (m.ordenProduccionId) return `/produccion/${m.ordenProduccionId}`;
  return null;
}

export function KardexProducto() {
  const { id } = useParams();
  const [f, setF] = useState({ page: 1, desde: '', hasta: '' });
  const { data, isLoading } = useConsulta<Kardex>(`/stock/kardex/${id}`, { ...f, pageSize: 50 });
  if (isLoading || !data) return <Cargando />;
  const p = data.producto;

  return (
    <>
      <Encabezado titulo={`Kardex · ${p.nombre}`} icono="fa-clock-rotate-left" subtitulo={`${p.codigo} · Unidad: ${p.unidad?.codigo} · Historial de movimientos en orden de registro`}>
        <Link to="/stock" className="btn btn-sm btn-light"><i className="fa-solid fa-arrow-left me-1" />Stock</Link>
        <BotonExportar reporte="kardex" params={{ productoId: id, desde: f.desde, hasta: f.hasta }} />
      </Encabezado>
      <div className="row g-3 mb-3">
        <div className="col-6 col-lg-3"><div className="kpi"><div className="kpi-titulo">Stock actual</div><div className="kpi-valor">{fmtNumero(p.stockActual)} <small className="fs-6 text-secondary">{p.unidad?.codigo}</small></div><Insignia valor={p.estadoStock ?? 'ok'} /></div></div>
        <div className="col-6 col-lg-3"><div className="kpi"><div className="kpi-titulo">Costo promedio</div><div className="kpi-valor">{fmtCosto(p.costoPromedio)}</div><small className="text-secondary">Valor {fmtMoneda(p.valorInventario)}</small></div></div>
        <div className="col-6 col-lg-3"><div className="kpi"><div className="kpi-titulo">Entradas (periodo)</div><div className="kpi-valor text-success">+{fmtNumero(data.resumen.entradas)}</div></div></div>
        <div className="col-6 col-lg-3"><div className="kpi"><div className="kpi-titulo">Salidas (periodo)</div><div className="kpi-valor text-danger">−{fmtNumero(data.resumen.salidas)}</div></div></div>
      </div>
      <div className="card shadow-sm">
        <div className="card-header bg-body"><FiltroFechas desde={f.desde} hasta={f.hasta} onCambiar={(desde, hasta) => setF({ page: 1, desde, hasta })} /></div>
        <div className="table-responsive">
          {!data.data.length ? <Vacio texto="Sin movimientos en el periodo." /> : (
            <table className="table table-sm table-hover align-middle mb-0">
              <thead className="table-light">
                <tr><th>Fecha</th><th>Tipo</th><th>Referencia</th><th>Detalle</th><th className="text-end">Entrada</th><th className="text-end">Salida</th><th className="text-end">Saldo</th><th className="text-end">Costo unit.</th><th className="text-end">Costo prom.</th><th>Usuario</th></tr>
              </thead>
              <tbody>
                {data.data.map((m) => {
                  const enlace = enlaceDocumento(m);
                  return (
                    <tr key={m.id}>
                      <td className="text-nowrap">{fmtFecha(m.fecha)}</td>
                      <td><span className="small">{etiqueta(m.tipo)}</span></td>
                      <td>{enlace ? <Link to={enlace}>{m.referencia}</Link> : m.referencia}</td>
                      <td className="small">{m.descripcion}</td>
                      <td className="text-end text-success">{m.cantidad > 0 ? fmtNumero(m.cantidad) : ''}</td>
                      <td className="text-end text-danger">{m.cantidad < 0 ? fmtNumero(-m.cantidad) : ''}</td>
                      <td className="text-end fw-semibold">{fmtNumero(m.saldo)}</td>
                      <td className="text-end">{fmtCosto(m.costoUnitario)}</td>
                      <td className="text-end text-secondary">{fmtCosto(m.costoPromedio)}</td>
                      <td className="small">{m.usuario.nombre}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className="card-footer bg-body"><Paginacion pagina={data.page} totalPaginas={data.totalPages} total={data.total} onCambiar={(page) => setF((s) => ({ ...s, page }))} /></div>
      </div>
    </>
  );
}
