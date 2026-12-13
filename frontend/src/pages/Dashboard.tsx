import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { useConsulta } from '../api/hooks';
import type { Producto } from '../api/tipos';
import { useAuth } from '../auth/AuthContext';
import { Cargando, Encabezado, FiltroFechas, Insignia, Vacio } from '../components/Comunes';
import { fmtCompacto, fmtMoneda, fmtNumero, hoy, sumarDias } from '../utils/formato';

interface Datos {
  filtros: { desde: string; hasta: string; agrupar: 'dia' | 'mes' };
  kpis: {
    produccionUnidades: number; ventasTotal: number; ventasDocumentos: number; comprasTotal: number;
    mermasCosto: number; ordenesAbiertas: number; alertasStock: number; valorInventario: number;
  };
  presentaciones: string[];
  produccionPorPeriodo: Record<string, number | string>[];
  produccionPorPresentacion: { nombre: string; cantidad: number }[];
  ventasPorPeriodo: { periodo: string; total: number; documentos: number }[];
  entradasVsSalidas: { periodo: string; entradas: number; salidas: number }[];
  topClientes: { clienteId: number; nombre: string; total: number; compras: number }[];
  topProductos: { productoId: number; nombre: string; cantidad: number; total: number }[];
  stockBajo: (Producto & { unidad: { codigo: string } })[];
}

// Paleta categórica validada (orden fijo; el color sigue a la entidad, nunca al rango)
const SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
const TINTA = { secundaria: '#52514e', tenue: '#898781', grid: '#e1e0d9', eje: '#c3c2b7', superficie: '#ffffff' };

const ejeX = {
  tick: { fill: TINTA.tenue, fontSize: 11 },
  axisLine: { stroke: TINTA.eje },
  tickLine: false,
  minTickGap: 16,
} as const;
const ejeY = { tick: { fill: TINTA.tenue, fontSize: 11 }, axisLine: false, tickLine: false, width: 56 } as const;
const tooltipEstilo = {
  contentStyle: { borderRadius: 8, border: '1px solid rgba(11,11,11,.1)', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,.08)' },
  labelStyle: { color: '#0b0b0b', fontWeight: 600 },
  itemStyle: { color: TINTA.secundaria },
  cursor: { fill: 'rgba(11,83,148,.06)' },
};

function etiquetaPeriodo(p: string, agrupar: 'dia' | 'mes') {
  if (agrupar === 'mes') {
    const [a, m] = p.split('-');
    return new Date(Number(a), Number(m) - 1, 1).toLocaleDateString('es-CO', { month: 'short', year: '2-digit' });
  }
  return `${p.slice(8, 10)}/${p.slice(5, 7)}`;
}

function Kpi({ titulo, valor, icono, color, detalle, enlace }: { titulo: string; valor: string; icono: string; color: string; detalle?: string; enlace?: string }) {
  const cuerpo = (
    <div className="kpi d-flex gap-3 align-items-start">
      <span className={`kpi-icono bg-${color}-subtle text-${color}-emphasis`}><i className={`fa-solid ${icono}`} /></span>
      <div className="min-w-0">
        <div className="kpi-titulo">{titulo}</div>
        <div className="kpi-valor text-body">{valor}</div>
        {detalle && <div className="small text-secondary">{detalle}</div>}
      </div>
    </div>
  );
  return <div className="col-6 col-xl-3">{enlace ? <Link to={enlace} className="text-decoration-none">{cuerpo}</Link> : cuerpo}</div>;
}

function Tarjeta({ titulo, children, accion }: { titulo: string; children: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <div className="card shadow-sm h-100">
      <div className="card-header bg-body d-flex justify-content-between align-items-center">
        <span className="fw-semibold">{titulo}</span>
        {accion}
      </div>
      <div className="card-body">{children}</div>
    </div>
  );
}

export function Dashboard() {
  const { puede } = useAuth();
  const [rango, setRango] = useState({ desde: sumarDias(hoy(), -29), hasta: hoy() });
  const [agrupar, setAgrupar] = useState<'' | 'dia' | 'mes'>('');
  const { data, isLoading, isFetching } = useConsulta<Datos>('/dashboard', { ...rango, agrupar });
  if (isLoading || !data) return <Cargando />;

  const k = data.kpis;
  const ag = data.filtros.agrupar;
  const colorPresentacion = (nombre: string) => SERIES[data.presentaciones.indexOf(nombre) % SERIES.length];
  const totalProduccion = data.produccionPorPresentacion.reduce((s, p) => s + p.cantidad, 0);
  const fmtPeriodo = (p: string) => etiquetaPeriodo(p, ag);

  return (
    <>
      <Encabezado titulo="Dashboard" icono="fa-gauge-high" subtitulo="Producción, ventas e inventario">
        <FiltroFechas desde={rango.desde} hasta={rango.hasta} onCambiar={(desde, hasta) => setRango({ desde: desde || sumarDias(hoy(), -29), hasta: hasta || hoy() })} />
        <div className="btn-group btn-group-sm">
          {([['', 'Auto'], ['dia', 'Día'], ['mes', 'Mes']] as const).map(([v, t]) => (
            <button key={v} className={`btn ${agrupar === v ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setAgrupar(v)}>{t}</button>
          ))}
        </div>
        {isFetching && <span className="spinner-border spinner-border-sm text-secondary align-self-center" />}
      </Encabezado>

      <div className="row g-3 mb-3">
        <Kpi titulo="Producción" valor={fmtNumero(k.produccionUnidades)} icono="fa-industry" color="primary" detalle="unidades producidas" enlace={puede('produccion:ver') ? '/produccion' : undefined} />
        <Kpi titulo="Ventas" valor={fmtMoneda(k.ventasTotal)} icono="fa-cart-shopping" color="success" detalle={`${k.ventasDocumentos} venta(s), IVA incluido`} enlace={puede('ventas:ver') ? '/ventas' : undefined} />
        <Kpi titulo="Compras" valor={fmtMoneda(k.comprasTotal)} icono="fa-truck-ramp-box" color="info" detalle={`Mermas: ${fmtMoneda(k.mermasCosto)}`} enlace={puede('entradas:ver') ? '/entradas' : undefined} />
        <Kpi
          titulo="Inventario"
          valor={fmtMoneda(k.valorInventario)}
          icono={k.alertasStock ? 'fa-triangle-exclamation' : 'fa-boxes-stacked'}
          color={k.alertasStock ? 'warning' : 'secondary'}
          detalle={`${k.alertasStock} alerta(s) · ${k.ordenesAbiertas} orden(es) abiertas`}
          enlace={puede('stock:ver') ? '/stock?estado=bajo' : undefined}
        />
      </div>

      <div className="row g-3 mb-3">
        <div className="col-xl-8">
          <Tarjeta titulo={`Producción por ${ag === 'mes' ? 'mes' : 'día'} y presentación`}>
            {!totalProduccion ? <Vacio texto="Sin producción finalizada en el periodo." /> : (
              <ResponsiveContainer width="100%" height={290}>
                <BarChart data={data.produccionPorPeriodo} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barCategoryGap="20%">
                  <CartesianGrid vertical={false} stroke={TINTA.grid} />
                  <XAxis dataKey="periodo" tickFormatter={fmtPeriodo} {...ejeX} />
                  <YAxis tickFormatter={fmtCompacto} {...ejeY} />
                  <Tooltip {...tooltipEstilo} labelFormatter={(l) => fmtPeriodo(String(l))} formatter={(v: number, n) => [fmtNumero(v), n]} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: TINTA.secundaria }} />
                  {data.presentaciones.map((p, i) => (
                    <Bar
                      key={p}
                      dataKey={p}
                      stackId="prod"
                      fill={colorPresentacion(p)}
                      stroke={TINTA.superficie}
                      strokeWidth={1}
                      radius={i === data.presentaciones.length - 1 ? [4, 4, 0, 0] : 0}
                      maxBarSize={36}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            )}
          </Tarjeta>
        </div>
        <div className="col-xl-4">
          <Tarjeta titulo="Participación por presentación">
            {!totalProduccion ? <Vacio /> : (
              <div className="d-flex flex-column gap-3 pt-1">
                {data.produccionPorPresentacion.map((p) => {
                  const pct = (p.cantidad / totalProduccion) * 100;
                  return (
                    <div key={p.nombre}>
                      <div className="d-flex justify-content-between small mb-1">
                        <span><span className="d-inline-block rounded-circle me-2" style={{ width: 8, height: 8, background: colorPresentacion(p.nombre) }} />{p.nombre}</span>
                        <span className="text-secondary">{fmtNumero(p.cantidad)} · {pct.toFixed(1)} %</span>
                      </div>
                      <div className="progress" style={{ height: 8 }} role="progressbar" aria-label={p.nombre} aria-valuenow={pct}>
                        <div className="progress-bar" style={{ width: `${pct}%`, background: colorPresentacion(p.nombre) }} />
                      </div>
                    </div>
                  );
                })}
                <div className="small text-secondary border-top pt-2">Total: {fmtNumero(totalProduccion)} unidades producidas</div>
              </div>
            )}
          </Tarjeta>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-xl-6">
          <Tarjeta titulo="Ventas (total con IVA)">
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={data.ventasPorPeriodo} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradVentas" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={SERIES[0]} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={SERIES[0]} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={TINTA.grid} />
                <XAxis dataKey="periodo" tickFormatter={fmtPeriodo} {...ejeX} />
                <YAxis tickFormatter={fmtCompacto} {...ejeY} />
                <Tooltip {...tooltipEstilo} cursor={{ stroke: TINTA.eje }} labelFormatter={(l) => fmtPeriodo(String(l))} formatter={(v: number) => [fmtMoneda(v), 'Ventas']} />
                <Area type="monotone" dataKey="total" stroke={SERIES[0]} strokeWidth={2} fill="url(#gradVentas)" activeDot={{ r: 4, stroke: TINTA.superficie, strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </Tarjeta>
        </div>
        <div className="col-xl-6">
          <Tarjeta titulo="Entradas vs. salidas (valor a costo)">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.entradasVsSalidas} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barGap={2}>
                <CartesianGrid vertical={false} stroke={TINTA.grid} />
                <XAxis dataKey="periodo" tickFormatter={fmtPeriodo} {...ejeX} />
                <YAxis tickFormatter={fmtCompacto} {...ejeY} />
                <Tooltip {...tooltipEstilo} labelFormatter={(l) => fmtPeriodo(String(l))} formatter={(v: number, n) => [fmtMoneda(v), n]} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: TINTA.secundaria }} />
                <Bar dataKey="entradas" name="Entradas (compras)" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Bar dataKey="salidas" name="Salidas (ventas y mermas)" fill={SERIES[1]} radius={[4, 4, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </Tarjeta>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-xl-4">
          <Tarjeta titulo="Top clientes">
            {!data.topClientes.length ? <Vacio /> : (
              <ResponsiveContainer width="100%" height={Math.max(160, data.topClientes.length * 34)}>
                <BarChart data={data.topClientes} layout="vertical" margin={{ top: 0, right: 64, left: 0, bottom: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="nombre" width={150} tick={{ fill: TINTA.secundaria, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)} />
                  <Tooltip {...tooltipEstilo} formatter={(v: number, _n, item) => [`${fmtMoneda(v)} · ${item.payload.compras} compra(s)`, 'Total']} />
                  <Bar dataKey="total" fill={SERIES[0]} radius={[0, 4, 4, 0]} maxBarSize={18} label={{ position: 'right', fill: TINTA.secundaria, fontSize: 11, formatter: (v: number) => fmtCompacto(v) }} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Tarjeta>
        </div>
        <div className="col-xl-4">
          <Tarjeta titulo="Productos más vendidos">
            {!data.topProductos.length ? <Vacio /> : (
              <table className="table table-sm mb-0">
                <thead><tr><th>Producto</th><th className="text-end">Cantidad</th><th className="text-end">Total</th></tr></thead>
                <tbody>
                  {data.topProductos.map((p) => (
                    <tr key={p.productoId}><td>{p.nombre}</td><td className="text-end">{fmtNumero(p.cantidad)}</td><td className="text-end">{fmtMoneda(p.total)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </Tarjeta>
        </div>
        <div className="col-xl-4">
          <Tarjeta
            titulo="Productos con stock bajo"
            accion={puede('stock:ver') && <Link to="/stock?estado=bajo" className="small">Ver todos</Link>}
          >
            {!data.stockBajo.length ? (
              <div className="text-success small"><i className="fa-solid fa-circle-check me-1" />Todos los productos están sobre su stock mínimo.</div>
            ) : (
              <table className="table table-sm mb-0">
                <thead><tr><th>Producto</th><th className="text-end">Stock</th><th className="text-end">Mínimo</th><th /></tr></thead>
                <tbody>
                  {data.stockBajo.map((p) => (
                    <tr key={p.id}>
                      <td>{puede('stock:ver') ? <Link to={`/stock/kardex/${p.id}`}>{p.nombre}</Link> : p.nombre}</td>
                      <td className="text-end fw-semibold">{fmtNumero(p.stockActual)} <small className="text-secondary">{p.unidad.codigo}</small></td>
                      <td className="text-end text-secondary">{fmtNumero(p.stockMinimo)}</td>
                      <td><Insignia valor={p.estadoStock ?? 'bajo'} texto={p.estadoStock === 'agotado' ? 'Agotado' : 'Bajo'} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
