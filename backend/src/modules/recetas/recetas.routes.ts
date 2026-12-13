import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { requierePermiso, requiereAlguno } from '../../middlewares/auth';
import { noEncontrado, solicitudInvalida } from '../../lib/errores';
import { textoOpcional } from '../../lib/utils';
import { auditar, contexto } from '../../core/auditoria.service';

/** Recetas / lista de materiales (BOM) de los productos terminados */
export const recetasRouter = Router();

const productoIdParam = z.object({ productoId: z.coerce.number().int().positive() });

async function recetaDe(productoId: number) {
  const producto = await prisma.producto.findUnique({
    where: { id: productoId },
    include: {
      unidad: true,
      presentacion: true,
      receta: { include: { items: { include: { insumo: { include: { unidad: true } } }, orderBy: { id: 'asc' } } } },
    },
  });
  if (!producto) throw noEncontrado('Producto');
  const items = producto.receta?.items ?? [];
  const costoEstimado = items.reduce((s, i) => s + i.cantidad.toNumber() * i.insumo.costoPromedio.toNumber(), 0);
  return { producto, receta: producto.receta, costoEstimadoUnitario: Math.round(costoEstimado * 100) / 100 };
}

recetasRouter.get('/', requiereAlguno('recetas:ver', 'produccion:ver'), async (_req, res) => {
  const productos = await prisma.producto.findMany({
    where: { tipo: 'PRODUCTO_TERMINADO' },
    include: {
      presentacion: true,
      unidad: true,
      receta: { include: { items: { include: { insumo: true } } } },
    },
    orderBy: { nombre: 'asc' },
  });
  res.json(
    productos.map((p) => ({
      id: p.id,
      codigo: p.codigo,
      nombre: p.nombre,
      activo: p.activo,
      presentacion: p.presentacion?.nombre ?? null,
      unidad: p.unidad.codigo,
      items: p.receta?.items.length ?? 0,
      tieneReceta: (p.receta?.items.length ?? 0) > 0,
      costoEstimadoUnitario:
        Math.round((p.receta?.items.reduce((s, i) => s + i.cantidad.toNumber() * i.insumo.costoPromedio.toNumber(), 0) ?? 0) * 100) / 100,
      actualizada: p.receta?.updatedAt ?? null,
    })),
  );
});

recetasRouter.get('/:productoId', requiereAlguno('recetas:ver', 'produccion:ver'), async (req, res) => {
  const { productoId } = productoIdParam.parse(req.params);
  res.json(await recetaDe(productoId));
});

const esquema = z.object({
  notas: textoOpcional,
  items: z
    .array(
      z.object({
        insumoId: z.coerce.number().int().positive(),
        cantidad: z.coerce.number().positive('La cantidad debe ser mayor a cero'),
      }),
    )
    .min(1, 'La receta debe tener al menos un insumo'),
});

recetasRouter.put('/:productoId', requierePermiso('recetas', 'editar'), async (req, res) => {
  const { productoId } = productoIdParam.parse(req.params);
  const d = esquema.parse(req.body);
  const producto = await prisma.producto.findUnique({ where: { id: productoId } });
  if (!producto) throw noEncontrado('Producto');
  if (producto.tipo !== 'PRODUCTO_TERMINADO') throw solicitudInvalida('Solo los productos terminados tienen receta');

  const ids = d.items.map((i) => i.insumoId);
  if (new Set(ids).size !== ids.length) throw solicitudInvalida('Hay insumos repetidos en la receta');
  const insumos = await prisma.producto.findMany({ where: { id: { in: ids } } });
  const invalidos = insumos.filter((i) => i.tipo !== 'INSUMO');
  if (insumos.length !== ids.length || invalidos.length) {
    throw solicitudInvalida('Todos los componentes de la receta deben ser insumos existentes');
  }

  const antes = await recetaDe(productoId);
  await prisma.$transaction(async (tx) => {
    const receta = await tx.receta.upsert({
      where: { productoId },
      create: { productoId, notas: d.notas },
      update: { notas: d.notas },
    });
    await tx.recetaItem.deleteMany({ where: { recetaId: receta.id } });
    await tx.recetaItem.createMany({ data: d.items.map((i) => ({ recetaId: receta.id, ...i })) });
  });
  const despues = await recetaDe(productoId);
  await auditar(contexto(req), {
    accion: 'EDITAR', entidad: 'Receta', entidadId: productoId, descripcion: `Receta de ${producto.codigo} ${producto.nombre}`,
    antes: antes.receta?.items.map((i) => ({ insumo: i.insumo.codigo, cantidad: i.cantidad })),
    despues: despues.receta?.items.map((i) => ({ insumo: i.insumo.codigo, cantidad: i.cantidad })),
  });
  res.json(despues);
});
