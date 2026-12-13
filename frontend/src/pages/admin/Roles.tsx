import { FormEvent, useState } from 'react';
import { http, useConsulta, useMutacion } from '../../api/hooks';
import type { Rol } from '../../api/tipos';
import { useAuth } from '../../auth/AuthContext';
import { Cargando, Confirmar, Encabezado, Modal } from '../../components/Comunes';

interface Catalogo {
  modulos: { clave: string; nombre: string; acciones: string[] }[];
  acciones: Record<string, string>;
}
const ACCIONES = ['ver', 'crear', 'editar', 'eliminar'];

export function Roles() {
  const { puede } = useAuth();
  const roles = useConsulta<Rol[]>('/roles');
  const catalogo = useConsulta<Catalogo>('/roles/catalogo-permisos');
  const [editando, setEditando] = useState<Rol | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [permisos, setPermisos] = useState<Set<string>>(new Set());
  const [aEliminar, setAEliminar] = useState<Rol | null>(null);

  const cerrar = () => setAbierto(false);
  const guardar = useMutacion(
    () => {
      const datos = { nombre, descripcion, permisos: [...permisos] };
      return editando ? http.put(`/roles/${editando.id}`, datos) : http.post('/roles', datos);
    },
    { exito: 'Rol guardado. Los cambios aplican de inmediato.', alExito: cerrar },
  );
  const eliminar = useMutacion((r: Rol) => http.delete(`/roles/${r.id}`), { exito: 'Rol eliminado', alExito: () => setAEliminar(null) });

  if (roles.isLoading || catalogo.isLoading) return <Cargando />;

  const abrir = (r: Rol | null) => {
    setEditando(r);
    setNombre(r?.nombre ?? '');
    setDescripcion(r?.descripcion ?? '');
    setPermisos(new Set(r?.permisos ?? []));
    setAbierto(true);
  };
  const alternar = (clave: string) =>
    setPermisos((s) => {
      const n = new Set(s);
      if (n.has(clave)) n.delete(clave);
      else n.add(clave);
      // "ver" es requisito de las demás acciones del módulo
      const [modulo, accion] = clave.split(':');
      if (accion !== 'ver' && n.has(clave)) n.add(`${modulo}:ver`);
      if (accion === 'ver' && !n.has(clave)) ACCIONES.forEach((a) => n.delete(`${modulo}:${a}`));
      return n;
    });
  const alternarModulo = (m: Catalogo['modulos'][number]) => {
    const todos = m.acciones.every((a) => permisos.has(`${m.clave}:${a}`));
    setPermisos((s) => {
      const n = new Set(s);
      m.acciones.forEach((a) => (todos ? n.delete(`${m.clave}:${a}`) : n.add(`${m.clave}:${a}`)));
      return n;
    });
  };
  const soloLectura = !!editando?.esSistema || !puede(editando ? 'roles:editar' : 'roles:crear');
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    guardar.mutate(undefined);
  };

  return (
    <>
      <Encabezado titulo="Roles y permisos" icono="fa-user-shield" subtitulo="Permisos granulares por módulo y acción. El menú y los botones se muestran según estos permisos.">
        {puede('roles:crear') && (
          <button className="btn btn-sm btn-primary" onClick={() => abrir(null)}>
            <i className="fa-solid fa-plus me-1" />
            Nuevo rol
          </button>
        )}
      </Encabezado>
      <div className="row g-3">
        {roles.data?.map((r) => (
          <div className="col-md-6 col-xl-3" key={r.id}>
            <div className="card shadow-sm h-100">
              <div className="card-body">
                <div className="d-flex justify-content-between align-items-start">
                  <h5 className="h6 mb-1">
                    <i className={`fa-solid ${r.esSistema ? 'fa-crown text-warning' : 'fa-user-tag text-primary'} me-2`} />
                    {r.nombre}
                  </h5>
                  <span className="badge text-bg-light border">{r.usuarios} usuario(s)</span>
                </div>
                <p className="small text-secondary mb-2">{r.descripcion}</p>
                <div className="small">{r.permisos.length} permisos</div>
              </div>
              <div className="card-footer bg-body d-flex gap-2">
                <button className="btn btn-sm btn-outline-primary" onClick={() => abrir(r)}>
                  <i className={`fa-solid ${puede('roles:editar') && !r.esSistema ? 'fa-pen-to-square' : 'fa-eye'} me-1`} />
                  {puede('roles:editar') && !r.esSistema ? 'Editar permisos' : 'Ver permisos'}
                </button>
                {puede('roles:eliminar') && !r.esSistema && (
                  <button className="btn btn-sm btn-outline-danger ms-auto" onClick={() => setAEliminar(r)} title="Eliminar">
                    <i className="fa-solid fa-trash" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal titulo={editando ? `Rol: ${editando.nombre}` : 'Nuevo rol'} abierto={abierto} onCerrar={cerrar} tamano="xl">
        <form onSubmit={enviar}>
          {editando?.esSistema && (
            <div className="alert alert-info small py-2">
              <i className="fa-solid fa-circle-info me-1" />
              El rol Administrador es del sistema y siempre conserva todos los permisos.
            </div>
          )}
          <div className="row g-3 mb-3">
            <div className="col-md-4">
              <label className="form-label small">Nombre *</label>
              <input className="form-control form-control-sm" required value={nombre} disabled={soloLectura} onChange={(e) => setNombre(e.target.value)} />
            </div>
            <div className="col-md-8">
              <label className="form-label small">Descripción</label>
              <input className="form-control form-control-sm" value={descripcion} disabled={soloLectura} onChange={(e) => setDescripcion(e.target.value)} />
            </div>
          </div>
          <div className="table-responsive">
            <table className="table table-sm table-bordered matriz-permisos">
              <thead className="table-light">
                <tr>
                  <th>Módulo</th>
                  {ACCIONES.map((a) => (
                    <th key={a}>{catalogo.data?.acciones[a]}</th>
                  ))}
                  <th>Todos</th>
                </tr>
              </thead>
              <tbody>
                {catalogo.data?.modulos.map((m) => (
                  <tr key={m.clave}>
                    <td>{m.nombre}</td>
                    {ACCIONES.map((a) => (
                      <td key={a}>
                        {m.acciones.includes(a) ? (
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={permisos.has(`${m.clave}:${a}`)}
                            disabled={soloLectura}
                            onChange={() => alternar(`${m.clave}:${a}`)}
                            aria-label={`${m.nombre} ${a}`}
                          />
                        ) : (
                          <span className="text-secondary">—</span>
                        )}
                      </td>
                    ))}
                    <td>
                      <button type="button" className="btn btn-sm btn-link py-0" disabled={soloLectura} onClick={() => alternarModulo(m)}>
                        <i className="fa-solid fa-check-double" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-light" onClick={cerrar}>Cerrar</button>
            {!soloLectura && (
              <button className="btn btn-primary" disabled={guardar.isPending}>
                <i className="fa-solid fa-floppy-disk me-1" />
                Guardar
              </button>
            )}
          </div>
        </form>
      </Modal>

      <Confirmar
        abierto={!!aEliminar}
        titulo="Eliminar rol"
        mensaje={<>¿Eliminar el rol <strong>{aEliminar?.nombre}</strong>? Solo es posible si no tiene usuarios asignados.</>}
        textoBoton="Eliminar"
        procesando={eliminar.isPending}
        onConfirmar={() => aEliminar && eliminar.mutate(aEliminar)}
        onCerrar={() => setAEliminar(null)}
      />
    </>
  );
}
