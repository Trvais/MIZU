import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, configurarSesion, establecerToken, renovarSesion } from '../api/cliente';
import type { SesionRespuesta, Usuario } from '../api/tipos';

interface AuthValor {
  usuario: Usuario | null;
  cargando: boolean;
  iniciarSesion: (email: string, password: string) => Promise<Usuario>;
  cerrarSesion: () => Promise<void>;
  cambiarPassword: (passwordActual: string, passwordNueva: string) => Promise<void>;
  /** ¿El usuario tiene el permiso 'modulo:accion'? */
  puede: (clave: string) => boolean;
  puedeAlguno: (...claves: string[]) => boolean;
}

const AuthContext = createContext<AuthValor | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);
  const qc = useQueryClient();

  const aplicarSesion = useCallback((s: SesionRespuesta) => {
    establecerToken(s.accessToken);
    setUsuario(s.usuario);
  }, []);

  const limpiarSesion = useCallback(() => {
    establecerToken(null);
    setUsuario(null);
    qc.clear();
  }, [qc]);

  // Al cargar la app se intenta restaurar la sesión con la cookie de refresco
  useEffect(() => {
    configurarSesion({ alExpirar: limpiarSesion, alRenovar: (s) => setUsuario(s.usuario) });
    renovarSesion()
      .then((s) => s && aplicarSesion(s))
      .finally(() => setCargando(false));
  }, [aplicarSesion, limpiarSesion]);

  const valor = useMemo<AuthValor>(() => {
    const permisos = new Set(usuario?.permisos ?? []);
    return {
      usuario,
      cargando,
      async iniciarSesion(email, password) {
        const r = await api.post<SesionRespuesta>('/auth/login', { email, password });
        aplicarSesion(r.data);
        return r.data.usuario;
      },
      async cerrarSesion() {
        try {
          await api.post('/auth/logout');
        } finally {
          limpiarSesion();
        }
      },
      async cambiarPassword(passwordActual, passwordNueva) {
        const r = await api.post<SesionRespuesta>('/auth/cambiar-password', { passwordActual, passwordNueva });
        aplicarSesion(r.data);
      },
      puede: (clave) => permisos.has(clave),
      puedeAlguno: (...claves) => claves.some((c) => permisos.has(c)),
    };
  }, [usuario, cargando, aplicarSesion, limpiarSesion]);

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}

/** Muestra el contenido solo si el usuario tiene alguno de los permisos */
export function Can({ permiso, children }: { permiso: string | string[]; children: ReactNode }) {
  const { puedeAlguno } = useAuth();
  const lista = Array.isArray(permiso) ? permiso : [permiso];
  return puedeAlguno(...lista) ? <>{children}</> : null;
}
