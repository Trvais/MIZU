import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { crudRouter } from '../../core/crud';
import { requierePermiso } from '../../middlewares/auth';
import { idParam, rangoFechas, fechaIso, textoOpcional } from '../../lib/utils';
import { noEncontrado } from '../../lib/errores';

const email = z
  .string()
  .trim()
  .email('Correo inválido')
  .nullish()
  .or(z.literal('').transform(() => null));

const filtroFechas = z.object({ desde: fechaIso.optional(), hasta: fechaIso.optional() });

// --- Clientes ---------------------------------------------------------------
export const clientesRouter = Router();

clientesRouter.get('/:id/historial', requierePermiso('clientes', 'ver'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const f = filtroFechas.parse(req.query);
  const cliente = await prisma.cliente.findUnique({ where: { id } });
  if (!cliente) throw noEncontrado('Cliente');
  const ventas = await prisma.salida.findMany({
    where: { clienteId: id, tipo: 'VENTA', fecha: rangoFechas(f.desde, f.hasta) },
    include: { detalles: { include: { producto: { select: { codigo: true, nombre: true } } } } },
    orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
  });
  const activas = ventas.filter((v) => v.estado === 'ACTIVA');
  res.json({
    cliente,
    resumen: {
      compras: activas.length,
      total: activas.reduce((s, v) => s + v.total.toNumber(), 0),
      ultimaCompra: activas[0]?.fecha ?? null,
    },
    ventas,
  });
});

clientesRouter.use(
  crudRouter({
    delegado: prisma.cliente,
    entidad: 'Cliente',
    modulo: 'clientes',
    lecturaExtra: ['ventas:crear', 'ventas:ver'],
    esquema: z.object({
      tipoDocumento: z.enum(['CC', 'NIT', 'CE', 'PAS', 'TI'], { message: 'Tipo de documento inválido' }).default('CC'),
      documento: z.string().trim().min(3, 'El documento es obligatorio').max(30),
      nombre: z.string().trim().min(2, 'El nombre es obligatorio').max(150),
      contacto: textoOpcional,
      telefono: textoOpcional,
      email,
      direccion: textoOpcional,
      ciudad: textoOpcional,
      activo: z.boolean().default(true),
    }),
    buscarEn: ['nombre', 'documento', 'ciudad'],
    orden: { nombre: 'asc' },
    etiqueta: (r) => `${r.documento} ${r.nombre}`,
  }),
);

// --- Proveedores ------------------------------------------------------------
export const proveedoresRouter = Router();

proveedoresRouter.get('/:id/historial', requierePermiso('proveedores', 'ver'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const f = filtroFechas.parse(req.query);
  const proveedor = await prisma.proveedor.findUnique({ where: { id } });
  if (!proveedor) throw noEncontrado('Proveedor');
  const entradas = await prisma.entrada.findMany({
    where: { proveedorId: id, fecha: rangoFechas(f.desde, f.hasta) },
    include: { detalles: { include: { producto: { select: { codigo: true, nombre: true } } } } },
    orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
  });
  const activas = entradas.filter((e) => e.estado === 'ACTIVA');
  res.json({
    proveedor,
    resumen: {
      compras: activas.length,
      total: activas.reduce((s, e) => s + e.total.toNumber(), 0),
      ultimaCompra: activas[0]?.fecha ?? null,
    },
    entradas,
  });
});

proveedoresRouter.use(
  crudRouter({
    delegado: prisma.proveedor,
    entidad: 'Proveedor',
    modulo: 'proveedores',
    lecturaExtra: ['entradas:crear', 'entradas:ver'],
    esquema: z.object({
      documento: z.string().trim().min(3, 'El NIT/documento es obligatorio').max(30),
      razonSocial: z.string().trim().min(2, 'La razón social es obligatoria').max(150),
      contacto: textoOpcional,
      telefono: textoOpcional,
      email,
      direccion: textoOpcional,
      ciudad: textoOpcional,
      activo: z.boolean().default(true),
    }),
    buscarEn: ['razonSocial', 'documento', 'ciudad'],
    orden: { razonSocial: 'asc' },
    etiqueta: (r) => `${r.documento} ${r.razonSocial}`,
  }),
);
