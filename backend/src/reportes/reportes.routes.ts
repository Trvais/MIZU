import { Router, Request } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requierePermiso, tienePermiso } from '../middlewares/auth';
import { prohibido, noEncontrado } from '../lib/errores';
import { auditar, contexto } from '../core/auditoria.service';
import { Reporte } from './tipos';
import { generarExcel } from './excel';
import { generarPdf } from './pdf';
import { filtrosStock, whereStock, filaStock } from '../modules/stock/stock.routes';
import { filtrosEntradas, whereEntradas } from '../modules/entradas/entradas.routes';
import { filtrosSalidas, whereSalidas, tiposVisibles } from '../modules/salidas/salidas.routes';
import { filtrosProduccion, whereProduccion } from '../modules/produccion/produccion.routes';
import { filtrosAuditoria, whereAuditoria } from '../modules/auditoria/auditoria.routes';
import { rangoFechas } from '../lib/utils';
import { obtenerConfiguracion } from '../modules/configuracion/configuracion.routes';

export const reportesRouter = Router();
reportesRouter.use(requierePermiso('reportes', 'ver'));

const LIMITE = 10000;
const ETIQUETAS: Record<string, string> = {
  PRODUCTO_TERMINADO: 'Producto terminado', INSUMO: 'Insumo', COMPRA: 'Compra', AJUSTE_POSITIVO: 'Ajuste (+)',
  VENTA: 'Venta', MERMA: 'Merma', AJUSTE_NEGATIVO: 'Ajuste (-)', CONSUMO_PRODUCCION: 'Consumo producción',
  INGRESO_PRODUCCION: 'Ingreso producción', ANULACION: 'Anulación', ACTIVA: 'Activa', ANULADA: 'Anulada',
  PLANIFICADA: 'Planificada', EN_PROCESO: 'En proceso', FINALIZADA: 'Finalizada', CANCELADA: 'Cancelada',
  ok: 'OK', bajo: 'Bajo', agotado: 'Agotado',
};
const et = (v: string) => ETIQUETAS[v] ?? v;

function rangoTexto(q: { desde?: string; hasta?: string }) {
  if (!q.desde && !q.hasta) return 'Todas las fechas';
  return `Del ${q.desde ?? 'inicio'} al ${q.hasta ?? 'hoy'}`;
}

function exigir(req: Request, ...claves: string[]) {
  if (!claves.some((c) => tienePermiso(req, c))) throw prohibido();
}

/** Cada tipo de reporte arma título, columnas y filas aplicando los mismos filtros que su pantalla */
const generadores: Record<string, (req: Request) => Promise<Reporte>> = {
  async stock(req) {
    exigir(req, 'stock:ver');
    const f = filtrosStock.parse(req.query);
    const productos = await prisma.producto.findMany({
      where: whereStock(f),
      include: { categoria: true, unidad: true, presentacion: true },
      orderBy: [{ tipo: 'asc' }, { nombre: 'asc' }],
      take: LIMITE,
    });
    const filas = productos.map(filaStock).map((p) => ({
      codigo: p.codigo, nombre: p.nombre, tipo: et(p.tipo), categoria: p.categoria?.nombre, presentacion: p.presentacion?.nombre,
      unidad: p.unidad.codigo, stock: p.stockActual, minimo: p.stockMinimo, costo: p.costoPromedio, valor: p.valorInventario,
      estado: et(p.estadoStock),
    }));
    return {
      titulo: 'Existencias de inventario',
      subtitulo: `Corte: ${new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' })}`,
      columnas: [
        { titulo: 'Código', clave: 'codigo' }, { titulo: 'Producto', clave: 'nombre', ancho: 34 },
        { titulo: 'Tipo', clave: 'tipo', ancho: 18 }, { titulo: 'Categoría', clave: 'categoria', ancho: 18 },
        { titulo: 'Presentación', clave: 'presentacion', ancho: 16 }, { titulo: 'Und', clave: 'unidad', ancho: 8 },
        { titulo: 'Stock', clave: 'stock', formato: 'numero' }, { titulo: 'Mínimo', clave: 'minimo', formato: 'numero' },
        { titulo: 'Costo prom.', clave: 'costo', formato: 'dinero' }, { titulo: 'Valor', clave: 'valor', formato: 'dinero', ancho: 16 },
        { titulo: 'Estado', clave: 'estado', ancho: 10 },
      ],
      filas,
      totales: { nombre: 'TOTAL', valor: filas.reduce((s, f) => s + f.valor, 0) },
    };
  },

  async kardex(req) {
    exigir(req, 'stock:ver');
    const q = z.object({ productoId: z.coerce.number().int().positive(), desde: z.string().optional(), hasta: z.string().optional() }).parse(req.query);
    const producto = await prisma.producto.findUnique({ where: { id: q.productoId }, include: { unidad: true } });
    if (!producto) throw noEncontrado('Producto');
    const movs = await prisma.movimientoInventario.findMany({
      where: { productoId: q.productoId, fecha: rangoFechas(q.desde, q.hasta) },
      include: { usuario: { select: { nombre: true } } },
      orderBy: { id: 'asc' },
      take: LIMITE,
    });
    return {
      titulo: `Kardex ${producto.codigo} - ${producto.nombre}`,
      subtitulo: `${rangoTexto(q)} · Unidad: ${producto.unidad.codigo}`,
      columnas: [
        { titulo: 'Fecha', clave: 'fecha', formato: 'fecha' }, { titulo: 'Tipo', clave: 'tipo', ancho: 20 },
        { titulo: 'Referencia', clave: 'referencia', ancho: 16 }, { titulo: 'Detalle', clave: 'descripcion', ancho: 34 },
        { titulo: 'Entrada', clave: 'entrada', formato: 'numero' }, { titulo: 'Salida', clave: 'salida', formato: 'numero' },
        { titulo: 'Saldo', clave: 'saldo', formato: 'numero' }, { titulo: 'Costo unit.', clave: 'costo', formato: 'dinero' },
        { titulo: 'Costo prom.', clave: 'promedio', formato: 'dinero' }, { titulo: 'Usuario', clave: 'usuario', ancho: 20 },
      ],
      filas: movs.map((m) => ({
        fecha: m.fecha, tipo: et(m.tipo), referencia: m.referencia, descripcion: m.descripcion,
        entrada: m.cantidad.gt(0) ? m.cantidad : null, salida: m.cantidad.lt(0) ? m.cantidad.abs() : null,
        saldo: m.saldo, costo: m.costoUnitario, promedio: m.costoPromedio, usuario: m.usuario.nombre,
      })),
    };
  },

  async entradas(req) {
    exigir(req, 'entradas:ver');
    const f = filtrosEntradas.parse(req.query);
    const entradas = await prisma.entrada.findMany({
      where: whereEntradas(f),
      include: { proveedor: true, usuario: true, _count: { select: { detalles: true } } },
      orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
      take: LIMITE,
    });
    const filas = entradas.map((e) => ({
      numero: e.numero, fecha: e.fecha, tipo: et(e.tipo), proveedor: e.proveedor?.razonSocial ?? '', documento: e.documento,
      items: e._count.detalles, total: e.total, estado: et(e.estado), usuario: e.usuario.nombre,
    }));
    return {
      titulo: 'Entradas de inventario',
      subtitulo: rangoTexto(f),
      columnas: [
        { titulo: 'Número', clave: 'numero' }, { titulo: 'Fecha', clave: 'fecha', formato: 'fecha' },
        { titulo: 'Tipo', clave: 'tipo', ancho: 14 }, { titulo: 'Proveedor', clave: 'proveedor', ancho: 32 },
        { titulo: 'Documento', clave: 'documento', ancho: 16 }, { titulo: 'Ítems', clave: 'items', formato: 'numero', ancho: 8 },
        { titulo: 'Total', clave: 'total', formato: 'dinero', ancho: 16 }, { titulo: 'Estado', clave: 'estado', ancho: 10 },
        { titulo: 'Usuario', clave: 'usuario', ancho: 20 },
      ],
      filas,
      totales: { proveedor: 'TOTAL ACTIVAS', total: entradas.filter((e) => e.estado === 'ACTIVA').reduce((s, e) => s + e.total.toNumber(), 0) },
    };
  },

  async salidas(req) {
    exigir(req, 'ventas:ver', 'ajustes:ver');
    const f = filtrosSalidas.parse(req.query);
    const salidas = await prisma.salida.findMany({
      where: whereSalidas(f, tiposVisibles(req)),
      include: { cliente: true, usuario: true },
      orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
      take: LIMITE,
    });
    const activas = salidas.filter((s) => s.estado === 'ACTIVA');
    const suma = (k: 'subtotal' | 'iva' | 'total' | 'costoTotal') => activas.reduce((s, x) => s + x[k].toNumber(), 0);
    return {
      titulo: f.grupo === 'ventas' || f.tipo === 'VENTA' ? 'Ventas y despachos' : f.grupo === 'ajustes' ? 'Mermas y ajustes' : 'Salidas de inventario',
      subtitulo: rangoTexto(f),
      columnas: [
        { titulo: 'Número', clave: 'numero' }, { titulo: 'Fecha', clave: 'fecha', formato: 'fecha' },
        { titulo: 'Tipo', clave: 'tipo', ancho: 12 }, { titulo: 'Cliente / motivo', clave: 'tercero', ancho: 32 },
        { titulo: 'Documento', clave: 'documento', ancho: 14 }, { titulo: 'Subtotal', clave: 'subtotal', formato: 'dinero', ancho: 15 },
        { titulo: 'IVA', clave: 'iva', formato: 'dinero', ancho: 13 }, { titulo: 'Total', clave: 'total', formato: 'dinero', ancho: 15 },
        { titulo: 'Costo', clave: 'costoTotal', formato: 'dinero', ancho: 15 }, { titulo: 'Estado', clave: 'estado', ancho: 10 },
      ],
      filas: salidas.map((s) => ({
        numero: s.numero, fecha: s.fecha, tipo: et(s.tipo), tercero: s.cliente?.nombre ?? s.motivo, documento: s.documento,
        subtotal: s.subtotal, iva: s.iva, total: s.total, costoTotal: s.costoTotal, estado: et(s.estado),
      })),
      totales: { tercero: 'TOTAL ACTIVAS', subtotal: suma('subtotal'), iva: suma('iva'), total: suma('total'), costoTotal: suma('costoTotal') },
    };
  },

  async produccion(req) {
    exigir(req, 'produccion:ver');
    const f = filtrosProduccion.parse(req.query);
    const ordenes = await prisma.ordenProduccion.findMany({
      where: whereProduccion(f),
      include: { producto: { include: { presentacion: true } }, usuario: true },
      orderBy: [{ fechaPlanificada: 'asc' }, { id: 'asc' }],
      take: LIMITE,
    });
    return {
      titulo: 'Órdenes de producción',
      subtitulo: rangoTexto(f),
      columnas: [
        { titulo: 'Lote', clave: 'lote', ancho: 16 }, { titulo: 'Fecha plan.', clave: 'fecha', formato: 'fecha' },
        { titulo: 'Producto', clave: 'producto', ancho: 30 }, { titulo: 'Presentación', clave: 'presentacion', ancho: 16 },
        { titulo: 'Planificado', clave: 'planificada', formato: 'numero' }, { titulo: 'Producido', clave: 'producida', formato: 'numero' },
        { titulo: 'Fecha prod.', clave: 'fechaProduccion', formato: 'fecha' }, { titulo: 'Costo total', clave: 'costo', formato: 'dinero', ancho: 15 },
        { titulo: 'Costo unit.', clave: 'costoUnit', formato: 'dinero' }, { titulo: 'Estado', clave: 'estado', ancho: 12 },
      ],
      filas: ordenes.map((o) => ({
        lote: o.lote, fecha: o.fechaPlanificada, producto: o.producto.nombre, presentacion: o.producto.presentacion?.nombre,
        planificada: o.cantidadPlanificada, producida: o.cantidadProducida, fechaProduccion: o.fechaProduccion,
        costo: o.costoTotal, costoUnit: o.costoUnitario, estado: et(o.estado),
      })),
      totales: {
        producto: 'TOTAL FINALIZADAS',
        producida: ordenes.filter((o) => o.estado === 'FINALIZADA').reduce((s, o) => s + (o.cantidadProducida?.toNumber() ?? 0), 0),
        costo: ordenes.filter((o) => o.estado === 'FINALIZADA').reduce((s, o) => s + o.costoTotal.toNumber(), 0),
      },
    };
  },

  async clientes(req) {
    exigir(req, 'clientes:ver');
    const clientes = await prisma.cliente.findMany({ orderBy: { nombre: 'asc' }, take: LIMITE });
    return {
      titulo: 'Clientes',
      columnas: [
        { titulo: 'Tipo doc.', clave: 'tipoDocumento', ancho: 9 }, { titulo: 'Documento', clave: 'documento', ancho: 16 },
        { titulo: 'Nombre', clave: 'nombre', ancho: 32 }, { titulo: 'Contacto', clave: 'contacto', ancho: 22 },
        { titulo: 'Teléfono', clave: 'telefono', ancho: 15 }, { titulo: 'Correo', clave: 'email', ancho: 26 },
        { titulo: 'Ciudad', clave: 'ciudad', ancho: 16 }, { titulo: 'Activo', clave: 'activo', ancho: 8 },
      ],
      filas: clientes.map((c) => ({ ...c, activo: c.activo ? 'Sí' : 'No' })),
    };
  },

  async proveedores(req) {
    exigir(req, 'proveedores:ver');
    const proveedores = await prisma.proveedor.findMany({ orderBy: { razonSocial: 'asc' }, take: LIMITE });
    return {
      titulo: 'Proveedores',
      columnas: [
        { titulo: 'NIT / Documento', clave: 'documento', ancho: 16 }, { titulo: 'Razón social', clave: 'razonSocial', ancho: 32 },
        { titulo: 'Contacto', clave: 'contacto', ancho: 22 }, { titulo: 'Teléfono', clave: 'telefono', ancho: 15 },
        { titulo: 'Correo', clave: 'email', ancho: 26 }, { titulo: 'Ciudad', clave: 'ciudad', ancho: 16 },
        { titulo: 'Activo', clave: 'activo', ancho: 8 },
      ],
      filas: proveedores.map((p) => ({ ...p, activo: p.activo ? 'Sí' : 'No' })),
    };
  },

  async auditoria(req) {
    exigir(req, 'auditoria:ver');
    const f = filtrosAuditoria.parse(req.query);
    const registros = await prisma.auditoria.findMany({
      where: whereAuditoria(f),
      include: { usuario: true },
      orderBy: { id: 'desc' },
      take: LIMITE,
    });
    return {
      titulo: 'Auditoría',
      subtitulo: rangoTexto(f),
      columnas: [
        { titulo: 'Fecha y hora', clave: 'fecha', formato: 'fechaHora', ancho: 20 }, { titulo: 'Usuario', clave: 'usuario', ancho: 22 },
        { titulo: 'Acción', clave: 'accion', ancho: 16 }, { titulo: 'Entidad', clave: 'entidad', ancho: 16 },
        { titulo: 'ID', clave: 'entidadId', ancho: 8 }, { titulo: 'Descripción', clave: 'descripcion', ancho: 50 },
        { titulo: 'IP', clave: 'ip', ancho: 15 },
      ],
      filas: registros.map((a) => ({
        fecha: a.createdAt, usuario: a.usuario?.nombre ?? '-', accion: a.accion, entidad: a.entidad,
        entidadId: a.entidadId, descripcion: a.descripcion, ip: a.ip,
      })),
    };
  },
};

reportesRouter.get('/:tipo', async (req, res) => {
  const tipo = req.params.tipo as string;
  const generador = generadores[tipo];
  if (!generador) throw noEncontrado('Reporte');
  const formato = z.enum(['xlsx', 'pdf']).default('xlsx').parse(req.query.formato);
  const reporte = await generador(req);
  reporte.empresa = (await obtenerConfiguracion()).nombreEmpresa;

  const archivo = `mizu-${tipo}-${new Date().toISOString().slice(0, 10)}.${formato}`;
  const buffer = formato === 'xlsx' ? await generarExcel(reporte) : await generarPdf(reporte);
  await auditar(contexto(req), { accion: 'EXPORTAR', entidad: 'Reporte', entidadId: tipo, descripcion: `${reporte.titulo} (${formato.toUpperCase()}, ${reporte.filas.length} filas)` });

  res.setHeader(
    'Content-Type',
    formato === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf',
  );
  res.setHeader('Content-Disposition', `attachment; filename="${archivo}"`);
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
  res.send(buffer);
});
