import { Router } from 'express';
import { z } from 'zod';
import { Prisma, TipoProducto } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { requierePermiso } from '../../middlewares/auth';
import { esquemaPaginacion, fechaIso, paginar, rangoFechas, respuestaPaginada } from '../../lib/utils';
import { noEncontrado } from '../../lib/errores';
import { incluirProducto } from '../productos/productos.routes';

export const stockRouter = Router();
stockRouter.use(requierePermiso('stock', 'ver'));

export const filtrosStock = esquemaPaginacion.extend({
  tipo: z.nativeEnum(TipoProducto).optional(),
  categoriaId: z.coerce.number().int().optional(),
  presentacionId: z.coerce.number().int().optional(),
  estado: z.enum(['bajo', 'agotado', 'ok']).optional(),
});

export function whereStock(f: z.infer<typeof filtrosStock>): Prisma.ProductoWhereInput {
  const campos = prisma.producto.fields;
  return {
    activo: true,
    ...(f.tipo ? { tipo: f.tipo } : {}),
    ...(f.categoriaId ? { categoriaId: f.categoriaId } : {}),
    ...(f.presentacionId ? { presentacionId: f.presentacionId } : {}),
    ...(f.estado === 'agotado' ? { stockActual: { lte: 0 } } : {}),
    ...(f.estado === 'bajo' ? { stockActual: { lte: campos.stockMinimo } } : {}),
    ...(f.estado === 'ok' ? { stockActual: { gt: campos.stockMinimo } } : {}),
    ...(f.q ? { OR: [{ nombre: { contains: f.q, mode: 'insensitive' } }, { codigo: { contains: f.q, mode: 'insensitive' } }] } : {}),
  };
}

export function estadoStock(stock: number, minimo: number) {
  if (stock <= 0) return 'agotado';
  if (stock <= minimo) return 'bajo';
  return 'ok';
}

export function filaStock<T extends { stockActual: Prisma.Decimal; stockMinimo: Prisma.Decimal; costoPromedio: Prisma.Decimal }>(p: T) {
  const stock = p.stockActual.toNumber();
  return {
    ...p,
    valorInventario: Math.round(stock * p.costoPromedio.toNumber() * 100) / 100,
    estadoStock: estadoStock(stock, p.stockMinimo.toNumber()),
  };
}

/** Existencias en tiempo real */
stockRouter.get('/', async (req, res) => {
  const f = filtrosStock.parse(req.query);
  const where = whereStock(f);
  const [data, total] = await Promise.all([
    prisma.producto.findMany({ where, include: incluirProducto, orderBy: [{ tipo: 'asc' }, { nombre: 'asc' }], ...paginar(f) }),
    prisma.producto.count({ where }),
  ]);
  res.json(respuestaPaginada(data.map(filaStock), total, f));
});

/** Totales: valor del inventario por tipo y número de alertas */
stockRouter.get('/resumen', async (_req, res) => {
  const productos = await prisma.producto.findMany({
    where: { activo: true },
    select: { tipo: true, stockActual: true, stockMinimo: true, costoPromedio: true },
  });
  const resumen = {
    productos: productos.length,
    valorTotal: 0,
    valorProductoTerminado: 0,
    valorInsumos: 0,
    bajos: 0,
    agotados: 0,
  };
  for (const p of productos) {
    const valor = p.stockActual.toNumber() * p.costoPromedio.toNumber();
    resumen.valorTotal += valor;
    if (p.tipo === 'PRODUCTO_TERMINADO') resumen.valorProductoTerminado += valor;
    else resumen.valorInsumos += valor;
    const e = estadoStock(p.stockActual.toNumber(), p.stockMinimo.toNumber());
    if (e === 'agotado') resumen.agotados++;
    if (e === 'bajo') resumen.bajos++;
  }
  res.json(resumen);
});

/** Productos activos con stock igual o inferior al mínimo */
stockRouter.get('/alertas', async (_req, res) => {
  const productos = await prisma.producto.findMany({
    where: { activo: true, stockActual: { lte: prisma.producto.fields.stockMinimo } },
    include: incluirProducto,
    orderBy: [{ stockActual: 'asc' }, { nombre: 'asc' }],
  });
  res.json(productos.map(filaStock));
});

export const filtrosKardex = esquemaPaginacion.extend({
  desde: fechaIso.optional(),
  hasta: fechaIso.optional(),
  pageSize: z.coerce.number().int().min(1).max(1000).default(50),
});

/** Kardex: historial de movimientos de un producto en orden de registro */
stockRouter.get('/kardex/:productoId', async (req, res) => {
  const productoId = z.coerce.number().int().positive().parse(req.params.productoId);
  const f = filtrosKardex.parse(req.query);
  const producto = await prisma.producto.findUnique({ where: { id: productoId }, include: incluirProducto });
  if (!producto) throw noEncontrado('Producto');
  const where: Prisma.MovimientoInventarioWhereInput = { productoId, fecha: rangoFechas(f.desde, f.hasta) };
  const [data, total, entradas, salidas] = await Promise.all([
    prisma.movimientoInventario.findMany({
      where,
      include: { usuario: { select: { nombre: true } } },
      orderBy: { id: 'asc' },
      ...paginar(f),
    }),
    prisma.movimientoInventario.count({ where }),
    prisma.movimientoInventario.aggregate({ where: { ...where, cantidad: { gt: 0 } }, _sum: { cantidad: true } }),
    prisma.movimientoInventario.aggregate({ where: { ...where, cantidad: { lt: 0 } }, _sum: { cantidad: true } }),
  ]);
  const totalEntradas = entradas._sum.cantidad?.toNumber() ?? 0;
  const totalSalidas = Math.abs(salidas._sum.cantidad?.toNumber() ?? 0);
  res.json({
    producto: filaStock(producto),
    resumen: { entradas: totalEntradas, salidas: totalSalidas, neto: totalEntradas - totalSalidas },
    ...respuestaPaginada(data, total, f),
  });
});
