import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { crudRouter } from '../../core/crud';
import { textoOpcional } from '../../lib/utils';

/** Presentaciones, unidades y categorías (módulo de permisos "catalogos") */
export const catalogosRouter = Router();

// Quien gestiona productos o ve el stock necesita leer los catálogos para los filtros y formularios
const lecturaExtra = ['productos:ver', 'stock:ver', 'produccion:ver'];

catalogosRouter.use(
  '/presentaciones',
  crudRouter({
    delegado: prisma.presentacion,
    entidad: 'Presentacion',
    modulo: 'catalogos',
    lecturaExtra,
    esquema: z.object({
      nombre: z.string().trim().min(2, 'El nombre es obligatorio').max(80),
      capacidad: z.coerce.number().positive('La capacidad debe ser mayor a cero'),
      unidadCapacidad: z.enum(['ml', 'L'], { message: 'Unidad de capacidad: ml o L' }),
      descripcion: textoOpcional,
      activo: z.boolean().default(true),
    }),
    buscarEn: ['nombre'],
    orden: { capacidad: 'asc' },
    etiqueta: (r) => r.nombre,
  }),
);

catalogosRouter.use(
  '/unidades',
  crudRouter({
    delegado: prisma.unidad,
    entidad: 'Unidad',
    modulo: 'catalogos',
    lecturaExtra,
    esquema: z.object({
      codigo: z.string().trim().toUpperCase().min(1, 'El código es obligatorio').max(10),
      nombre: z.string().trim().min(2, 'El nombre es obligatorio').max(50),
      activo: z.boolean().default(true),
    }),
    buscarEn: ['codigo', 'nombre'],
    orden: { nombre: 'asc' },
    etiqueta: (r) => `${r.codigo} - ${r.nombre}`,
  }),
);

catalogosRouter.use(
  '/categorias',
  crudRouter({
    delegado: prisma.categoria,
    entidad: 'Categoria',
    modulo: 'catalogos',
    lecturaExtra,
    esquema: z.object({
      nombre: z.string().trim().min(2, 'El nombre es obligatorio').max(80),
      descripcion: textoOpcional,
      activo: z.boolean().default(true),
    }),
    buscarEn: ['nombre'],
    orden: { nombre: 'asc' },
    etiqueta: (r) => r.nombre,
  }),
);
