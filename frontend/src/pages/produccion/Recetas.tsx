import { FormEvent, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { http, useConsulta, useMutacion, useOpciones } from '../../api/hooks';
import type { Producto } from '../../api/tipos';
import { useAuth } from '../../auth/AuthContext';
import { Cargando, Encabezado, Vacio } from '../../components/Comunes';
import { BotonQuitar, SelectorProducto } from '../../components/Lineas';
import { fmtCosto, fmtFechaHora, fmtMoneda } from '../../utils/formato';

interface FilaReceta {
  id: number;
  codigo: string;
  nombre: string;
  activo: boolean;
  presentacion: string | null;
  unidad: string;
  items: number;
  tieneReceta: boolean;
  costoEstimadoUnitario: number;
  actualizada: string | null;
}

export function Recetas() {
  const { data, isLoading } = useConsulta<FilaReceta[]>('/recetas');
  return (
    <>
      <Encabezado titulo="Recetas (lista de materiales)" icono="fa-list-check" subtitulo="Insumos que consume cada producto terminado por unidad producida" />
      <div className="card shadow-sm">
        <div className="table-responsive">
          {isLoading ? <Cargando /> : !data?.length ? <Vacio texto="No hay productos terminados. Créelos en Productos." /> : (
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light"><tr><th>Producto</th><th>Presentación</th><th className="text-end">Insumos</th><th className="text-end">Costo estimado / unidad</th><th>Actualizada</th><th /></tr></thead>
              <tbody>
                {data.map((r) => (
                  <tr key={r.id} className={r.activo ? '' : 'text-secondary'}>
                    <td>{r.nombre} <small className="text-secondary">({r.codigo})</small></td>
                    <td>{r.presentacion}</td>
                    <td className="text-end">{r.tieneReceta ? r.items : <span className="badge text-bg-warning">Sin receta</span>}</td>
                    <td className="text-end">{r.tieneReceta ? `${fmtMoneda(r.costoEstimadoUnitario)} / ${r.unidad}` : '—'}</td>
                    <td className="small">{fmtFechaHora(r.actualizada)}</td>
                    <td className="text-end"><Link to={`/recetas/${r.id}`} className="btn btn-sm btn-outline-primary"><i className="fa-solid fa-pen-to-square me-1" />{r.tieneReceta ? 'Ver / editar' : 'Configurar'}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}

interface DetalleReceta {
  producto: Producto & { unidad: { codigo: string } };
  receta: { notas: string | null; items: { insumoId: number; cantidad: number; insumo: Producto & { unidad: { codigo: string } } }[] } | null;
  costoEstimadoUnitario: number;
}

export function EditarReceta() {
  const { productoId } = useParams();
  const { puede } = useAuth();
  const { data, isLoading } = useConsulta<DetalleReceta>(`/recetas/${productoId}`);
  const insumos = useOpciones<Producto>('/productos', { tipo: 'INSUMO', activo: true });
  const [items, setItems] = useState<{ insumoId: string; cantidad: string }[]>([]);
  const [notas, setNotas] = useState('');
  useEffect(() => {
    if (!data) return;
    setItems(data.receta?.items.map((i) => ({ insumoId: String(i.insumoId), cantidad: String(i.cantidad) })) ?? [{ insumoId: '', cantidad: '' }]);
    setNotas(data.receta?.notas ?? '');
  }, [data]);
  const guardar = useMutacion(
    () => http.put(`/recetas/${productoId}`, { notas, items: items.map((i) => ({ insumoId: Number(i.insumoId), cantidad: Number(i.cantidad) })) }),
    { exito: 'Receta guardada' },
  );
  if (isLoading || !data) return <Cargando />;

  const editable = puede('recetas:editar');
  const lista = insumos.data?.data ?? [];
  const costo = items.reduce((s, i) => s + Number(i.cantidad || 0) * (lista.find((x) => String(x.id) === i.insumoId)?.costoPromedio ?? 0), 0);
  const setItem = (k: number, c: Partial<(typeof items)[number]>) => setItems(items.map((x, j) => (j === k ? { ...x, ...c } : x)));
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    guardar.mutate(undefined);
  };

  return (
    <>
      <Encabezado titulo={`Receta · ${data.producto.nombre}`} icono="fa-list-check" subtitulo={`Cantidades de insumo por cada ${data.producto.unidad.codigo} producida`}>
        <Link to="/recetas" className="btn btn-sm btn-light"><i className="fa-solid fa-arrow-left me-1" />Volver</Link>
      </Encabezado>
      <form onSubmit={enviar}>
        <div className="card shadow-sm mb-3">
          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0 lineas-documento">
              <thead className="table-light"><tr><th style={{ minWidth: 300 }}>Insumo</th><th style={{ width: 170 }}>Cantidad por {data.producto.unidad.codigo}</th><th className="text-end">Costo prom.</th><th className="text-end">Costo / {data.producto.unidad.codigo}</th>{editable && <th style={{ width: 50 }} />}</tr></thead>
              <tbody>
                {items.map((i, k) => {
                  const ins = lista.find((x) => String(x.id) === i.insumoId);
                  return (
                    <tr key={k}>
                      <td>{editable ? <SelectorProducto productos={lista} valor={i.insumoId} onCambiar={(v) => setItem(k, { insumoId: v })} excluir={items.map((x) => x.insumoId)} /> : ins?.nombre}</td>
                      <td>
                        <div className="input-group input-group-sm">
                          <input type="number" className="form-control" min="0.0001" step="any" required disabled={!editable} value={i.cantidad} onChange={(e) => setItem(k, { cantidad: e.target.value })} />
                          <span className="input-group-text">{ins?.unidad?.codigo}</span>
                        </div>
                      </td>
                      <td className="text-end">{ins ? fmtCosto(ins.costoPromedio) : ''}</td>
                      <td className="text-end">{ins ? fmtCosto(Number(i.cantidad || 0) * ins.costoPromedio) : ''}</td>
                      {editable && <td><BotonQuitar onClick={() => setItems(items.filter((_, j) => j !== k))} deshabilitado={items.length === 1} /></td>}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>
                    {editable && (
                      <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setItems([...items, { insumoId: '', cantidad: '' }])}>
                        <i className="fa-solid fa-plus me-1" />Agregar insumo
                      </button>
                    )}
                  </td>
                  <td className="text-end fw-bold">{fmtCosto(costo)}</td>
                  {editable && <td />}
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="card-body border-top">
            <label className="form-label small">Notas</label>
            <textarea className="form-control form-control-sm" rows={2} disabled={!editable} value={notas} onChange={(e) => setNotas(e.target.value)} />
          </div>
        </div>
        {editable && (
          <div className="text-end">
            <button className="btn btn-primary" disabled={guardar.isPending}><i className="fa-solid fa-floppy-disk me-1" />Guardar receta</button>
          </div>
        )}
      </form>
    </>
  );
}
