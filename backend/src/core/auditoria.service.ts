import { Request } from 'express';
import { Prisma } from '@prisma/client';
import { Db, prisma } from '../lib/prisma';

export interface Contexto {
  usuarioId: number | null;
  ip?: string;
  userAgent?: string;
}

export function contexto(req: Request): Contexto {
  return {
    usuarioId: req.usuario?.id ?? null,
    ip: req.ip,
    userAgent: req.headers['user-agent']?.slice(0, 300),
  };
}

const CAMPOS_OCULTOS = new Set(['passwordHash', 'tokenHash']);

function limpiar(datos: unknown): Prisma.InputJsonValue | undefined {
  if (datos === undefined || datos === null) return undefined;
  return JSON.parse(
    JSON.stringify(datos, (k, v) => (CAMPOS_OCULTOS.has(k) ? undefined : v)),
  ) as Prisma.InputJsonValue;
}

export async function auditar(
  ctx: Contexto,
  datos: {
    accion: string;
    entidad: string;
    entidadId?: string | number | null;
    descripcion?: string;
    antes?: unknown;
    despues?: unknown;
  },
  db: Db = prisma,
) {
  await db.auditoria.create({
    data: {
      usuarioId: ctx.usuarioId,
      accion: datos.accion,
      entidad: datos.entidad,
      entidadId: datos.entidadId != null ? String(datos.entidadId) : null,
      descripcion: datos.descripcion,
      datosAntes: limpiar(datos.antes),
      datosDespues: limpiar(datos.despues),
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    },
  });
}
