import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { env } from '../config/env';

export const D = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);

/** Fecha de hoy (YYYY-MM-DD) en la zona horaria de la empresa */
export function hoy(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: env.TZ_EMPRESA }).format(new Date());
}

/** Convierte 'YYYY-MM-DD' en Date a medianoche UTC (formato de columnas @db.Date) */
export function aFecha(valor: string): Date {
  return new Date(`${valor.slice(0, 10)}T00:00:00.000Z`);
}

export const fechaIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (formato AAAA-MM-DD)');

export const esquemaPaginacion = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(20),
  q: z.string().trim().optional(),
});

export function paginar(p: { page: number; pageSize: number }) {
  return { skip: (p.page - 1) * p.pageSize, take: p.pageSize };
}

export function respuestaPaginada<T>(data: T[], total: number, p: { page: number; pageSize: number }) {
  return { data, total, page: p.page, pageSize: p.pageSize, totalPages: Math.max(1, Math.ceil(total / p.pageSize)) };
}

/** Filtro de rango de fechas para columnas @db.Date */
export function rangoFechas(desde?: string, hasta?: string) {
  if (!desde && !hasta) return undefined;
  return {
    ...(desde ? { gte: aFecha(desde) } : {}),
    ...(hasta ? { lte: aFecha(hasta) } : {}),
  };
}

/** Booleano en query string: 'true' | 'false' */
export const queryBool = z
  .enum(['true', 'false'])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === 'true'));

export const idParam = z.object({ id: z.coerce.number().int().positive() });

/** Cadena opcional: '' se convierte en null */
export const textoOpcional = z
  .string()
  .trim()
  .max(500)
  .nullish()
  .transform((v) => (v ? v : null));
