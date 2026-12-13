import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { requierePermiso } from '../../middlewares/auth';
import { esquemaPaginacion, fechaIso, idParam, paginar, respuestaPaginada } from '../../lib/utils';
import { noEncontrado } from '../../lib/errores';

export const auditoriaRouter = Router();
auditoriaRouter.use(requierePermiso('auditoria', 'ver'));

export const filtrosAuditoria = esquemaPaginacion.extend({
  usuarioId: z.coerce.number().int().optional(),
  entidad: z.string().optional(),
  accion: z.string().optional(),
  desde: fechaIso.optional(),
  hasta: fechaIso.optional(),
});

export function whereAuditoria(f: z.infer<typeof filtrosAuditoria>): Prisma.AuditoriaWhereInput {
  const createdAt =
    f.desde || f.hasta
      ? {
          ...(f.desde ? { gte: new Date(`${f.desde}T00:00:00-05:00`) } : {}),
          ...(f.hasta ? { lte: new Date(`${f.hasta}T23:59:59.999-05:00`) } : {}),
        }
      : undefined;
  return {
    ...(f.usuarioId ? { usuarioId: f.usuarioId } : {}),
    ...(f.entidad ? { entidad: f.entidad } : {}),
    ...(f.accion ? { accion: f.accion } : {}),
    createdAt,
    ...(f.q
      ? {
          OR: [
            { descripcion: { contains: f.q, mode: 'insensitive' } },
            { entidadId: { equals: f.q } },
            { usuario: { nombre: { contains: f.q, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
}

auditoriaRouter.get('/', async (req, res) => {
  const f = filtrosAuditoria.parse(req.query);
  const where = whereAuditoria(f);
  const [data, total] = await Promise.all([
    prisma.auditoria.findMany({
      where,
      select: {
        id: true, accion: true, entidad: true, entidadId: true, descripcion: true, ip: true, createdAt: true,
        usuario: { select: { id: true, nombre: true, email: true } },
      },
      orderBy: { id: 'desc' },
      ...paginar(f),
    }),
    prisma.auditoria.count({ where }),
  ]);
  res.json(respuestaPaginada(data, total, f));
});

/** Valores distintos para los filtros */
auditoriaRouter.get('/opciones', async (_req, res) => {
  const [entidades, acciones, usuarios] = await Promise.all([
    prisma.auditoria.findMany({ distinct: ['entidad'], select: { entidad: true }, orderBy: { entidad: 'asc' } }),
    prisma.auditoria.findMany({ distinct: ['accion'], select: { accion: true }, orderBy: { accion: 'asc' } }),
    prisma.usuario.findMany({ select: { id: true, nombre: true }, orderBy: { nombre: 'asc' } }),
  ]);
  res.json({ entidades: entidades.map((e) => e.entidad), acciones: acciones.map((a) => a.accion), usuarios });
});

auditoriaRouter.get('/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const a = await prisma.auditoria.findUnique({ where: { id }, include: { usuario: { select: { id: true, nombre: true, email: true } } } });
  if (!a) throw noEncontrado('Registro de auditoría');
  res.json(a);
});
