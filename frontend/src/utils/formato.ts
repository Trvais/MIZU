const moneda = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const monedaDecimales = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numero = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 });
const compacto = new Intl.NumberFormat('es-CO', { notation: 'compact', maximumFractionDigits: 1 });

export const fmtMoneda = (v: number | null | undefined) => moneda.format(Number(v ?? 0));
/** Para costos unitarios pequeños (ej. $35,50 por etiqueta) */
export const fmtCosto = (v: number | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isInteger(n) || n >= 1000 ? moneda.format(n) : monedaDecimales.format(n);
};
export const fmtNumero = (v: number | null | undefined) => numero.format(Number(v ?? 0));
export const fmtCompacto = (v: number) => compacto.format(v);

/** Fechas de columnas @db.Date: vienen como '2026-12-13T00:00:00.000Z' y se muestran sin desfase horario */
export function fmtFecha(v: string | null | undefined) {
  if (!v) return '';
  const [a, m, d] = v.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

export function fmtFechaHora(v: string | null | undefined) {
  if (!v) return '';
  return new Date(v).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' });
}

/** Fecha de hoy en Colombia (AAAA-MM-DD) */
export function hoy() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
}

export function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export const ETIQUETAS: Record<string, string> = {
  PRODUCTO_TERMINADO: 'Producto terminado',
  INSUMO: 'Insumo',
  COMPRA: 'Compra',
  AJUSTE_POSITIVO: 'Ajuste (+)',
  VENTA: 'Venta',
  MERMA: 'Merma',
  AJUSTE_NEGATIVO: 'Ajuste (−)',
  CONSUMO_PRODUCCION: 'Consumo producción',
  INGRESO_PRODUCCION: 'Ingreso producción',
  ANULACION: 'Anulación',
  ACTIVA: 'Activa',
  ANULADA: 'Anulada',
  PLANIFICADA: 'Planificada',
  EN_PROCESO: 'En proceso',
  FINALIZADA: 'Finalizada',
  CANCELADA: 'Cancelada',
  ok: 'OK',
  bajo: 'Stock bajo',
  agotado: 'Agotado',
};

export const etiqueta = (v: string) => ETIQUETAS[v] ?? v;

export const COLOR_ESTADO: Record<string, string> = {
  ACTIVA: 'success',
  ANULADA: 'secondary',
  PLANIFICADA: 'info',
  EN_PROCESO: 'warning',
  FINALIZADA: 'success',
  CANCELADA: 'secondary',
  ok: 'success',
  bajo: 'warning',
  agotado: 'danger',
  COMPRA: 'primary',
  AJUSTE_POSITIVO: 'info',
  VENTA: 'primary',
  MERMA: 'danger',
  AJUSTE_NEGATIVO: 'warning',
  PRODUCTO_TERMINADO: 'primary',
  INSUMO: 'secondary',
};
