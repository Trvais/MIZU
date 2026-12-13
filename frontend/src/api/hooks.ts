import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from './cliente';
import { useToast } from '../components/Toasts';
import type { Configuracion, Paginado } from './tipos';

type Params = Record<string, unknown>;

/** Limpia parámetros vacíos para no enviarlos en la URL */
export function limpiar(params: Params): Params {
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null));
}

export function useConsulta<T>(url: string | null, params: Params = {}, opciones: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [url, limpiar(params)],
    queryFn: async () => (await api.get<T>(url!, { params: limpiar(params) })).data,
    enabled: !!url && opciones.enabled !== false,
    placeholderData: keepPreviousData,
  });
}

export function useLista<T>(url: string, params: Params = {}) {
  return useConsulta<Paginado<T>>(url, params);
}

/** Opciones para listas desplegables (hasta 500 registros activos) */
export function useOpciones<T>(url: string | null, params: Params = {}) {
  return useConsulta<Paginado<T>>(url, { pageSize: 500, ...params });
}

export function useConfiguracion() {
  return useConsulta<Configuracion>('/configuracion');
}

/**
 * Mutación genérica: muestra un aviso de éxito o error e invalida las consultas en caché
 * para que todas las pantallas reflejen el cambio (stock, kardex, dashboard...).
 */
export function useMutacion<TDatos, TRes = unknown>(
  fn: (datos: TDatos) => Promise<TRes>,
  opts: { exito?: string | ((r: TRes) => string); alExito?: (r: TRes) => void } = {},
) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      qc.invalidateQueries();
      if (opts.exito) toast.exito(typeof opts.exito === 'function' ? opts.exito(r) : opts.exito);
      opts.alExito?.(r);
    },
    onError: (e) => toast.error(mensajeError(e)),
  });
}

export const http = {
  post: <T = unknown>(url: string, datos?: unknown) => api.post<T>(url, datos).then((r) => r.data),
  put: <T = unknown>(url: string, datos?: unknown) => api.put<T>(url, datos).then((r) => r.data),
  patch: <T = unknown>(url: string, datos?: unknown) => api.patch<T>(url, datos).then((r) => r.data),
  delete: (url: string) => api.delete(url).then((r) => r.data),
};
