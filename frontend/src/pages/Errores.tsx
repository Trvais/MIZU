import { Link } from 'react-router-dom';

export function NoAutorizado() {
  return (
    <div className="text-center py-5">
      <i className="fa-solid fa-lock fa-3x text-secondary mb-3" />
      <h2 className="h4">Acceso restringido</h2>
      <p className="text-secondary">Su rol no tiene permiso para ver esta sección. Solicite acceso al administrador.</p>
      <Link to="/" className="btn btn-primary">Ir al inicio</Link>
    </div>
  );
}

export function NoEncontrado() {
  return (
    <div className="text-center py-5">
      <i className="fa-solid fa-compass fa-3x text-secondary mb-3" />
      <h2 className="h4">Página no encontrada</h2>
      <Link to="/" className="btn btn-primary">Ir al inicio</Link>
    </div>
  );
}

export function SinAcceso() {
  return (
    <div className="text-center py-5">
      <i className="fa-solid fa-user-lock fa-3x text-secondary mb-3" />
      <h2 className="h4">Su usuario no tiene módulos asignados</h2>
      <p className="text-secondary">Pida al administrador que asigne permisos a su rol.</p>
    </div>
  );
}
