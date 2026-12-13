import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma, Tx } from '../../lib/prisma';
import { aFecha, fechaIso, hoy, textoOpcional } from '../../lib/utils';
import { conflicto, noEncontrado, solicitudInvalida } from '../../lib/errores';
import { aplicarMovimientos, Movimiento, redondear2, redondear3 } from '../../core/inventario.service';
import { numeroLote } from '../../core/consecutivos.service';
import { auditar, Contexto } from '../../core/auditoria.service';

/**
 * Flujo de una orden de producción:
 *   PLANIFICADA --iniciar--> EN_PROCESO --finalizar--> FINALIZADA
 *        \______________________\_______________________\--cancelar--> CANCELADA
 * - Iniciar: descuenta los insumos (cantidad real editable, por defecto la de la receta).
 * - Finalizar: ingresa el producto terminado con la cantidad realmente producida,
 *   costeado con los insumos consumidos.
 * - Cancelar: revierte lo que se haya movido (insumos y/o producto terminado).
 */

const D = Prisma.Decimal;

export const esquemaOrden = z.object({
  productoId: z.coerce.number().int().positive('Seleccione el producto'),
  cantidadPlanificada: z.coerce.number().positive('La cantidad debe ser mayor a cero'),
  fechaPlanificada: fechaIso.default(() => hoy()),
  observaciones: textoOpcional,
});

export const esquemaIniciar = z.object({
  fecha: fechaIso.default(() => hoy()),
  consumos: z
    .array(z.object({ insumoId: z.coerce.number().int().positive(), cantidadReal: z.coerce.number().min(0) }))
    .optional(),
});

export const esquemaFinalizar = z.object({
  cantidadProducida: z.coerce.number().positive('La cantidad producida debe ser mayor a cero'),
  fechaProduccion: fechaIso.default(() => hoy()),
  observaciones: textoOpcional,
});

export const incluirOrden = {
  producto: {
    select: {
      id: true, codigo: true, nombre: true, stockActual: true,
      unidad: { select: { codigo: true } }, presentacion: { select: { id: true, nombre: true } },
    },
  },
  usuario: { select: { id: true, nombre: true } },
  consumos: {
    include: {
      insumo: { select: { id: true, codigo: true, nombre: true, stockActual: true, costoPromedio: true, unidad: { select: { codigo: true } } } },
    },
    orderBy: { id: 'asc' as const },
  },
} satisfies Prisma.OrdenProduccionInclude;

/** Calcula los insumos requeridos para producir `cantidad` unidades según la receta vigente */
export async function requerimientos(db: Tx | typeof prisma, productoId: number, cantidad: number) {
  const producto = await db.producto.findUnique({
    where: { id: productoId },
    include: { receta: { include: { items: { include: { insumo: { include: { unidad: true } } } } } } },
  });
  if (!producto) throw noEncontrado('Producto');
  if (producto.tipo !== 'PRODUCTO_TERMINADO') throw solicitudInvalida('Solo se producen productos terminados');
  if (!producto.activo) throw solicitudInvalida('El producto está inactivo');
  const items = producto.receta?.items ?? [];
  if (!items.length) throw solicitudInvalida(`${producto.codigo} no tiene receta. Configure la lista de materiales primero.`);
  return {
    producto,
    items: items.map((i) => {
      const requerido = redondear3(i.cantidad.times(cantidad));
      return {
        insumoId: i.insumoId,
        codigo: i.insumo.codigo,
        nombre: i.insumo.nombre,
        unidad: i.insumo.unidad.codigo,
        porUnidad: i.cantidad,
        requerido,
        disponible: i.insumo.stockActual,
        faltante: D.max(0, requerido.minus(i.insumo.stockActual)),
        costoEstimado: redondear2(requerido.times(i.insumo.costoPromedio)),
      };
    }),
  };
}

async function obtener(tx: Tx, id: number) {
  const orden = await tx.ordenProduccion.findUnique({ where: { id }, include: { consumos: true } });
  if (!orden) throw noEncontrado('Orden de producción');
  return orden;
}

export async function crearOrden(ctx: Contexto, d: z.infer<typeof esquemaOrden>) {
  return prisma.$transaction(async (tx) => {
    const req = await requerimientos(tx, d.productoId, d.cantidadPlanificada);
    const lote = await numeroLote(tx, d.fechaPlanificada);
    const orden = await tx.ordenProduccion.create({
      data: {
        lote,
        productoId: d.productoId,
        cantidadPlanificada: d.cantidadPlanificada,
        fechaPlanificada: aFecha(d.fechaPlanificada),
        observaciones: d.observaciones,
        usuarioId: ctx.usuarioId!,
        consumos: { create: req.items.map((i) => ({ insumoId: i.insumoId, cantidadTeorica: i.requerido })) },
      },
      include: incluirOrden,
    });
    await auditar(ctx, {
      accion: 'CREAR', entidad: 'OrdenProduccion', entidadId: orden.id,
      descripcion: `Lote ${lote}: ${d.cantidadPlanificada} x ${req.producto.codigo}`, despues: orden,
    }, tx);
    return orden;
  });
}

export async function editarOrden(ctx: Contexto, id: number, d: z.infer<typeof esquemaOrden>) {
  return prisma.$transaction(async (tx) => {
    const antes = await obtener(tx, id);
    if (antes.estado !== 'PLANIFICADA') throw conflicto('Solo se pueden editar órdenes planificadas');
    const req = await requerimientos(tx, d.productoId, d.cantidadPlanificada);
    await tx.consumoProduccion.deleteMany({ where: { ordenId: id } });
    const orden = await tx.ordenProduccion.update({
      where: { id },
      data: {
        productoId: d.productoId,
        cantidadPlanificada: d.cantidadPlanificada,
        fechaPlanificada: aFecha(d.fechaPlanificada),
        observaciones: d.observaciones,
        consumos: { create: req.items.map((i) => ({ insumoId: i.insumoId, cantidadTeorica: i.requerido })) },
      },
      include: incluirOrden,
    });
    await auditar(ctx, { accion: 'EDITAR', entidad: 'OrdenProduccion', entidadId: id, descripcion: `Lote ${orden.lote}`, antes, despues: orden }, tx);
    return orden;
  });
}

export async function iniciarOrden(ctx: Contexto, id: number, d: z.infer<typeof esquemaIniciar>) {
  return prisma.$transaction(async (tx) => {
    const orden = await obtener(tx, id);
    if (orden.estado !== 'PLANIFICADA') throw conflicto('Solo se pueden iniciar órdenes planificadas');
    const reales = new Map((d.consumos ?? []).map((c) => [c.insumoId, new D(c.cantidadReal)]));
    for (const insumoId of reales.keys()) {
      if (!orden.consumos.some((c) => c.insumoId === insumoId)) throw solicitudInvalida(`El insumo ${insumoId} no pertenece a la orden`);
    }
    const consumos = orden.consumos.map((c) => ({ ...c, real: redondear3(reales.get(c.insumoId) ?? c.cantidadTeorica) }));
    const aMover = consumos.filter((c) => c.real.gt(0));
    const fecha = aFecha(d.fecha);
    const resultados = await aplicarMovimientos(
      tx,
      ctx.usuarioId!,
      aMover.map((c) => ({
        productoId: c.insumoId,
        sentido: 'SALE',
        cantidad: c.real,
        tipo: 'CONSUMO_PRODUCCION',
        fecha,
        referencia: orden.lote,
        descripcion: `Consumo lote ${orden.lote}`,
        ordenProduccionId: orden.id,
      })),
    );
    for (const c of consumos) {
      const i = aMover.indexOf(c);
      await tx.consumoProduccion.update({
        where: { id: c.id },
        data: { cantidadReal: c.real, costoUnitario: i >= 0 ? resultados[i].costoUnitario : 0 },
      });
    }
    const actualizada = await tx.ordenProduccion.update({
      where: { id },
      data: { estado: 'EN_PROCESO', fechaInicio: new Date() },
      include: incluirOrden,
    });
    await auditar(ctx, { accion: 'INICIAR', entidad: 'OrdenProduccion', entidadId: id, descripcion: `Lote ${orden.lote}: insumos descontados` }, tx);
    return actualizada;
  });
}

export async function finalizarOrden(ctx: Contexto, id: number, d: z.infer<typeof esquemaFinalizar>) {
  return prisma.$transaction(async (tx) => {
    const orden = await obtener(tx, id);
    if (orden.estado !== 'EN_PROCESO') throw conflicto('Solo se pueden finalizar órdenes en proceso');
    const costoTotal = redondear2(
      orden.consumos.reduce((s, c) => s.plus((c.cantidadReal ?? new D(0)).times(c.costoUnitario)), new D(0)),
    );
    const cantidad = new D(d.cantidadProducida);
    const costoUnitario = costoTotal.div(cantidad).toDecimalPlaces(4);
    const fecha = aFecha(d.fechaProduccion);
    await aplicarMovimientos(tx, ctx.usuarioId!, [
      {
        productoId: orden.productoId,
        sentido: 'ENTRA',
        cantidad,
        tipo: 'INGRESO_PRODUCCION',
        costoUnitario,
        fecha,
        referencia: orden.lote,
        descripcion: `Producción lote ${orden.lote}`,
        ordenProduccionId: orden.id,
      },
    ]);
    const actualizada = await tx.ordenProduccion.update({
      where: { id },
      data: {
        estado: 'FINALIZADA',
        cantidadProducida: cantidad,
        fechaFin: new Date(),
        fechaProduccion: fecha,
        costoTotal,
        costoUnitario,
        ...(d.observaciones ? { observaciones: d.observaciones } : {}),
      },
      include: incluirOrden,
    });
    await auditar(ctx, {
      accion: 'FINALIZAR', entidad: 'OrdenProduccion', entidadId: id,
      descripcion: `Lote ${orden.lote}: ${cantidad.toString()} unidades producidas (planificadas ${orden.cantidadPlanificada.toString()})`,
    }, tx);
    return actualizada;
  });
}

export async function cancelarOrden(ctx: Contexto, id: number, motivo: string) {
  return prisma.$transaction(async (tx) => {
    const orden = await obtener(tx, id);
    if (orden.estado === 'CANCELADA') throw conflicto('La orden ya está cancelada');
    const fecha = aFecha(hoy());
    const movs: Movimiento[] = [];
    if (orden.estado === 'FINALIZADA') {
      movs.push({
        productoId: orden.productoId,
        sentido: 'SALE',
        cantidad: orden.cantidadProducida!,
        tipo: 'ANULACION',
        costoUnitario: orden.costoUnitario,
        revertirCosto: true,
        fecha,
        referencia: orden.lote,
        descripcion: `Anulación producción lote ${orden.lote}: ${motivo}`,
        ordenProduccionId: orden.id,
      });
    }
    if (orden.estado === 'EN_PROCESO' || orden.estado === 'FINALIZADA') {
      for (const c of orden.consumos) {
        if (!c.cantidadReal || c.cantidadReal.lte(0)) continue;
        movs.push({
          productoId: c.insumoId,
          sentido: 'ENTRA',
          cantidad: c.cantidadReal,
          tipo: 'ANULACION',
          costoUnitario: c.costoUnitario,
          fecha,
          referencia: orden.lote,
          descripcion: `Devolución de insumos lote ${orden.lote}: ${motivo}`,
          ordenProduccionId: orden.id,
        });
      }
    }
    try {
      await aplicarMovimientos(tx, ctx.usuarioId!, movs);
    } catch (e) {
      if (e instanceof Error && orden.estado === 'FINALIZADA') {
        throw conflicto(`No se puede cancelar el lote ${orden.lote}: el producto terminado ya fue vendido o despachado. ${e.message}`);
      }
      throw e;
    }
    const actualizada = await tx.ordenProduccion.update({
      where: { id },
      data: { estado: 'CANCELADA', motivoCancelacion: motivo },
      include: incluirOrden,
    });
    await auditar(ctx, {
      accion: 'CANCELAR', entidad: 'OrdenProduccion', entidadId: id,
      descripcion: `Lote ${orden.lote} (estaba ${orden.estado}): ${motivo}`,
    }, tx);
    return actualizada;
  });
}
