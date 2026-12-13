import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { Cargando } from '../components/Comunes';
import { NoAutorizado } from '../pages/Errores';

/** Exige sesión iniciada y, opcionalmente, alguno de los permisos indicados */
export function RutaProtegida({ children, permiso }: { children: ReactNode; permiso?: string | string[] }) {
  const { usuario, cargando, puedeAlguno } = useAuth();
  const ubicacion = useLocation();

  if (cargando) return <Cargando pantallaCompleta />;
  if (!usuario) return <Navigate to="/login" replace state={{ desde: ubicacion.pathname + ubicacion.search }} />;
  if (usuario.debeCambiarPassword && ubicacion.pathname !== '/cambiar-password') {
    return <Navigate to="/cambiar-password" replace />;
  }
  if (permiso && !puedeAlguno(...(Array.isArray(permiso) ? permiso : [permiso]))) return <NoAutorizado />;
  return <>{children}</>;
}
