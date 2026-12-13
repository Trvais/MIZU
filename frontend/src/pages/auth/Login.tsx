import { FormEvent, ReactNode, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { mensajeError } from '../../api/cliente';
import { rutaInicial } from '../../layouts/menu';

export function TarjetaAuth({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="login-fondo d-flex align-items-center justify-content-center p-3">
      <div className="card login-tarjeta shadow-lg">
        <div className="card-body p-4 p-sm-5">
          <div className="text-center mb-4">
            <img src="/mizu.svg" alt="MIZU" width={56} height={56} className="mb-2" />
            <h1 className="h4 fw-bold mb-0">MIZU</h1>
            <div className="text-secondary small">Inventario y producción de agua embotellada</div>
          </div>
          <h2 className="h6 text-center mb-3">{titulo}</h2>
          {children}
        </div>
      </div>
    </div>
  );
}

export function Login() {
  const { iniciarSesion, usuario, puedeAlguno } = useAuth();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ver, setVer] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (usuario) return <Navigate to={usuario.debeCambiarPassword ? '/cambiar-password' : rutaInicial(puedeAlguno)} replace />;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setEnviando(true);
    try {
      const u = await iniciarSesion(email, password);
      const permisos = new Set(u.permisos);
      const desde = (ubicacion.state as { desde?: string } | null)?.desde;
      if (u.debeCambiarPassword) navegar('/cambiar-password', { replace: true });
      else navegar(desde && desde !== '/' ? desde : rutaInicial((...c) => c.some((x) => permisos.has(x))), { replace: true });
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <TarjetaAuth titulo="Iniciar sesión">
      {error && (
        <div className="alert alert-danger py-2 small">
          <i className="fa-solid fa-circle-exclamation me-1" />
          {error}
        </div>
      )}
      <form onSubmit={enviar}>
        <div className="mb-3">
          <label className="form-label small" htmlFor="email">Correo electrónico</label>
          <div className="input-group">
            <span className="input-group-text"><i className="fa-solid fa-envelope" /></span>
            <input id="email" type="email" className="form-control" autoComplete="username" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>
        <div className="mb-3">
          <label className="form-label small" htmlFor="password">Contraseña</label>
          <div className="input-group">
            <span className="input-group-text"><i className="fa-solid fa-lock" /></span>
            <input id="password" type={ver ? 'text' : 'password'} className="form-control" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" className="btn btn-outline-secondary" onClick={() => setVer(!ver)} title={ver ? 'Ocultar' : 'Mostrar'}>
              <i className={`fa-solid ${ver ? 'fa-eye-slash' : 'fa-eye'}`} />
            </button>
          </div>
        </div>
        <button className="btn btn-primary w-100" disabled={enviando}>
          {enviando ? <span className="spinner-border spinner-border-sm me-2" /> : <i className="fa-solid fa-right-to-bracket me-2" />}
          Ingresar
        </button>
      </form>
      <div className="text-center mt-3">
        <Link to="/olvide-password" className="small">¿Olvidó su contraseña?</Link>
      </div>
    </TarjetaAuth>
  );
}
