import { Prisma, TipoSalida } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { aFecha, fechaIso, hoy, textoOpcional } from '../../lib/utils';
import { conflicto, noEncontrado, solicitudInvalida } from '../../lib/errores';
import { aplicarMovimientos, redondear2 } from '../../core/inventario.service';
import { numeroDocumento } from '../../core/consecutivos.service';
import { auditar, Contexto } from '../../core/auditoria.service';
import { obtenerConfiguracion } from '../configuracion/configuracion.routes';

const D = Prisma.Decimal;

export const esquemaSalida = z
  .object({
    tipo: z.nativeEnum(TipoSalida),
    clienteId: z.coerce.number().int().positive().nullish(),
    fecha: fechaIso.default(() => hoy()),
    documento: textoOpcional,
    motivo: textoOpcional,
    observaciones: textoOpcional,
    detalles: z
      .array(
        z.object({
          productoId: z.coerce.number().int().positive('Seleccione el producto'),
          cantidad: z.coerce.number().positive('La cantidad debe ser mayor a cero'),
          precioUnitario: z.coerce.number().min(0, 'El precio no puede ser negativo').optional(),
          ivaPorcentaje: z.coerce.number().min(0).max(100).optional(),
        }),
      )
      .min(1, 'Agregue al menos un producto'),
  })
  .superRefine((d, ctx) => {
    if (d.tipo === 'VENTA' && !d.clienteId) ctx.addIssue({ code: 'custom', path: ['clienteId'], message: 'Seleccione el cliente' });
    if (d.tipo !== 'VENTA' && !d.motivo) ctx.addIssue({ code: 'custom', path: ['motivo'], message: 'Indique el motivo' });
  });

/** Módulo de permisos según el tipo de salida */
export const moduloSalida = (tipo: TipoSalida) => (tipo === 'VENTA' ? 'ventas' : 'ajustes');

export const incluirSalida = {
  cliente: { select: { id: true, documento: true, nombre: true } },
  usuario: { select: { id: true, nombre: true } },
  detalles: {
    include: { producto: { select: { id: true, codigo: true, nombre: true, unidad: { select: { codigo: true } } } } },
    orderBy: { id: 'asc' as const },
  },
} satisfies Prisma.SalidaInclude;

const TIPO_MOV = { VENTA: 'VENTA', MERMA: 'MERMA', AJUSTE_NEGATIVO: 'AJUSTE_NEGATIVO' } as const;

export async function crearSalida(ctx: Contexto, datos: z.infer<typeof esquemaSalida>) {
  return prisma.$transaction(async (tx) => {
    const config = await obtenerConfiguracion(tx);
    const ids = datos.detalles.map((d) => d.productoId);
    const productos = await tx.producto.findMany({ where: { id: { in: ids } } });
    const porId = new Map(productos.map((p) => [p.id, p]));
    for (const id of ids) {
      const p = porId.get(id);
      if (!p) throw solicitudInvalida(`El producto ${id} no existe`);
      if (!p.activo) throw solicitudInvalida(`El producto ${p.codigo} está inactivo`);
      if (datos.tipo === 'VENTA' && p.tipo !== 'PRODUCTO_TERMINADO') {
        throw solicitudInvalida(`${p.codigo} es un insumo; solo se venden productos terminados`);
      }
    }
    if (datos.tipo === 'VENTA') {
      const cli = await tx.cliente.findUnique({ where: { id: datos.clienteId! } });
      if (!cli || !cli.activo) throw solicitudInvalida('El cliente no existe o está inactivo');
    }

    const esVenta = datos.tipo === 'VENTA';
    const lineas = datos.detalles.map((d) => {
      const p = porId.get(d.productoId)!;
      const precio = esVenta ? new D(d.precioUnitario ?? p.precioVenta) : new D(0);
      const iva = esVenta && config.ivaHabilitado ? new D(d.ivaPorcentaje ?? p.ivaPorcentaje ?? config.ivaPorDefecto) : new D(0);
      const subtotal = redondear2(precio.times(d.cantidad));
      const valorIva = redondear2(subtotal.times(iva).div(100));
      return {
        productoId: d.productoId,
        cantidad: new D(d.cantidad),
        precioUnitario: precio,
        ivaPorcentaje: iva,
        subtotal,
        valorIva,
        total: subtotal.plus(valorIva),
      };
    });

    const numero = await numeroDocumento(tx, esVenta ? 'VEN' : 'SAL');
    const fecha = aFecha(datos.fecha);
    const salida = await tx.salida.create({
      data: {
        numero,
        tipo: datos.tipo,
        clienteId: esVenta ? datos.clienteId : null,
        fecha,
        documento: datos.documento,
        motivo: datos.motivo,
        observaciones: datos.observaciones,
        subtotal: lineas.reduce((s, l) => s.plus(l.subtotal), new D(0)),
        iva: lineas.reduce((s, l) => s.plus(l.valorIva), new D(0)),
        total: lineas.reduce((s, l) => s.plus(l.total), new D(0)),
        usuarioId: ctx.usuarioId!,
      },
    });

    const resultados = await aplicarMovimientos(
      tx,
      ctx.usuarioId!,
      lineas.map((l) => ({
        productoId: l.productoId,
        sentido: 'SALE',
        cantidad: l.cantidad,
        tipo: TIPO_MOV[datos.tipo],
        fecha,
        referencia: numero,
        descripcion: esVenta ? `Venta ${datos.documento ?? ''}`.trim() : `${datos.tipo === 'MERMA' ? 'Merma' : 'Ajuste'}: ${datos.motivo}`,
        salidaId: salida.id,
      })),
    );

    const conCosto = lineas.map((l, i) => ({ ...l, salidaId: salida.id, costoUnitario: resultados[i].costoUnitario }));
    await tx.salidaDetalle.createMany({ data: conCosto });
    await tx.salida.update({
      where: { id: salida.id },
      data: { costoTotal: redondear2(conCosto.reduce((s, l) => s.plus(l.costoUnitario.times(l.cantidad)), new D(0))) },
    });

    const completa = await tx.salida.findUniqueOrThrow({ where: { id: salida.id }, include: incluirSalida });
    await auditar(ctx, { accion: 'CREAR', entidad: 'Salida', entidadId: salida.id, descripcion: `${numero} ${datos.tipo}`, despues: completa }, tx);
    return completa;
  });
}

export async function anularSalida(ctx: Contexto, id: number, motivo: string) {
  return prisma.$transaction(async (tx) => {
    const salida = await tx.salida.findUnique({ where: { id }, include: { detalles: true } });
    if (!salida) throw noEncontrado('Salida');
    if (salida.estado === 'ANULADA') throw conflicto('La salida ya está anulada');
    await aplicarMovimientos(
      tx,
      ctx.usuarioId!,
      salida.detalles.map((d) => ({
        productoId: d.productoId,
        sentido: 'ENTRA',
        cantidad: d.cantidad,
        tipo: 'ANULACION',
        costoUnitario: d.costoUnitario,
        fecha: aFecha(hoy()),
        referencia: salida.numero,
        descripcion: `Anulación de ${salida.numero}: ${motivo}`,
        salidaId: salida.id,
      })),
    );
    const anulada = await tx.salida.update({
      where: { id },
      data: { estado: 'ANULADA', motivoAnulacion: motivo, anuladaEn: new Date() },
      include: incluirSalida,
    });
    await auditar(ctx, { accion: 'ANULAR', entidad: 'Salida', entidadId: id, descripcion: `${salida.numero}: ${motivo}` }, tx);
    return anulada;
  });
}
