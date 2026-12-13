import { Prisma, TipoEntrada } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { aFecha, fechaIso, hoy, textoOpcional } from '../../lib/utils';
import { AppError, conflicto, noEncontrado, solicitudInvalida } from '../../lib/errores';
import { aplicarMovimientos, redondear2 } from '../../core/inventario.service';
import { numeroDocumento } from '../../core/consecutivos.service';
import { auditar, Contexto } from '../../core/auditoria.service';

const D = Prisma.Decimal;

export const esquemaEntrada = z
  .object({
    tipo: z.nativeEnum(TipoEntrada).default('COMPRA'),
    proveedorId: z.coerce.number().int().positive().nullish(),
    fecha: fechaIso.default(() => hoy()),
    documento: textoOpcional,
    motivo: textoOpcional,
    observaciones: textoOpcional,
    detalles: z
      .array(
        z.object({
          productoId: z.coerce.number().int().positive('Seleccione el producto'),
          cantidad: z.coerce.number().positive('La cantidad debe ser mayor a cero'),
          costoUnitario: z.coerce.number().min(0, 'El costo no puede ser negativo').optional(),
        }),
      )
      .min(1, 'Agregue al menos un producto'),
  })
  .superRefine((d, ctx) => {
    if (d.tipo === 'COMPRA' && !d.proveedorId) ctx.addIssue({ code: 'custom', path: ['proveedorId'], message: 'Seleccione el proveedor' });
    if (d.tipo === 'COMPRA' && d.detalles.some((x) => x.costoUnitario === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['detalles'], message: 'Indique el costo unitario de cada producto' });
    }
    if (d.tipo === 'AJUSTE_POSITIVO' && !d.motivo) ctx.addIssue({ code: 'custom', path: ['motivo'], message: 'Indique el motivo del ajuste' });
  });

export const incluirEntrada = {
  proveedor: { select: { id: true, documento: true, razonSocial: true } },
  usuario: { select: { id: true, nombre: true } },
  detalles: {
    include: { producto: { select: { id: true, codigo: true, nombre: true, unidad: { select: { codigo: true } } } } },
    orderBy: { id: 'asc' as const },
  },
} satisfies Prisma.EntradaInclude;

export async function crearEntrada(ctx: Contexto, datos: z.infer<typeof esquemaEntrada>) {
  return prisma.$transaction(async (tx) => {
    const ids = datos.detalles.map((d) => d.productoId);
    const productos = await tx.producto.findMany({ where: { id: { in: ids } } });
    const porId = new Map(productos.map((p) => [p.id, p]));
    for (const id of ids) {
      const p = porId.get(id);
      if (!p) throw solicitudInvalida(`El producto ${id} no existe`);
      if (!p.activo) throw solicitudInvalida(`El producto ${p.codigo} está inactivo`);
    }
    if (datos.proveedorId) {
      const prov = await tx.proveedor.findUnique({ where: { id: datos.proveedorId } });
      if (!prov || !prov.activo) throw solicitudInvalida('El proveedor no existe o está inactivo');
    }

    const lineas = datos.detalles.map((d) => {
      const costo = new D(d.costoUnitario ?? porId.get(d.productoId)!.costoPromedio);
      return { productoId: d.productoId, cantidad: new D(d.cantidad), costoUnitario: costo, subtotal: redondear2(costo.times(d.cantidad)) };
    });
    const total = lineas.reduce((s, l) => s.plus(l.subtotal), new D(0));
    const numero = await numeroDocumento(tx, 'ENT');
    const fecha = aFecha(datos.fecha);

    const entrada = await tx.entrada.create({
      data: {
        numero,
        tipo: datos.tipo,
        proveedorId: datos.tipo === 'COMPRA' ? datos.proveedorId : datos.proveedorId ?? null,
        fecha,
        documento: datos.documento,
        motivo: datos.motivo,
        observaciones: datos.observaciones,
        total,
        usuarioId: ctx.usuarioId!,
        detalles: { create: lineas },
      },
    });

    await aplicarMovimientos(
      tx,
      ctx.usuarioId!,
      lineas.map((l) => ({
        productoId: l.productoId,
        sentido: 'ENTRA',
        cantidad: l.cantidad,
        tipo: datos.tipo,
        costoUnitario: l.costoUnitario,
        fecha,
        referencia: numero,
        descripcion: datos.tipo === 'COMPRA' ? `Compra ${datos.documento ?? ''}`.trim() : `Ajuste: ${datos.motivo}`,
        entradaId: entrada.id,
      })),
    );

    const completa = await tx.entrada.findUniqueOrThrow({ where: { id: entrada.id }, include: incluirEntrada });
    await auditar(ctx, { accion: 'CREAR', entidad: 'Entrada', entidadId: entrada.id, descripcion: `${numero} ${datos.tipo} por ${total.toFixed(2)}`, despues: completa }, tx);
    return completa;
  });
}

export async function anularEntrada(ctx: Contexto, id: number, motivo: string) {
  return prisma.$transaction(async (tx) => {
    const entrada = await tx.entrada.findUnique({ where: { id }, include: { detalles: true } });
    if (!entrada) throw noEncontrado('Entrada');
    if (entrada.estado === 'ANULADA') throw conflicto('La entrada ya está anulada');
    try {
      await aplicarMovimientos(
        tx,
        ctx.usuarioId!,
        entrada.detalles.map((d) => ({
          productoId: d.productoId,
          sentido: 'SALE',
          cantidad: d.cantidad,
          tipo: 'ANULACION',
          costoUnitario: d.costoUnitario,
          revertirCosto: true,
          fecha: aFecha(hoy()),
          referencia: entrada.numero,
          descripcion: `Anulación de ${entrada.numero}: ${motivo}`,
          entradaId: entrada.id,
        })),
      );
    } catch (e) {
      if (e instanceof AppError && e.codigo === 'STOCK_INSUFICIENTE') {
        throw conflicto(`No se puede anular ${entrada.numero}: parte de la mercancía ya fue consumida o vendida. ${e.message}`, e.detalles);
      }
      throw e;
    }
    const anulada = await tx.entrada.update({
      where: { id },
      data: { estado: 'ANULADA', motivoAnulacion: motivo, anuladaEn: new Date() },
      include: incluirEntrada,
    });
    await auditar(ctx, { accion: 'ANULAR', entidad: 'Entrada', entidadId: id, descripcion: `${entrada.numero}: ${motivo}` }, tx);
    return anulada;
  });
}
