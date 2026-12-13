import { Router } from 'express';
import { z } from 'zod';
import { Prisma, TipoSalida, EstadoDocumento } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { requiereAlguno, tienePermiso } from '../../middlewares/auth';
import { esquemaPaginacion, fechaIso, idParam, paginar, rangoFechas, respuestaPaginada } from '../../lib/utils';
import { noEncontrado, prohibido } from '../../lib/errores';
import { contexto } from '../../core/auditoria.service';
import { anularSalida, crearSalida, esquemaSalida, incluirSalida, moduloSalida } from './salidas.service';

/**
 * Salidas: ventas/despachos (permiso "ventas") y mermas/ajustes (permiso "ajustes").
 * El permiso se valida según el tipo de cada documento.
 */
export const salidasRouter = Router();

export const filtrosSalidas = esquemaPaginacion.extend({
  tipo: z.nativeEnum(TipoSalida).optional(),
  /** ventas = solo VENTA; ajustes = MERMA y AJUSTE_NEGATIVO */
  grupo: z.enum(['ventas', 'ajustes']).optional(),
  estado: z.nativeEnum(EstadoDocumento).optional(),
  clienteId: z.coerce.number().int().optional(),
  desde: fechaIso.optional(),
  hasta: fechaIso.optional(),
});

/** Tipos de salida que el usuario puede ver según sus permisos */
export function tiposVisibles(req: Parameters<typeof tienePermiso>[0]): TipoSalida[] {
  const tipos: TipoSalida[] = [];
  if (tienePermiso(req, 'ventas:ver')) tipos.push('VENTA');
  if (tienePermiso(req, 'ajustes:ver')) tipos.push('MERMA', 'AJUSTE_NEGATIVO');
  return tipos;
}

export function whereSalidas(f: z.infer<typeof filtrosSalidas>, permitidos: TipoSalida[]): Prisma.SalidaWhereInput {
  const visibles = permitidos.filter((t) => !f.grupo || (f.grupo === 'ventas') === (t === 'VENTA'));
  return {
    tipo: f.tipo ? (visibles.includes(f.tipo) ? f.tipo : { in: [] }) : { in: visibles },
    ...(f.estado ? { estado: f.estado } : {}),
    ...(f.clienteId ? { clienteId: f.clienteId } : {}),
    fecha: rangoFechas(f.desde, f.hasta),
    ...(f.q
      ? {
          OR: [
            { numero: { contains: f.q, mode: 'insensitive' } },
            { documento: { contains: f.q, mode: 'insensitive' } },
            { cliente: { nombre: { contains: f.q, mode: 'insensitive' } } },
            { motivo: { contains: f.q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

salidasRouter.get('/', requiereAlguno('ventas:ver', 'ajustes:ver'), async (req, res) => {
  const f = filtrosSalidas.parse(req.query);
  const where = whereSalidas(f, tiposVisibles(req));
  const [data, total] = await Promise.all([
    prisma.salida.findMany({
      where,
      include: { cliente: { select: { nombre: true } }, usuario: { select: { nombre: true } }, _count: { select: { detalles: true } } },
      orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
      ...paginar(f),
    }),
    prisma.salida.count({ where }),
  ]);
  res.json(respuestaPaginada(data, total, f));
});

salidasRouter.get('/:id', requiereAlguno('ventas:ver', 'ajustes:ver'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const s = await prisma.salida.findUnique({ where: { id }, include: incluirSalida });
  if (!s || !tiposVisibles(req).includes(s.tipo)) throw noEncontrado('Salida');
  res.json(s);
});

salidasRouter.post('/', requiereAlguno('ventas:crear', 'ajustes:crear'), async (req, res) => {
  const datos = esquemaSalida.parse(req.body);
  if (!tienePermiso(req, `${moduloSalida(datos.tipo)}:crear`)) throw prohibido();
  res.status(201).json(await crearSalida(contexto(req), datos));
});

salidasRouter.post('/:id/anular', requiereAlguno('ventas:eliminar', 'ajustes:eliminar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { motivo } = z.object({ motivo: z.string().trim().min(3, 'Indique el motivo de la anulación').max(300) }).parse(req.body);
  const s = await prisma.salida.findUnique({ where: { id }, select: { tipo: true } });
  if (!s) throw noEncontrado('Salida');
  if (!tienePermiso(req, `${moduloSalida(s.tipo)}:eliminar`)) throw prohibido();
  res.json(await anularSalida(contexto(req), id, motivo));
});
