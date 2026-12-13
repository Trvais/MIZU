import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, mensajeError } from '../../api/cliente';
import { useAuth } from '../../auth/AuthContext';
import { useToast } from '../../components/Toasts';
import { TarjetaAuth } from './Login';
import { rutaInicial } from '../../layouts/menu';

const REGLAS = 'Mínimo 8 caracteres, con mayúscula, minúscula y número.';

function validar(nueva: string, confirmacion: string) {
  if (nueva !== confirmacion) return 'Las contraseñas no coinciden';
  if (nueva.length < 8 || !/[A-Z]/.test(nueva) || !/[a-z]/.test(nueva) || !/\d/.test(nueva)) return `Contraseña insegura. ${REGLAS}`;
  return '';
}

export function OlvidePassword() {
  const [email, setEmail] = useState('');
  const [resultado, setResultado] = useState<{ mensaje: string; enlaceDesarrollo?: string } | null>(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError('');
    try {
      setResultado((await api.post('/auth/olvide-password', { email })).data);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <TarjetaAuth titulo="Recuperar contraseña">
      {resultado ? (
        <>
          <div className="alert alert-success small">{resultado.mensaje}</div>
          {resultado.enlaceDesarrollo && (
            <div className="alert alert-info small">
              <strong>Modo desarrollo (sin SMTP):</strong>{' '}
              <a href={resultado.enlaceDesarrollo}>abrir enlace de restablecimiento</a>
            </div>
          )}
        </>
      ) : (
        <form onSubmit={enviar}>
          {error && <div className="alert alert-danger py-2 small">{error}</div>}
          <p className="small text-secondary">Ingrese su correo y le enviaremos un enlace para restablecer la contraseña.</p>
          <input type="email" className="form-control mb-3" placeholder="correo@empresa.com" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          <button className="btn btn-primary w-100" disabled={enviando}>
            {enviando && <span className="spinner-border spinner-border-sm me-2" />}
            Enviar enlace
          </button>
        </form>
      )}
      <div className="text-center mt-3">
        <Link to="/login" className="small"><i className="fa-solid fa-arrow-left me-1" />Volver al inicio de sesión</Link>
      </div>
    </TarjetaAuth>
  );
}

export function RestablecerPassword() {
  const [params] = useSearchParams();
  const navegar = useNavigate();
  const toast = useToast();
  const [nueva, setNueva] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const v = validar(nueva, confirmacion);
    if (v) return setError(v);
    setEnviando(true);
    try {
      await api.post('/auth/restablecer-password', { token: params.get('token'), passwordNueva: nueva });
      toast.exito('Contraseña actualizada. Inicie sesión.');
      navegar('/login', { replace: true });
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <TarjetaAuth titulo="Restablecer contraseña">
      <form onSubmit={enviar}>
        {error && <div className="alert alert-danger py-2 small">{error}</div>}
        <label className="form-label small">Nueva contraseña</label>
        <input type="password" className="form-control mb-2" required value={nueva} onChange={(e) => setNueva(e.target.value)} autoComplete="new-password" />
        <label className="form-label small">Confirmar contraseña</label>
        <input type="password" className="form-control mb-1" required value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} autoComplete="new-password" />
        <div className="form-text mb-3">{REGLAS}</div>
        <button className="btn btn-primary w-100" disabled={enviando || !params.get('token')}>Guardar contraseña</button>
      </form>
    </TarjetaAuth>
  );
}

export function CambiarPassword() {
  const { usuario, cambiarPassword, cerrarSesion, puedeAlguno } = useAuth();
  const navegar = useNavigate();
  const toast = useToast();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const obligatorio = !!usuario?.debeCambiarPassword;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const v = validar(nueva, confirmacion);
    if (v) return setError(v);
    setEnviando(true);
    setError('');
    try {
      await cambiarPassword(actual, nueva);
      toast.exito('Contraseña actualizada correctamente');
      navegar(rutaInicial(puedeAlguno), { replace: true });
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <TarjetaAuth titulo="Cambiar contraseña">
      {obligatorio && (
        <div className="alert alert-warning small">
          <i className="fa-solid fa-shield-halved me-1" />
          Por seguridad debe cambiar la contraseña asignada antes de continuar.
        </div>
      )}
      <form onSubmit={enviar}>
        {error && <div className="alert alert-danger py-2 small">{error}</div>}
        <label className="form-label small">Contraseña actual</label>
        <input type="password" className="form-control mb-2" required value={actual} onChange={(e) => setActual(e.target.value)} autoComplete="current-password" autoFocus />
        <label className="form-label small">Nueva contraseña</label>
        <input type="password" className="form-control mb-2" required value={nueva} onChange={(e) => setNueva(e.target.value)} autoComplete="new-password" />
        <label className="form-label small">Confirmar nueva contraseña</label>
        <input type="password" className="form-control mb-1" required value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} autoComplete="new-password" />
        <div className="form-text mb-3">{REGLAS}</div>
        <button className="btn btn-primary w-100" disabled={enviando}>
          {enviando && <span className="spinner-border spinner-border-sm me-2" />}
          Guardar
        </button>
      </form>
      <div className="text-center mt-3">
        {obligatorio ? (
          <button className="btn btn-link btn-sm" onClick={() => cerrarSesion().then(() => navegar('/login'))}>Cerrar sesión</button>
        ) : (
          <Link to="/" className="small"><i className="fa-solid fa-arrow-left me-1" />Volver</Link>
        )}
      </div>
    </TarjetaAuth>
  );
}
