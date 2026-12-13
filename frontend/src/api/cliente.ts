import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import type { SesionRespuesta } from './tipos';

/**
 * Cliente HTTP de la API.
 * - El access token vive solo en memoria (no en localStorage).
 * - El refresh token viaja en una cookie httpOnly; ante un 401 se renueva una sola vez
 *   y se reintenta la petición original.
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
});

let accessToken: string | null = null;
let renovando: Promise<SesionRespuesta | null> | null = null;
let alExpirar: (() => void) | null = null;
let alRenovar: ((s: SesionRespuesta) => void) | null = null;

export function configurarSesion(opts: { alExpirar: () => void; alRenovar: (s: SesionRespuesta) => void }) {
  alExpirar = opts.alExpirar;
  alRenovar = opts.alRenovar;
}

export function establecerToken(token: string | null) {
  accessToken = token;
}

/** Renueva el access token con la cookie de refresco (una sola petición simultánea) */
export function renovarSesion(): Promise<SesionRespuesta | null> {
  if (!renovando) {
    renovando = axios
      .post<SesionRespuesta>(`${api.defaults.baseURL}/auth/refresh`, null, { withCredentials: true })
      .then((r) => {
        establecerToken(r.data.accessToken);
        alRenovar?.(r.data);
        return r.data;
      })
      .catch(() => null)
      .finally(() => {
        renovando = null;
      });
  }
  return renovando;
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _reintento?: boolean }) | undefined;
    const esAuth = original?.url?.startsWith('/auth/');
    if (error.response?.status === 401 && original && !original._reintento && !esAuth) {
      original._reintento = true;
      const sesion = await renovarSesion();
      if (sesion) {
        original.headers.Authorization = `Bearer ${sesion.accessToken}`;
        return api(original);
      }
      alExpirar?.();
    }
    return Promise.reject(error);
  },
);

/** Mensaje legible de un error de la API */
export function mensajeError(e: unknown): string {
  if (axios.isAxiosError(e)) {
    const data = e.response?.data as { mensaje?: string } | Blob | undefined;
    if (data && !(data instanceof Blob) && data.mensaje) return data.mensaje;
    if (!e.response) return 'No se pudo conectar con el servidor. Verifique que el backend esté en ejecución.';
    return `Error ${e.response.status}`;
  }
  return e instanceof Error ? e.message : 'Error inesperado';
}

/** Descarga un archivo (Excel/PDF) de la API respetando la autenticación */
export async function descargar(url: string, params: Record<string, unknown> = {}) {
  try {
    const r = await api.get(url, { params, responseType: 'blob' });
    const disp = String(r.headers['content-disposition'] ?? '');
    const nombre = /filename="?([^"]+)"?/.exec(disp)?.[1] ?? 'reporte';
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(r.data as Blob);
    enlace.download = nombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 2000);
  } catch (e) {
    if (axios.isAxiosError(e) && e.response?.data instanceof Blob) {
      const texto = await e.response.data.text();
      let mensaje = texto;
      try {
        mensaje = JSON.parse(texto).mensaje ?? texto;
      } catch {
        /* respuesta en texto plano */
      }
      throw new Error(mensaje);
    }
    throw e;
  }
}
