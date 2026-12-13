import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { requierePermiso } from '../../middlewares/auth';
import { fechaIso, hoy } from '../../lib/utils';
import { filaStock } from '../stock/stock.routes';

export const dashboardRouter = Router();

function restarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

/** Lista completa de periodos del rango para que las gráficas no tengan huecos */
function periodos(desde: string, hasta: string, agrupar: 'dia' | 'mes'): string[] {
  const res: string[] = [];
  const d = new Date(`${desde}T00:00:00Z`);
  const fin = new Date(`${hasta}T00:00:00Z`);
  if (agrupar === 'mes') d.setUTCDate(1);
  while (d <= fin && res.length < 1000) {
    res.push(agrupar === 'mes' ? d.toISOString().slice(0, 7) : d.toISOString().slice(0, 10));
    if (agrupar === 'mes') d.setUTCMonth(d.getUTCMonth() + 1);
    else d.setUTCDate(d.getUTCDate() + 1);
  }
  return res;
}

const filtros = z
  .object({
    desde: fechaIso.optional(),
    hasta: fechaIso.optional(),
    agrupar: z.enum(['dia', 'mes']).optional(),
  })
  .transform((f) => {
    const hasta = f.hasta ?? hoy();
    const desde = f.desde ?? restarDias(hasta, 29);
    const dias = (new Date(hasta).getTime() - new Date(desde).getTime()) / 86400000;
    return { desde, hasta, agrupar: f.agrupar ?? (dias > 92 ? 'mes' : 'dia') } as const;
  });

type Fila = Record<string, unknown>;

dashboardRouter.get('/', requierePermiso('dashboard', 'ver'), async (req, res) => {
  const { desde, hasta, agrupar } = filtros.parse(req.query);
  const fmt = agrupar === 'mes' ? 'YYYY-MM' : 'YYYY-MM-DD';
  const rango = (col: string) => Prisma.sql`${Prisma.raw(col)} BETWEEN ${desde}::date AND ${hasta}::date`;

  const [produccion, ventas, entradas, salidasCosto, topClientes, topProductos, kpiMermas, enProceso, alertas, inventario] =
    await Promise.all([
      prisma.$queryRaw<{ periodo: string; presentacion: string; cantidad: number }[]>`
        SELECT to_char(o."fechaProduccion", ${fmt}) AS periodo,
               COALESCE(pr."nombre", 'Sin presentación') AS presentacion,
               SUM(o."cantidadProducida")::float AS cantidad
        FROM "ordenes_produccion" o
        JOIN "productos" p ON p."id" = o."productoId"
        LEFT JOIN "presentaciones" pr ON pr."id" = p."presentacionId"
        WHERE o."estado" = 'FINALIZADA' AND ${rango('o."fechaProduccion"')}
        GROUP BY 1, 2 ORDER BY 1`,
      prisma.$queryRaw<{ periodo: string; total: number; subtotal: number; documentos: number }[]>`
        SELECT to_char(s."fecha", ${fmt}) AS periodo, SUM(s."total")::float AS total,
               SUM(s."subtotal")::float AS subtotal, COUNT(*)::int AS documentos
        FROM "salidas" s
        WHERE s."tipo" = 'VENTA' AND s."estado" = 'ACTIVA' AND ${rango('s."fecha"')}
        GROUP BY 1 ORDER BY 1`,
      prisma.$queryRaw<{ periodo: string; total: number }[]>`
        SELECT to_char(e."fecha", ${fmt}) AS periodo, SUM(e."total")::float AS total
        FROM "entradas" e
        WHERE e."estado" = 'ACTIVA' AND ${rango('e."fecha"')}
        GROUP BY 1 ORDER BY 1`,
      prisma.$queryRaw<{ periodo: string; total: number }[]>`
        SELECT to_char(s."fecha", ${fmt}) AS periodo, SUM(s."costoTotal")::float AS total
        FROM "salidas" s
        WHERE s."estado" = 'ACTIVA' AND ${rango('s."fecha"')}
        GROUP BY 1 ORDER BY 1`,
      prisma.$queryRaw<{ clienteId: number; nombre: string; total: number; compras: number }[]>`
        SELECT c."id" AS "clienteId", c."nombre", SUM(s."total")::float AS total, COUNT(*)::int AS compras
        FROM "salidas" s JOIN "clientes" c ON c."id" = s."clienteId"
        WHERE s."tipo" = 'VENTA' AND s."estado" = 'ACTIVA' AND ${rango('s."fecha"')}
        GROUP BY c."id", c."nombre" ORDER BY total DESC LIMIT 10`,
      prisma.$queryRaw<{ productoId: number; nombre: string; cantidad: number; total: number }[]>`
        SELECT p."id" AS "productoId", p."nombre", SUM(d."cantidad")::float AS cantidad, SUM(d."total")::float AS total
        FROM "salidas_detalle" d
        JOIN "salidas" s ON s."id" = d."salidaId"
        JOIN "productos" p ON p."id" = d."productoId"
        WHERE s."tipo" = 'VENTA' AND s."estado" = 'ACTIVA' AND ${rango('s."fecha"')}
        GROUP BY p."id", p."nombre" ORDER BY cantidad DESC LIMIT 10`,
      prisma.$queryRaw<{ total: number | null }[]>`
        SELECT SUM(s."costoTotal")::float AS total FROM "salidas" s
        WHERE s."tipo" = 'MERMA' AND s."estado" = 'ACTIVA' AND ${rango('s."fecha"')}`,
      prisma.ordenProduccion.count({ where: { estado: { in: ['PLANIFICADA', 'EN_PROCESO'] } } }),
      prisma.producto.findMany({
        where: { activo: true, stockActual: { lte: prisma.producto.fields.stockMinimo } },
        include: { unidad: { select: { codigo: true } }, presentacion: { select: { nombre: true } } },
        orderBy: { stockActual: 'asc' },
      }),
      prisma.$queryRaw<{ valor: number | null }[]>`
        SELECT SUM("stockActual" * "costoPromedio")::float AS valor FROM "productos" WHERE "activo" = true`,
    ]);

  const lista = periodos(desde, hasta, agrupar);
  const presentaciones = [...new Set(produccion.map((p) => p.presentacion))].sort();

  const produccionPorPeriodo = lista.map((periodo) => {
    const fila: Fila = { periodo };
    for (const pr of presentaciones) fila[pr] = 0;
    for (const p of produccion.filter((x) => x.periodo === periodo)) fila[p.presentacion] = p.cantidad;
    return fila;
  });
  const produccionPorPresentacion = presentaciones.map((nombre) => ({
    nombre,
    cantidad: produccion.filter((p) => p.presentacion === nombre).reduce((s, p) => s + p.cantidad, 0),
  }));
  const ventasPorPeriodo = lista.map((periodo) => {
    const v = ventas.find((x) => x.periodo === periodo);
    return { periodo, total: v?.total ?? 0, subtotal: v?.subtotal ?? 0, documentos: v?.documentos ?? 0 };
  });
  const entradasVsSalidas = lista.map((periodo) => ({
    periodo,
    entradas: entradas.find((x) => x.periodo === periodo)?.total ?? 0,
    salidas: salidasCosto.find((x) => x.periodo === periodo)?.total ?? 0,
  }));

  res.json({
    filtros: { desde, hasta, agrupar },
    kpis: {
      produccionUnidades: produccion.reduce((s, p) => s + p.cantidad, 0),
      ventasTotal: ventas.reduce((s, v) => s + v.total, 0),
      ventasDocumentos: ventas.reduce((s, v) => s + v.documentos, 0),
      comprasTotal: entradas.reduce((s, e) => s + e.total, 0),
      mermasCosto: kpiMermas[0]?.total ?? 0,
      ordenesAbiertas: enProceso,
      alertasStock: alertas.length,
      valorInventario: inventario[0]?.valor ?? 0,
    },
    presentaciones,
    produccionPorPeriodo,
    produccionPorPresentacion,
    ventasPorPeriodo,
    entradasVsSalidas,
    topClientes,
    topProductos,
    stockBajo: alertas.slice(0, 15).map(filaStock),
  });
});
