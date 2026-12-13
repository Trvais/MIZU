import { Router } from 'express';
import { z } from 'zod';
import { EstadoProduccion, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { requierePermiso } from '../../middlewares/auth';
import { esquemaPaginacion, fechaIso, idParam, paginar, rangoFechas, respuestaPaginada } from '../../lib/utils';
import { noEncontrado } from '../../lib/errores';
import { contexto } from '../../core/auditoria.service';
import {
  cancelarOrden, crearOrden, editarOrden, esquemaFinalizar, esquemaIniciar, esquemaOrden,
  finalizarOrden, incluirOrden, iniciarOrden, requerimientos,
} from './produccion.service';

export const produccionRouter = Router();

export const filtrosProduccion = esquemaPaginacion.extend({
  estado: z.nativeEnum(EstadoProduccion).optional(),
  productoId: z.coerce.number().int().optional(),
  presentacionId: z.coerce.number().int().optional(),
  desde: fechaIso.optional(),
  hasta: fechaIso.optional(),
});

export function whereProduccion(f: z.infer<typeof filtrosProduccion>): Prisma.OrdenProduccionWhereInput {
  return {
    ...(f.estado ? { estado: f.estado } : {}),
    ...(f.productoId ? { productoId: f.productoId } : {}),
    ...(f.presentacionId ? { producto: { presentacionId: f.presentacionId } } : {}),
    fechaPlanificada: rangoFechas(f.desde, f.hasta),
    ...(f.q
      ? {
          OR: [
            { lote: { contains: f.q, mode: 'insensitive' } },
            { producto: { nombre: { contains: f.q, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
}

produccionRouter.get('/', requierePermiso('produccion', 'ver'), async (req, res) => {
  const f = filtrosProduccion.parse(req.query);
  const where = whereProduccion(f);
  const [data, total] = await Promise.all([
    prisma.ordenProduccion.findMany({
      where,
      include: {
        producto: { select: { codigo: true, nombre: true, presentacion: { select: { nombre: true } }, unidad: { select: { codigo: true } } } },
        usuario: { select: { nombre: true } },
      },
      orderBy: [{ fechaPlanificada: 'desc' }, { id: 'desc' }],
      ...paginar(f),
    }),
    prisma.ordenProduccion.count({ where }),
  ]);
  res.json(respuestaPaginada(data, total, f));
});

/** Simula los insumos necesarios para una cantidad (antes de planificar) */
produccionRouter.get('/requerimientos', requierePermiso('produccion', 'ver'), async (req, res) => {
  const q = z
    .object({ productoId: z.coerce.number().int().positive(), cantidad: z.coerce.number().positive() })
    .parse(req.query);
  const r = await requerimientos(prisma, q.productoId, q.cantidad);
  res.json({
    producto: { id: r.producto.id, codigo: r.producto.codigo, nombre: r.producto.nombre },
    items: r.items,
    alcanza: r.items.every((i) => i.faltante.isZero()),
    costoEstimado: r.items.reduce((s, i) => s + i.costoEstimado.toNumber(), 0),
  });
});

produccionRouter.get('/:id', requierePermiso('produccion', 'ver'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const o = await prisma.ordenProduccion.findUnique({ where: { id }, include: incluirOrden });
  if (!o) throw noEncontrado('Orden de producción');
  res.json(o);
});

produccionRouter.post('/', requierePermiso('produccion', 'crear'), async (req, res) => {
  res.status(201).json(await crearOrden(contexto(req), esquemaOrden.parse(req.body)));
});

produccionRouter.put('/:id', requierePermiso('produccion', 'editar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await editarOrden(contexto(req), id, esquemaOrden.parse(req.body)));
});

produccionRouter.post('/:id/iniciar', requierePermiso('produccion', 'editar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await iniciarOrden(contexto(req), id, esquemaIniciar.parse(req.body ?? {})));
});

produccionRouter.post('/:id/finalizar', requierePermiso('produccion', 'editar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await finalizarOrden(contexto(req), id, esquemaFinalizar.parse(req.body)));
});

produccionRouter.post('/:id/cancelar', requierePermiso('produccion', 'eliminar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { motivo } = z.object({ motivo: z.string().trim().min(3, 'Indique el motivo').max(300) }).parse(req.body);
  res.json(await cancelarOrden(contexto(req), id, motivo));
});
