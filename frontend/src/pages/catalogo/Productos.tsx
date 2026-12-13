import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useOpciones } from '../../api/hooks';
import type { Producto, Ref } from '../../api/tipos';
import { CrudPage, Campo } from '../../components/CrudPage';
import { Insignia } from '../../components/Comunes';
import { useAuth } from '../../auth/AuthContext';
import { fmtCosto, fmtMoneda, fmtNumero } from '../../utils/formato';

export function Productos() {
  const { puede } = useAuth();
  const [tipo, setTipo] = useState('');
  const unidades = useOpciones<{ id: number; codigo: string; nombre: string }>('/catalogos/unidades', { activo: true });
  const categorias = useOpciones<Ref>('/catalogos/categorias', { activo: true });
  const presentaciones = useOpciones<Ref>('/catalogos/presentaciones', { activo: true });

  const campos: Campo[] = [
    { nombre: 'codigo', etiqueta: 'Código', requerido: true, col: 4, placeholder: 'Ej. AG-600-P24' },
    { nombre: 'nombre', etiqueta: 'Nombre', requerido: true, col: 8 },
    {
      nombre: 'tipo', etiqueta: 'Tipo', tipo: 'select', requerido: true, col: 4,
      opciones: [{ valor: 'PRODUCTO_TERMINADO', texto: 'Producto terminado' }, { valor: 'INSUMO', texto: 'Insumo' }],
    },
    { nombre: 'categoriaId', etiqueta: 'Categoría', tipo: 'select', numerico: true, col: 4, opciones: categorias.data?.data.map((c) => ({ valor: c.id, texto: c.nombre })) },
    { nombre: 'unidadId', etiqueta: 'Unidad de medida', tipo: 'select', numerico: true, requerido: true, col: 4, opciones: unidades.data?.data.map((u) => ({ valor: u.id, texto: `${u.codigo} - ${u.nombre}` })) },
    {
      nombre: 'presentacionId', etiqueta: 'Presentación', tipo: 'select', numerico: true, col: 4,
      opciones: presentaciones.data?.data.map((p) => ({ valor: p.id, texto: p.nombre })),
      visible: (v) => v.tipo === 'PRODUCTO_TERMINADO',
    },
    { nombre: 'stockMinimo', etiqueta: 'Stock mínimo', tipo: 'number', min: 0, col: 4, ayuda: 'Genera alerta cuando el stock llega a este valor' },
    { nombre: 'costoPromedio', etiqueta: 'Costo inicial', tipo: 'number', min: 0, col: 4, soloCrear: true, ayuda: 'Luego se calcula con las compras (promedio ponderado)' },
    { nombre: 'precioVenta', etiqueta: 'Precio de venta (sin IVA)', tipo: 'number', min: 0, col: 4, visible: (v) => v.tipo === 'PRODUCTO_TERMINADO' },
    {
      nombre: 'ivaPorcentaje', etiqueta: 'Tarifa IVA', tipo: 'select', numerico: true, col: 4, placeholder: 'Por defecto (configuración)',
      opciones: [{ valor: 0, texto: 'Exento (0 %)' }, { valor: 5, texto: '5 %' }, { valor: 19, texto: '19 %' }],
      visible: (v) => v.tipo === 'PRODUCTO_TERMINADO',
    },
    { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'textarea', col: 12 },
    { nombre: 'activo', etiqueta: 'Activo', tipo: 'checkbox', col: 4 },
  ];

  return (
    <CrudPage<Producto>
      titulo="Productos e insumos"
      icono="fa-bottle-water"
      subtitulo="Producto terminado (agua embotellada) e insumos de producción"
      endpoint="/productos"
      modulo="productos"
      nombreEntidad="Producto"
      reporte="stock"
      paramsExtra={{ tipo }}
      filtros={
        <select className="form-select form-select-sm" style={{ width: 'auto' }} value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Todos los tipos</option>
          <option value="PRODUCTO_TERMINADO">Producto terminado</option>
          <option value="INSUMO">Insumos</option>
        </select>
      }
      campos={campos}
      valoresIniciales={{ codigo: '', nombre: '', tipo: 'INSUMO', categoriaId: '', unidadId: '', presentacionId: '', stockMinimo: '0', costoPromedio: '0', precioVenta: '0', ivaPorcentaje: '', descripcion: '', activo: true }}
      aFormulario={(p) => ({
        codigo: p.codigo, nombre: p.nombre, tipo: p.tipo, categoriaId: String(p.categoriaId ?? ''), unidadId: String(p.unidadId),
        presentacionId: String(p.presentacionId ?? ''), stockMinimo: String(p.stockMinimo), costoPromedio: String(p.costoPromedio),
        precioVenta: String(p.precioVenta), ivaPorcentaje: p.ivaPorcentaje == null ? '' : String(p.ivaPorcentaje),
        descripcion: p.descripcion ?? '', activo: p.activo,
      })}
      etiquetaRegistro={(p) => `${p.codigo} ${p.nombre}`}
      columnas={[
        { titulo: 'Código', render: (p) => <code>{p.codigo}</code> },
        { titulo: 'Nombre', render: (p) => <>{p.nombre}{!p.activo && <span className="badge text-bg-light ms-2">Inactivo</span>}</> },
        { titulo: 'Tipo', render: (p) => <Insignia valor={p.tipo} texto={p.tipo === 'INSUMO' ? 'Insumo' : 'Terminado'} /> },
        { titulo: 'Categoría / presentación', render: (p) => p.presentacion?.nombre ?? p.categoria?.nombre ?? '—' },
        { titulo: 'Stock', clase: 'text-end', render: (p) => <span className={p.stockActual <= p.stockMinimo ? 'text-danger fw-semibold' : ''}>{fmtNumero(p.stockActual)} <small className="text-secondary">{p.unidad?.codigo}</small></span> },
        { titulo: 'Costo prom.', clase: 'text-end', render: (p) => fmtCosto(p.costoPromedio) },
        { titulo: 'Precio', clase: 'text-end', render: (p) => (p.tipo === 'PRODUCTO_TERMINADO' ? fmtMoneda(p.precioVenta) : '—') },
      ]}
      acciones={(p) => (
        <>
          {puede('stock:ver') && (
            <Link className="btn btn-sm btn-link" title="Kardex" to={`/stock/kardex/${p.id}`}>
              <i className="fa-solid fa-clock-rotate-left" />
            </Link>
          )}
          {p.tipo === 'PRODUCTO_TERMINADO' && puede('recetas:ver') && (
            <Link className={`btn btn-sm btn-link ${p.receta?._count.items ? '' : 'text-warning'}`} title={p.receta?._count.items ? 'Receta' : 'Sin receta'} to={`/recetas/${p.id}`}>
              <i className="fa-solid fa-list-check" />
            </Link>
          )}
        </>
      )}
    />
  );
}
