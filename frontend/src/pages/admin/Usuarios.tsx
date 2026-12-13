import { useConsulta } from '../../api/hooks';
import type { Rol } from '../../api/tipos';
import { CrudPage } from '../../components/CrudPage';
import { fmtFechaHora } from '../../utils/formato';
import { useAuth } from '../../auth/AuthContext';

interface UsuarioFila {
  id: number;
  nombre: string;
  email: string;
  activo: boolean;
  debeCambiarPassword: boolean;
  rolId: number;
  ultimoAcceso: string | null;
  rol: { id: number; nombre: string };
}

export function Usuarios() {
  const { usuario } = useAuth();
  const roles = useConsulta<Rol[]>('/roles');
  return (
    <CrudPage<UsuarioFila>
      titulo="Usuarios"
      icono="fa-user-gear"
      subtitulo="Cree usuarios, asigne su rol y active o desactive el acceso"
      endpoint="/usuarios"
      modulo="usuarios"
      nombreEntidad="Usuario"
      campos={[
        { nombre: 'nombre', etiqueta: 'Nombre completo', requerido: true, col: 6 },
        { nombre: 'email', etiqueta: 'Correo electrónico', tipo: 'email', requerido: true, col: 6 },
        { nombre: 'rolId', etiqueta: 'Rol', tipo: 'select', numerico: true, requerido: true, col: 6, opciones: roles.data?.map((r) => ({ valor: r.id, texto: r.nombre })) },
        { nombre: 'password', etiqueta: 'Contraseña', tipo: 'password', col: 6, ayuda: 'Mín. 8 caracteres con mayúscula, minúscula y número. Al editar, déjela vacía para conservarla.' },
        { nombre: 'debeCambiarPassword', etiqueta: 'Pedir cambio de contraseña al ingresar', tipo: 'checkbox', col: 6 },
        { nombre: 'activo', etiqueta: 'Activo', tipo: 'checkbox', col: 6 },
      ]}
      valoresIniciales={{ nombre: '', email: '', rolId: '', password: '', debeCambiarPassword: true, activo: true }}
      aFormulario={(u) => ({ nombre: u.nombre, email: u.email, rolId: String(u.rolId), password: '', debeCambiarPassword: u.debeCambiarPassword, activo: u.activo })}
      etiquetaRegistro={(u) => u.email}
      columnas={[
        { titulo: 'Nombre', render: (u) => <>{u.nombre}{u.id === usuario?.id && <span className="badge text-bg-info ms-2">Usted</span>}</> },
        { titulo: 'Correo', render: (u) => u.email },
        { titulo: 'Rol', render: (u) => <span className="badge text-bg-light border">{u.rol.nombre}</span> },
        { titulo: 'Último acceso', render: (u) => <span className="small">{fmtFechaHora(u.ultimoAcceso) || 'Nunca'}</span> },
        {
          titulo: 'Estado',
          render: (u) => (
            <>
              {u.activo ? <span className="badge text-bg-success">Activo</span> : <span className="badge text-bg-secondary">Inactivo</span>}
              {u.debeCambiarPassword && <span className="badge text-bg-warning ms-1" title="Debe cambiar la contraseña">Clave temporal</span>}
            </>
          ),
        },
      ]}
    />
  );
}
