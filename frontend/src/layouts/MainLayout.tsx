import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useConsulta } from '../api/hooks';
import { MENU } from './menu';

export function MainLayout() {
  const { usuario, cerrarSesion, puedeAlguno, puede } = useAuth();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const alertas = useConsulta<unknown[]>(puede('stock:ver') ? '/stock/alertas' : null);

  // En móviles el menú se cierra al navegar
  useEffect(() => setMenuAbierto(false), [ubicacion.pathname]);

  const grupos = MENU.map((g) => ({
    ...g,
    items: g.items.filter((i) => puedeAlguno(...(Array.isArray(i.permiso) ? i.permiso : [i.permiso]))),
  })).filter((g) => g.items.length);

  const salir = async () => {
    await cerrarSesion();
    navegar('/login', { replace: true });
  };

  const iniciales = usuario?.nombre
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  return (
    <div className="mizu-app">
      <aside className={`mizu-sidebar ${menuAbierto ? 'abierto' : ''}`}>
        <Link to="/" className="mizu-marca">
          <img src="/mizu.svg" alt="" width={32} height={32} />
          <div>
            <div className="fw-bold fs-5 lh-1">MIZU</div>
            <small className="opacity-75">Inventario y producción</small>
          </div>
        </Link>
        <nav className="mizu-nav">
          {grupos.map((g) => (
            <div key={g.titulo} className="mb-2">
              <div className="mizu-grupo">{g.titulo}</div>
              {g.items.map((i) => (
                <NavLink key={i.ruta} to={i.ruta} end={i.ruta === '/'} className="mizu-link">
                  <i className={`fa-solid ${i.icono} fa-fw me-2`} />
                  {i.texto}
                  {i.ruta === '/stock' && !!alertas.data?.length && (
                    <span className="badge rounded-pill text-bg-warning ms-auto">{alertas.data.length}</span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      {menuAbierto && <div className="mizu-velo" onClick={() => setMenuAbierto(false)} />}

      <div className="mizu-principal">
        <header className="navbar navbar-expand bg-body border-bottom px-3 sticky-top mizu-navbar">
          <button className="btn btn-link text-body d-lg-none me-2 px-1" onClick={() => setMenuAbierto(!menuAbierto)} aria-label="Menú">
            <i className="fa-solid fa-bars fa-lg" />
          </button>
          <span className="navbar-text d-none d-md-inline text-secondary small">
            <i className="fa-solid fa-droplet text-primary me-1" />
            Agua embotellada · Bodega principal
          </span>
          <ul className="navbar-nav ms-auto align-items-center gap-2">
            {!!alertas.data?.length && (
              <li className="nav-item">
                <Link to="/stock?estado=bajo" className="nav-link position-relative" title="Productos con stock bajo">
                  <i className="fa-solid fa-bell" />
                  <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger" style={{ fontSize: '.6rem' }}>
                    {alertas.data.length}
                  </span>
                </Link>
              </li>
            )}
            <li className="nav-item dropdown">
              <button className="nav-link dropdown-toggle d-flex align-items-center gap-2" data-bs-toggle="dropdown" aria-expanded="false" type="button">
                <span className="mizu-avatar">{iniciales}</span>
                <span className="d-none d-sm-inline text-start lh-sm">
                  <span className="d-block small fw-semibold">{usuario?.nombre}</span>
                  <span className="d-block text-secondary" style={{ fontSize: '.75rem' }}>{usuario?.rol}</span>
                </span>
              </button>
              <ul className="dropdown-menu dropdown-menu-end shadow">
                <li><h6 className="dropdown-header">{usuario?.email}</h6></li>
                <li>
                  <Link className="dropdown-item" to="/cambiar-password">
                    <i className="fa-solid fa-key fa-fw me-2" />
                    Cambiar contraseña
                  </Link>
                </li>
                {puede('configuracion:ver') && (
                  <li>
                    <Link className="dropdown-item" to="/configuracion">
                      <i className="fa-solid fa-sliders fa-fw me-2" />
                      Configuración
                    </Link>
                  </li>
                )}
                <li><hr className="dropdown-divider" /></li>
                <li>
                  <button className="dropdown-item text-danger" onClick={salir}>
                    <i className="fa-solid fa-right-from-bracket fa-fw me-2" />
                    Cerrar sesión
                  </button>
                </li>
              </ul>
            </li>
          </ul>
        </header>
        <main className="mizu-contenido">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
