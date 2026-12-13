import { Router } from 'express';
import { z } from 'zod';
import { Prisma, TipoProducto } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { requiereAlguno, requierePermiso } from '../../middlewares/auth';
import { esquemaPaginacion, idParam, paginar, queryBool, respuestaPaginada, textoOpcional } from '../../lib/utils';
import { conflicto, noEncontrado, solicitudInvalida } from '../../lib/errores';
import { auditar, contexto } from '../../core/auditoria.service';

export const productosRouter = Router();

// Varios módulos necesitan consultar el catálogo de productos para sus formularios
const lectura = requiereAlguno(
  'productos:ver', 'stock:ver', 'entradas:crear', 'ventas:crear', 'ajustes:crear', 'produccion:ver', 'recetas:ver',
);

export const incluirProducto = {
  categoria: { select: { id: true, nombre: true } },
  unidad: { select: { id: true, codigo: true, nombre: true } },
  presentacion: { select: { id: true, nombre: true } },
} satisfies Prisma.ProductoInclude;

const esquema = z.object({
  codigo: z.string().trim().toUpperCase().min(1, 'El código es obligatorio').max(30),
  nombre: z.string().trim().min(2, 'El nombre es obligatorio').max(150),
  descripcion: textoOpcional,
  tipo: z.nativeEnum(TipoProducto, { message: 'Tipo inválido' }),
  categoriaId: z.coerce.number().int().positive().nullish(),
  unidadId: z.coerce.number().int().positive('Seleccione la unidad'),
  presentacionId: z.coerce.number().int().positive().nullish(),
  stockMinimo: z.coerce.number().min(0, 'El stock mínimo no puede ser negativo').default(0),
  precioVenta: z.coerce.number().min(0).default(0),
  ivaPorcentaje: z.coerce.number().min(0).max(100).nullish(),
  activo: z.boolean().default(true),
});
// El costo inicial solo se acepta al crear; después lo calculan los movimientos (promedio ponderado)
const esquemaCrear = esquema.extend({ costoPromedio: z.coerce.number().min(0).default(0) });

function normalizar<T extends { tipo?: TipoProducto; presentacionId?: number | null }>(d: T): T {
  if (d.tipo === 'INSUMO') return { ...d, presentacionId: null };
  return d;
}

productosRouter.get('/', lectura, async (req, res) => {
  const p = esquemaPaginacion
    .extend({
      tipo: z.nativeEnum(TipoProducto).optional(),
      categoriaId: z.coerce.number().int().optional(),
      presentacionId: z.coerce.number().int().optional(),
      activo: queryBool,
    })
    .parse(req.query);
  const where: Prisma.ProductoWhereInput = {
    ...(p.tipo ? { tipo: p.tipo } : {}),
    ...(p.categoriaId ? { categoriaId: p.categoriaId } : {}),
    ...(p.presentacionId ? { presentacionId: p.presentacionId } : {}),
    ...(p.activo !== undefined ? { activo: p.activo } : {}),
    ...(p.q
      ? { OR: [{ nombre: { contains: p.q, mode: 'insensitive' } }, { codigo: { contains: p.q, mode: 'insensitive' } }] }
      : {}),
  };
  const [data, total] = await Promise.all([
    prisma.producto.findMany({
      where,
      include: { ...incluirProducto, receta: { select: { id: true, _count: { select: { items: true } } } } },
      orderBy: [{ tipo: 'asc' }, { nombre: 'asc' }],
      ...paginar(p),
    }),
    prisma.producto.count({ where }),
  ]);
  res.json(respuestaPaginada(data, total, p));
});

productosRouter.get('/:id', lectura, async (req, res) => {
  const { id } = idParam.parse(req.params);
  const prod = await prisma.producto.findUnique({
    where: { id },
    include: {
      ...incluirProducto,
      receta: { include: { items: { include: { insumo: { include: { unidad: true } } } } } },
    },
  });
  if (!prod) throw noEncontrado('Producto');
  res.json(prod);
});

productosRouter.post('/', requierePermiso('productos', 'crear'), async (req, res) => {
  const d = normalizar(esquemaCrear.parse(req.body));
  const prod = await prisma.producto.create({ data: d, include: incluirProducto });
  await auditar(contexto(req), { accion: 'CREAR', entidad: 'Producto', entidadId: prod.id, descripcion: `${prod.codigo} ${prod.nombre}`, despues: prod });
  res.status(201).json(prod);
});

productosRouter.put('/:id', requierePermiso('productos', 'editar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const d = normalizar(esquema.partial().parse(req.body));
  const antes = await prisma.producto.findUnique({ where: { id }, include: { receta: true, _count: { select: { movimientos: true, usadoEnRecetas: true } } } });
  if (!antes) throw noEncontrado('Producto');
  if (d.tipo && d.tipo !== antes.tipo && (antes._count.movimientos > 0 || antes._count.usadoEnRecetas > 0 || antes.receta)) {
    throw conflicto('No se puede cambiar el tipo de un producto con movimientos o recetas asociadas');
  }
  const prod = await prisma.producto.update({ where: { id }, data: d, include: incluirProducto });
  await auditar(contexto(req), { accion: 'EDITAR', entidad: 'Producto', entidadId: id, descripcion: `${prod.codigo} ${prod.nombre}`, antes, despues: prod });
  res.json(prod);
});

productosRouter.patch('/:id/estado', requierePermiso('productos', 'editar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { activo } = z.object({ activo: z.boolean() }).parse(req.body);
  const prod = await prisma.producto.update({ where: { id }, data: { activo } });
  await auditar(contexto(req), { accion: activo ? 'ACTIVAR' : 'DESACTIVAR', entidad: 'Producto', entidadId: id, descripcion: `${prod.codigo} ${prod.nombre}` });
  res.json(prod);
});

productosRouter.delete('/:id', requierePermiso('productos', 'eliminar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const antes = await prisma.producto.findUnique({ where: { id }, include: { _count: { select: { movimientos: true, usadoEnRecetas: true } } } });
  if (!antes) throw noEncontrado('Producto');
  if (antes._count.movimientos > 0) throw conflicto('El producto tiene movimientos de inventario. Desactívelo en lugar de eliminarlo.');
  if (antes._count.usadoEnRecetas > 0) throw conflicto('El insumo se usa en recetas. Quítelo de las recetas antes de eliminarlo.');
  if (!antes.stockActual.isZero()) throw solicitudInvalida('El producto tiene existencias');
  await prisma.producto.delete({ where: { id } });
  await auditar(contexto(req), { accion: 'ELIMINAR', entidad: 'Producto', entidadId: id, descripcion: `${antes.codigo} ${antes.nombre}`, antes });
  res.status(204).end();
});
