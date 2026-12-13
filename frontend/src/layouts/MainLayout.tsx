import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useConsulta } from '../api/hooks';
import { ListaMenu, MenuDesplegable, navegarConTeclado, OpcionMenu } from '../components/MenuDesplegable';
import { MENU } from './menu';

/** ¿La ruta del menú corresponde a la página actual? ('/stock' también cubre '/stock/kardex/5') */
const esActiva = (ruta: string, actual: string) => (ruta === '/' ? actual === '/' : actual === ruta || actual.startsWith(`${ruta}/`));

export function MainLayout() {
  const { usuario, cerrarSesion, puedeAlguno, puede } = useAuth();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const alertas = useConsulta<unknown[]>(puede('stock:ver') ? '/stock/alertas' : null);

  const grupos = MENU.map((g) => ({
    ...g,
    items: g.items.filter((i) => puedeAlguno(...(Array.isArray(i.permiso) ? i.permiso : [i.permiso]))),
  })).filter((g) => g.items.length);

  // Grupos desplegados: siempre incluye el de la página actual
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
  useEffect(() => {
    setMenuAbierto(false);
    const actual = MENU.find((g) => g.items.some((i) => esActiva(i.ruta, ubicacion.pathname)));
    if (actual) setAbiertos((s) => (s.has(actual.titulo) ? s : new Set(s).add(actual.titulo)));
  }, [ubicacion.pathname]);

  const alternarGrupo = (titulo: string) =>
    setAbiertos((s) => {
      const n = new Set(s);
      if (n.has(titulo)) n.delete(titulo);
      else n.add(titulo);
      return n;
    });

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

  const opcionesUsuario: OpcionMenu[] = [
    { texto: 'Cambiar contraseña', icono: 'fa-key', onClick: () => navegar('/cambiar-password') },
    ...(puede('configuracion:ver') ? [{ texto: 'Configuración', icono: 'fa-sliders', onClick: () => navegar('/configuracion') }] : []),
    { texto: 'Cerrar sesión', icono: 'fa-right-from-bracket', onClick: salir, peligro: true, separadorAntes: true },
  ];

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
        <nav className="mizu-nav" aria-label="Menú principal">
          {grupos.map((g) => {
            const abierto = abiertos.has(g.titulo);
            const id = `grupo-${g.titulo.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}`;
            return (
              <div key={g.titulo} className="dropdown mizu-grupo-menu">
                <button
                  type="button"
                  className={`mizu-grupo ${abierto ? 'show' : ''}`}
                  aria-haspopup="menu"
                  aria-expanded={abierto}
                  aria-controls={id}
                  onClick={() => alternarGrupo(g.titulo)}
                >
                  <i className={`fas ${g.icono} fa-fw me-2`} aria-hidden="true" />
                  <span className="flex-grow-1 text-start">{g.titulo}</span>
                  <i className={`fas fa-chevron-down mizu-flecha ${abierto ? 'girada' : ''}`} aria-hidden="true" />
                </button>
                <ListaMenu
                  id={id}
                  abierto={abierto}
                  etiqueta={g.titulo}
                  onKeyDown={(e) => navegarConTeclado(e, e.currentTarget)}
                  opciones={g.items.map((i) => ({
                    texto: i.texto,
                    icono: i.icono,
                    activo: esActiva(i.ruta, ubicacion.pathname),
                    onClick: () => navegar(i.ruta),
                    extra:
                      i.ruta === '/stock' && !!alertas.data?.length ? (
                        <span className="badge rounded-pill text-bg-warning ms-2" title="Productos con stock bajo">{alertas.data.length}</span>
                      ) : undefined,
                  }))}
                />
              </div>
            );
          })}
        </nav>
      </aside>
      {menuAbierto && <div className="mizu-velo" onClick={() => setMenuAbierto(false)} />}

      <div className="mizu-principal">
        <header className="navbar navbar-expand bg-body border-bottom px-3 sticky-top mizu-navbar">
          <button className="btn btn-link text-body d-lg-none me-2 px-1" onClick={() => setMenuAbierto(!menuAbierto)} aria-label="Menú">
            <i className="fas fa-bars fa-lg" />
          </button>
          <span className="navbar-text d-none d-md-inline text-secondary small">
            <i className="fas fa-droplet text-primary me-1" />
            Agua embotellada · Bodega principal
          </span>
          <ul className="navbar-nav ms-auto align-items-center gap-2">
            {!!alertas.data?.length && (
              <li className="nav-item">
                <Link to="/stock?estado=bajo" className="nav-link position-relative" title="Productos con stock bajo">
                  <i className="fas fa-bell" />
                  <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger" style={{ fontSize: '.6rem' }}>
                    {alertas.data.length}
                  </span>
                </Link>
              </li>
            )}
            <MenuDesplegable
              contenedor="li"
              claseBoton="nav-link dropdown-toggle d-flex align-items-center gap-2 border-0 bg-transparent"
              etiqueta="Menú de usuario"
              alinearFin
              encabezado={usuario?.email}
              opciones={opcionesUsuario}
              boton={
                <>
                  <span className="mizu-avatar">{iniciales}</span>
                  <span className="d-none d-sm-inline text-start lh-sm">
                    <span className="d-block small fw-semibold">{usuario?.nombre}</span>
                    <span className="d-block text-secondary" style={{ fontSize: '.75rem' }}>{usuario?.rol}</span>
                  </span>
                </>
              }
            />
          </ul>
        </header>
        <main className="mizu-contenido">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
