import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Cliente, Entrada, Proveedor, Salida } from '../../api/tipos';
import { useConsulta } from '../../api/hooks';
import { CrudPage, Campo } from '../../components/CrudPage';
import { Cargando, Dato, Encabezado, FiltroFechas, Insignia, Vacio } from '../../components/Comunes';
import { fmtFecha, fmtMoneda, fmtNumero } from '../../utils/formato';

const camposContacto: Campo[] = [
  { nombre: 'contacto', etiqueta: 'Persona de contacto', col: 6 },
  { nombre: 'telefono', etiqueta: 'Teléfono', col: 6 },
  { nombre: 'email', etiqueta: 'Correo electrónico', tipo: 'email', col: 6 },
  { nombre: 'ciudad', etiqueta: 'Ciudad / municipio', col: 6 },
  { nombre: 'direccion', etiqueta: 'Dirección', col: 12 },
  { nombre: 'activo', etiqueta: 'Activo', tipo: 'checkbox', col: 12 },
];

const estado = (activo: boolean) =>
  activo ? <span className="badge text-bg-success">Activo</span> : <span className="badge text-bg-secondary">Inactivo</span>;

export function Clientes() {
  return (
    <CrudPage<Cliente>
      titulo="Clientes"
      icono="fa-users"
      endpoint="/clientes"
      modulo="clientes"
      nombreEntidad="Cliente"
      reporte="clientes"
      campos={[
        {
          nombre: 'tipoDocumento', etiqueta: 'Tipo doc.', tipo: 'select', requerido: true, col: 3,
          opciones: [
            { valor: 'CC', texto: 'CC' }, { valor: 'NIT', texto: 'NIT' }, { valor: 'CE', texto: 'CE' },
            { valor: 'PAS', texto: 'Pasaporte' }, { valor: 'TI', texto: 'TI' },
          ],
        },
        { nombre: 'documento', etiqueta: 'Número de documento', requerido: true, col: 3 },
        { nombre: 'nombre', etiqueta: 'Nombre o razón social', requerido: true, col: 6 },
        ...camposContacto,
      ]}
      valoresIniciales={{ tipoDocumento: 'CC', documento: '', nombre: '', contacto: '', telefono: '', email: '', ciudad: '', direccion: '', activo: true }}
      etiquetaRegistro={(c) => c.nombre}
      columnas={[
        { titulo: 'Documento', render: (c) => <span className="text-nowrap">{c.tipoDocumento} {c.documento}</span> },
        { titulo: 'Nombre', render: (c) => <Link to={`/clientes/${c.id}`}>{c.nombre}</Link> },
        { titulo: 'Contacto', render: (c) => c.contacto ?? '' },
        { titulo: 'Teléfono', render: (c) => c.telefono ?? '' },
        { titulo: 'Ciudad', render: (c) => c.ciudad ?? '' },
        { titulo: 'Estado', render: (c) => estado(c.activo) },
      ]}
      acciones={(c) => (
        <Link className="btn btn-sm btn-link" title="Historial de compras" to={`/clientes/${c.id}`}>
          <i className="fa-solid fa-clock-rotate-left" />
        </Link>
      )}
    />
  );
}

export function Proveedores() {
  return (
    <CrudPage<Proveedor>
      titulo="Proveedores"
      icono="fa-truck-field"
      endpoint="/proveedores"
      modulo="proveedores"
      nombreEntidad="Proveedor"
      reporte="proveedores"
      campos={[
        { nombre: 'documento', etiqueta: 'NIT / documento', requerido: true, col: 4 },
        { nombre: 'razonSocial', etiqueta: 'Razón social', requerido: true, col: 8 },
        ...camposContacto,
      ]}
      valoresIniciales={{ documento: '', razonSocial: '', contacto: '', telefono: '', email: '', ciudad: '', direccion: '', activo: true }}
      etiquetaRegistro={(p) => p.razonSocial}
      columnas={[
        { titulo: 'NIT', render: (p) => p.documento },
        { titulo: 'Razón social', render: (p) => <Link to={`/proveedores/${p.id}`}>{p.razonSocial}</Link> },
        { titulo: 'Contacto', render: (p) => p.contacto ?? '' },
        { titulo: 'Teléfono', render: (p) => p.telefono ?? '' },
        { titulo: 'Ciudad', render: (p) => p.ciudad ?? '' },
        { titulo: 'Estado', render: (p) => estado(p.activo) },
      ]}
      acciones={(p) => (
        <Link className="btn btn-sm btn-link" title="Historial de entradas" to={`/proveedores/${p.id}`}>
          <i className="fa-solid fa-clock-rotate-left" />
        </Link>
      )}
    />
  );
}

interface Historial {
  resumen: { compras: number; total: number; ultimaCompra: string | null };
  cliente?: Cliente;
  proveedor?: Proveedor;
  ventas?: Salida[];
  entradas?: Entrada[];
}

/** Ficha del cliente o proveedor con su historial de compras/entradas */
export function HistorialTercero({ tipo }: { tipo: 'clientes' | 'proveedores' }) {
  const { id } = useParams();
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const { data, isLoading } = useConsulta<Historial>(`/${tipo}/${id}/historial`, { desde, hasta });
  if (isLoading || !data) return <Cargando />;

  const esCliente = tipo === 'clientes';
  const t = (esCliente ? data.cliente : data.proveedor)!;
  const nombre = esCliente ? (t as Cliente).nombre : (t as Proveedor).razonSocial;
  const docs = (esCliente ? data.ventas : data.entradas) ?? [];

  return (
    <>
      <Encabezado titulo={nombre} icono={esCliente ? 'fa-user' : 'fa-truck-field'} subtitulo={esCliente ? 'Historial de compras del cliente' : 'Historial de entradas del proveedor'}>
        <Link to={`/${tipo}`} className="btn btn-sm btn-light"><i className="fa-solid fa-arrow-left me-1" />Volver</Link>
      </Encabezado>
      <div className="row g-3 mb-3">
        <div className="col-lg-4">
          <div className="card shadow-sm h-100">
            <div className="card-body">
              <Dato etiqueta="Documento">{esCliente ? `${(t as Cliente).tipoDocumento} ` : ''}{t.documento}</Dato>
              <Dato etiqueta="Contacto">{t.contacto}</Dato>
              <Dato etiqueta="Teléfono">{t.telefono}</Dato>
              <Dato etiqueta="Correo">{t.email}</Dato>
              <Dato etiqueta="Dirección">{[t.direccion, t.ciudad].filter(Boolean).join(', ')}</Dato>
            </div>
          </div>
        </div>
        <div className="col-lg-8">
          <div className="row g-3">
            <div className="col-sm-4"><div className="kpi"><div className="kpi-titulo">{esCliente ? 'Compras' : 'Entradas'}</div><div className="kpi-valor">{fmtNumero(data.resumen.compras)}</div></div></div>
            <div className="col-sm-4"><div className="kpi"><div className="kpi-titulo">Total</div><div className="kpi-valor">{fmtMoneda(data.resumen.total)}</div></div></div>
            <div className="col-sm-4"><div className="kpi"><div className="kpi-titulo">Última</div><div className="kpi-valor">{fmtFecha(data.resumen.ultimaCompra) || '—'}</div></div></div>
          </div>
        </div>
      </div>
      <div className="card shadow-sm">
        <div className="card-header bg-body"><FiltroFechas desde={desde} hasta={hasta} onCambiar={(d, h) => { setDesde(d); setHasta(h); }} /></div>
        <div className="table-responsive">
          {!docs.length ? (
            <Vacio />
          ) : (
            <table className="table table-sm table-hover align-middle mb-0">
              <thead className="table-light">
                <tr><th>Número</th><th>Fecha</th><th>Documento</th><th>Productos</th><th className="text-end">Total</th><th>Estado</th></tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td><Link to={esCliente ? `/ventas/${d.id}` : `/entradas/${d.id}`}>{d.numero}</Link></td>
                    <td>{fmtFecha(d.fecha)}</td>
                    <td>{d.documento}</td>
                    <td className="small">{d.detalles?.map((x) => `${fmtNumero(x.cantidad)} × ${x.producto.nombre}`).join(', ')}</td>
                    <td className="text-end">{fmtMoneda(d.total)}</td>
                    <td><Insignia valor={d.estado} /></td>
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
