import { useState } from 'react';
import { useConsulta, useLista } from '../../api/hooks';
import { BotonExportar, Buscador, Cargando, Encabezado, FiltroFechas, Modal, Paginacion, Vacio } from '../../components/Comunes';
import { fmtFechaHora } from '../../utils/formato';

interface Registro {
  id: number;
  accion: string;
  entidad: string;
  entidadId: string | null;
  descripcion: string | null;
  ip: string | null;
  createdAt: string;
  usuario: { id: number; nombre: string; email: string } | null;
}
interface Detalle extends Registro {
  datosAntes: unknown;
  datosDespues: unknown;
  userAgent: string | null;
}

const COLOR_ACCION: Record<string, string> = {
  CREAR: 'success', EDITAR: 'primary', ELIMINAR: 'danger', ANULAR: 'danger', CANCELAR: 'danger', LOGIN: 'info',
  LOGOUT: 'secondary', LOGIN_FALLIDO: 'warning', INICIAR: 'warning', FINALIZAR: 'success', EXPORTAR: 'secondary',
};

export function Auditoria() {
  const [f, setF] = useState({ page: 1, q: '', usuarioId: '', entidad: '', accion: '', desde: '', hasta: '' });
  const [verId, setVerId] = useState<number | null>(null);
  const opciones = useConsulta<{ entidades: string[]; acciones: string[]; usuarios: { id: number; nombre: string }[] }>('/auditoria/opciones');
  const { data, isLoading } = useLista<Registro>('/auditoria', { ...f, pageSize: 25 });
  const detalle = useConsulta<Detalle>(verId ? `/auditoria/${verId}` : null);
  const set = (cambios: Partial<typeof f>) => setF((s) => ({ ...s, page: 1, ...cambios }));
  const { page: _p, ...filtrosExport } = f;
  void _p;

  return (
    <>
      <Encabezado titulo="Auditoría" icono="fa-clipboard-list" subtitulo="Quién hizo cada movimiento y cuándo">
        <BotonExportar reporte="auditoria" params={filtrosExport} />
      </Encabezado>
      <div className="card shadow-sm">
        <div className="card-header bg-body d-flex flex-wrap gap-2 align-items-center">
          <Buscador valor={f.q} onCambiar={(q) => set({ q })} placeholder="Buscar en descripción..." />
          <select className="form-select form-select-sm" style={{ width: 'auto' }} value={f.usuarioId} onChange={(e) => set({ usuarioId: e.target.value })}>
            <option value="">Todos los usuarios</option>
            {opciones.data?.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </select>
          <select className="form-select form-select-sm" style={{ width: 'auto' }} value={f.entidad} onChange={(e) => set({ entidad: e.target.value })}>
            <option value="">Todas las entidades</option>
            {opciones.data?.entidades.map((x) => <option key={x}>{x}</option>)}
          </select>
          <select className="form-select form-select-sm" style={{ width: 'auto' }} value={f.accion} onChange={(e) => set({ accion: e.target.value })}>
            <option value="">Todas las acciones</option>
            {opciones.data?.acciones.map((x) => <option key={x}>{x}</option>)}
          </select>
          <FiltroFechas desde={f.desde} hasta={f.hasta} onCambiar={(desde, hasta) => set({ desde, hasta })} />
        </div>
        <div className="table-responsive">
          {isLoading ? <Cargando /> : !data?.data.length ? <Vacio /> : (
            <table className="table table-sm table-hover align-middle mb-0">
              <thead className="table-light">
                <tr><th>Fecha y hora</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>Descripción</th><th>IP</th><th /></tr>
              </thead>
              <tbody>
                {data.data.map((a) => (
                  <tr key={a.id}>
                    <td className="text-nowrap small">{fmtFechaHora(a.createdAt)}</td>
                    <td className="small">{a.usuario?.nombre ?? <span className="text-secondary">—</span>}</td>
                    <td><span className={`badge text-bg-${COLOR_ACCION[a.accion] ?? 'light'}`}>{a.accion}</span></td>
                    <td className="small">{a.entidad}{a.entidadId ? ` #${a.entidadId}` : ''}</td>
                    <td className="small">{a.descripcion}</td>
                    <td className="small text-secondary">{a.ip}</td>
                    <td><button className="btn btn-sm btn-link" onClick={() => setVerId(a.id)} title="Ver detalle"><i className="fa-solid fa-magnifying-glass-plus" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {data && <div className="card-footer bg-body"><Paginacion pagina={data.page} totalPaginas={data.totalPages} total={data.total} onCambiar={(page) => setF((s) => ({ ...s, page }))} /></div>}
      </div>

      <Modal titulo={`Registro de auditoría #${verId ?? ''}`} abierto={!!verId} onCerrar={() => setVerId(null)} tamano="xl">
        {!detalle.data ? <Cargando /> : (
          <>
            <p className="small mb-2">
              <strong>{detalle.data.accion}</strong> sobre <strong>{detalle.data.entidad}</strong> por {detalle.data.usuario?.nombre ?? '—'} el {fmtFechaHora(detalle.data.createdAt)}
              <br /><span className="text-secondary">{detalle.data.userAgent}</span>
            </p>
            <div className="row g-2">
              {(['datosAntes', 'datosDespues'] as const).map((k) => (
                <div className="col-md-6" key={k}>
                  <div className="small fw-semibold mb-1">{k === 'datosAntes' ? 'Antes' : 'Después'}</div>
                  <pre className="bg-light p-2 rounded small" style={{ maxHeight: 400 }}>{detalle.data[k] ? JSON.stringify(detalle.data[k], null, 2) : '—'}</pre>
                </div>
              ))}
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
