import type { Producto } from '../api/tipos';
import { fmtNumero } from '../utils/formato';

/** Selector de producto con stock y unidad visibles */
export function SelectorProducto({
  productos, valor, onCambiar, excluir = [],
}: { productos: Producto[]; valor: string; onCambiar: (id: string) => void; excluir?: string[] }) {
  return (
    <select className="form-select form-select-sm" value={valor} required onChange={(e) => onCambiar(e.target.value)}>
      <option value="">Seleccione producto...</option>
      {productos
        .filter((p) => !excluir.includes(String(p.id)) || String(p.id) === valor)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {p.codigo} · {p.nombre} (stock {fmtNumero(p.stockActual)} {p.unidad?.codigo})
          </option>
        ))}
    </select>
  );
}

export function BotonQuitar({ onClick, deshabilitado }: { onClick: () => void; deshabilitado?: boolean }) {
  return (
    <button type="button" className="btn btn-sm btn-outline-danger" onClick={onClick} disabled={deshabilitado} title="Quitar línea">
      <i className="fa-solid fa-xmark" />
    </button>
  );
}
