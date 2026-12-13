import { Prisma, TipoMovimiento } from '@prisma/client';
import { Tx } from '../lib/prisma';
import { AppError } from '../lib/errores';

/**
 * Núcleo transaccional del inventario.
 *
 * TODO movimiento de stock pasa por aplicarMovimientos(), que siempre se llama
 * dentro de una transacción (prisma.$transaction):
 *   1. Bloquea las filas de los productos involucrados (SELECT ... FOR UPDATE, en
 *      orden de id para evitar interbloqueos).
 *   2. Simula los movimientos en orden y verifica que ningún saldo quede negativo.
 *      Si falta stock, lanza 409 con el detalle y la transacción completa se revierte.
 *   3. Actualiza existencias y costo promedio ponderado, y registra el kardex.
 * Además, la base de datos tiene CHECK (stockActual >= 0) como última defensa.
 */

const D = Prisma.Decimal;
type Dec = Prisma.Decimal;

export interface Movimiento {
  productoId: number;
  sentido: 'ENTRA' | 'SALE';
  cantidad: Prisma.Decimal.Value;
  tipo: TipoMovimiento;
  /** ENTRA: costo unitario del ingreso. SALE con revertirCosto: costo a retirar del promedio. */
  costoUnitario?: Prisma.Decimal.Value;
  /** En anulaciones de ingresos: recalcula el promedio retirando el costo original */
  revertirCosto?: boolean;
  fecha: Date;
  referencia: string;
  descripcion?: string;
  entradaId?: number;
  salidaId?: number;
  ordenProduccionId?: number;
}

export interface ResultadoMovimiento {
  productoId: number;
  costoUnitario: Dec;
  saldo: Dec;
}

export interface Faltante {
  productoId: number;
  codigo: string;
  nombre: string;
  disponible: number;
  requerido: number;
}

export async function bloquearProductos(tx: Tx, ids: number[]) {
  const unicos = [...new Set(ids)].sort((a, b) => a - b);
  if (!unicos.length) return;
  await tx.$queryRaw`SELECT "id" FROM "productos" WHERE "id" IN (${Prisma.join(unicos)}) ORDER BY "id" FOR UPDATE`;
}

export async function aplicarMovimientos(tx: Tx, usuarioId: number, movimientos: Movimiento[]): Promise<ResultadoMovimiento[]> {
  if (!movimientos.length) return [];
  const ids = movimientos.map((m) => m.productoId);
  await bloquearProductos(tx, ids);

  const productos = await tx.producto.findMany({ where: { id: { in: [...new Set(ids)] } } });
  const estado = new Map(
    productos.map((p) => [p.id, { producto: p, stock: new D(p.stockActual), costo: new D(p.costoPromedio), cambiado: false }]),
  );

  const faltantes = new Map<number, Faltante>();
  const resultados: ResultadoMovimiento[] = [];
  const kardex: Prisma.MovimientoInventarioCreateManyInput[] = [];

  for (const m of movimientos) {
    const e = estado.get(m.productoId);
    if (!e) throw new AppError(404, `Producto ${m.productoId} no encontrado`, 'NO_ENCONTRADO');
    const q = new D(m.cantidad);
    if (q.lte(0)) throw new AppError(400, 'Las cantidades deben ser mayores a cero', 'CANTIDAD_INVALIDA');

    let costoMov: Dec;
    if (m.sentido === 'ENTRA') {
      costoMov = new D(m.costoUnitario ?? e.costo);
      const nuevoStock = e.stock.plus(q);
      e.costo = nuevoStock.gt(0) ? e.stock.times(e.costo).plus(q.times(costoMov)).div(nuevoStock) : costoMov;
      e.stock = nuevoStock;
    } else {
      if (e.stock.lt(q)) {
        const f = faltantes.get(m.productoId);
        if (f) f.requerido += q.toNumber();
        else {
          faltantes.set(m.productoId, {
            productoId: m.productoId,
            codigo: e.producto.codigo,
            nombre: e.producto.nombre,
            disponible: e.stock.toNumber(),
            requerido: q.toNumber(),
          });
        }
        continue;
      }
      costoMov = m.revertirCosto && m.costoUnitario !== undefined ? new D(m.costoUnitario) : e.costo;
      const nuevoStock = e.stock.minus(q);
      if (m.revertirCosto && nuevoStock.gt(0)) {
        const valor = e.stock.times(e.costo).minus(q.times(costoMov));
        e.costo = valor.gt(0) ? valor.div(nuevoStock) : new D(0);
      }
      e.stock = nuevoStock;
    }
    e.costo = e.costo.toDecimalPlaces(4);
    e.cambiado = true;
    resultados.push({ productoId: m.productoId, costoUnitario: costoMov.toDecimalPlaces(4), saldo: e.stock });
    kardex.push({
      productoId: m.productoId,
      fecha: m.fecha,
      tipo: m.tipo,
      cantidad: m.sentido === 'ENTRA' ? q : q.neg(),
      saldo: e.stock,
      costoUnitario: costoMov.toDecimalPlaces(4),
      costoPromedio: e.costo,
      referencia: m.referencia,
      descripcion: m.descripcion,
      entradaId: m.entradaId,
      salidaId: m.salidaId,
      ordenProduccionId: m.ordenProduccionId,
      usuarioId,
    });
  }

  if (faltantes.size) {
    const lista = [...faltantes.values()];
    throw new AppError(
      409,
      'Stock insuficiente: ' +
        lista.map((f) => `${f.codigo} ${f.nombre} (disponible ${f.disponible}, requerido ${f.requerido})`).join('; '),
      'STOCK_INSUFICIENTE',
      lista,
    );
  }

  for (const e of estado.values()) {
    if (!e.cambiado) continue;
    await tx.producto.update({ where: { id: e.producto.id }, data: { stockActual: e.stock, costoPromedio: e.costo } });
  }
  await tx.movimientoInventario.createMany({ data: kardex });
  return resultados;
}

export const redondear2 = (v: Prisma.Decimal.Value) => new D(v).toDecimalPlaces(2);
export const redondear3 = (v: Prisma.Decimal.Value) => new D(v).toDecimalPlaces(3);
