import { Router } from 'express';
import { z } from 'zod';
import { Prisma, TipoEntrada, EstadoDocumento } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { requierePermiso } from '../../middlewares/auth';
import { esquemaPaginacion, fechaIso, idParam, paginar, rangoFechas, respuestaPaginada } from '../../lib/utils';
import { noEncontrado } from '../../lib/errores';
import { contexto } from '../../core/auditoria.service';
import { anularEntrada, crearEntrada, esquemaEntrada, incluirEntrada } from './entradas.service';

export const entradasRouter = Router();

export const filtrosEntradas = esquemaPaginacion.extend({
  tipo: z.nativeEnum(TipoEntrada).optional(),
  estado: z.nativeEnum(EstadoDocumento).optional(),
  proveedorId: z.coerce.number().int().optional(),
  desde: fechaIso.optional(),
  hasta: fechaIso.optional(),
});

export function whereEntradas(f: z.infer<typeof filtrosEntradas>): Prisma.EntradaWhereInput {
  return {
    ...(f.tipo ? { tipo: f.tipo } : {}),
    ...(f.estado ? { estado: f.estado } : {}),
    ...(f.proveedorId ? { proveedorId: f.proveedorId } : {}),
    fecha: rangoFechas(f.desde, f.hasta),
    ...(f.q
      ? {
          OR: [
            { numero: { contains: f.q, mode: 'insensitive' } },
            { documento: { contains: f.q, mode: 'insensitive' } },
            { proveedor: { razonSocial: { contains: f.q, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
}

entradasRouter.get('/', requierePermiso('entradas', 'ver'), async (req, res) => {
  const f = filtrosEntradas.parse(req.query);
  const where = whereEntradas(f);
  const [data, total] = await Promise.all([
    prisma.entrada.findMany({
      where,
      include: { proveedor: { select: { razonSocial: true } }, usuario: { select: { nombre: true } }, _count: { select: { detalles: true } } },
      orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
      ...paginar(f),
    }),
    prisma.entrada.count({ where }),
  ]);
  res.json(respuestaPaginada(data, total, f));
});

entradasRouter.get('/:id', requierePermiso('entradas', 'ver'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const e = await prisma.entrada.findUnique({ where: { id }, include: incluirEntrada });
  if (!e) throw noEncontrado('Entrada');
  res.json(e);
});

entradasRouter.post('/', requierePermiso('entradas', 'crear'), async (req, res) => {
  const datos = esquemaEntrada.parse(req.body);
  res.status(201).json(await crearEntrada(contexto(req), datos));
});

entradasRouter.post('/:id/anular', requierePermiso('entradas', 'eliminar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { motivo } = z.object({ motivo: z.string().trim().min(3, 'Indique el motivo de la anulación').max(300) }).parse(req.body);
  res.json(await anularEntrada(contexto(req), id, motivo));
});
