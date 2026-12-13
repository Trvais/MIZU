import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { crearEntrada } from '../src/modules/entradas/entradas.service';
import { anularSalida, crearSalida } from '../src/modules/salidas/salidas.service';
import { crearOrden, finalizarOrden, iniciarOrden } from '../src/modules/produccion/produccion.service';
import { Contexto } from '../src/core/auditoria.service';
import { hoy } from '../src/lib/utils';

/**
 * Datos de ejemplo: insumos, productos terminados con receta, proveedores,
 * clientes, usuarios por rol y ~60 días de operación generados con los mismos
 * servicios transaccionales que usa la API (kardex y costos consistentes).
 */

// Generador pseudoaleatorio determinístico (mismos datos en cada instalación)
function aleatorio(semilla: number) {
  return () => {
    semilla |= 0;
    semilla = (semilla + 0x6d2b79f5) | 0;
    let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export async function seedDemo(prisma: PrismaClient) {
  if ((await prisma.producto.count()) > 0) {
    console.log('  Ya existen productos; se omiten los datos de ejemplo.');
    return;
  }
  const rnd = aleatorio(20261213);
  const entre = (a: number, b: number) => Math.floor(a + rnd() * (b - a + 1));
  const elegir = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];

  const admin = await prisma.usuario.findUniqueOrThrow({ where: { email: 'admin@mizu.local' } });
  const ctx: Contexto = { usuarioId: admin.id, ip: '127.0.0.1', userAgent: 'seed' };

  // --- Usuarios de ejemplo por rol --------------------------------------------
  const roles = await prisma.rol.findMany();
  const rolId = (n: string) => roles.find((r) => r.nombre === n)!.id;
  const clave = await bcrypt.hash('Mizu1234*', 10);
  for (const [nombre, email, rol] of [
    ['Laura Producción', 'produccion@mizu.local', 'Producción'],
    ['Carlos Bodega', 'bodega@mizu.local', 'Bodega'],
    ['Andrea Ventas', 'ventas@mizu.local', 'Ventas'],
  ]) {
    await prisma.usuario.upsert({
      where: { email },
      create: { nombre, email, passwordHash: clave, rolId: rolId(rol), debeCambiarPassword: true },
      update: {},
    });
  }

  // --- Catálogo ------------------------------------------------------------------
  const unidad = async (c: string) => (await prisma.unidad.findUniqueOrThrow({ where: { codigo: c } })).id;
  const categoria = async (n: string) => (await prisma.categoria.findUniqueOrThrow({ where: { nombre: n } })).id;
  const presentacion = async (n: string) => (await prisma.presentacion.findUniqueOrThrow({ where: { nombre: n } })).id;

  const insumos = [
    { codigo: 'PRE-600', nombre: 'Preforma PET 600 ml (18 g)', cat: 'Preformas', und: 'UND', min: 6000, costo: 180 },
    { codigo: 'PRE-1500', nombre: 'Preforma PET 1.5 L (32 g)', cat: 'Preformas', und: 'UND', min: 3000, costo: 290 },
    { codigo: 'GAR-20', nombre: 'Garrafón PET 20 L', cat: 'Garrafones', und: 'UND', min: 150, costo: 9500 },
    { codigo: 'TAP-28', nombre: 'Tapa rosca 28 mm', cat: 'Tapas', und: 'UND', min: 9000, costo: 45 },
    { codigo: 'TAP-55', nombre: 'Tapa garrafón 55 mm', cat: 'Tapas', und: 'UND', min: 400, costo: 650 },
    { codigo: 'ETQ-600', nombre: 'Etiqueta botella 600 ml', cat: 'Etiquetas', und: 'UND', min: 6000, costo: 35 },
    { codigo: 'ETQ-1500', nombre: 'Etiqueta botella 1.5 L', cat: 'Etiquetas', und: 'UND', min: 3000, costo: 48 },
    { codigo: 'ETQ-GAR', nombre: 'Etiqueta garrafón 20 L', cat: 'Etiquetas', und: 'UND', min: 400, costo: 120 },
    { codigo: 'SEL-GAR', nombre: 'Sello termoencogible garrafón', cat: 'Otros insumos', und: 'UND', min: 400, costo: 60 },
    { codigo: 'TER-KG', nombre: 'Película termoencogible', cat: 'Termoencogible', und: 'KG', min: 60, costo: 9800 },
  ];
  const id: Record<string, number> = {};
  for (const i of insumos) {
    const p = await prisma.producto.create({
      data: {
        codigo: i.codigo, nombre: i.nombre, tipo: 'INSUMO', categoriaId: await categoria(i.cat), unidadId: await unidad(i.und),
        stockMinimo: i.min, costoPromedio: i.costo,
      },
    });
    id[i.codigo] = p.id;
  }

  const terminados = [
    {
      codigo: 'AG-600-P24', nombre: 'Agua MIZU 600 ml - paca x24', pres: 'Botella 600 ml', und: 'PACA', min: 150, precio: 18000,
      receta: { 'PRE-600': 24, 'TAP-28': 24, 'ETQ-600': 24, 'TER-KG': 0.045 },
    },
    {
      codigo: 'AG-1500-P12', nombre: 'Agua MIZU 1.5 L - paca x12', pres: 'Botella 1.5 L', und: 'PACA', min: 80, precio: 21000,
      receta: { 'PRE-1500': 12, 'TAP-28': 12, 'ETQ-1500': 12, 'TER-KG': 0.06 },
    },
    {
      codigo: 'AG-GAR-20', nombre: 'Agua MIZU garrafón 20 L', pres: 'Garrafón 20 L', und: 'UND', min: 60, precio: 14000,
      receta: { 'GAR-20': 1, 'TAP-55': 1, 'ETQ-GAR': 1, 'SEL-GAR': 1 },
    },
  ];
  for (const t of terminados) {
    const p = await prisma.producto.create({
      data: {
        codigo: t.codigo, nombre: t.nombre, tipo: 'PRODUCTO_TERMINADO', categoriaId: await categoria('Agua embotellada'),
        unidadId: await unidad(t.und), presentacionId: await presentacion(t.pres), stockMinimo: t.min, precioVenta: t.precio,
        receta: { create: { items: { create: Object.entries(t.receta).map(([c, cantidad]) => ({ insumoId: id[c], cantidad })) } } },
      },
    });
    id[t.codigo] = p.id;
  }

  // --- Terceros ------------------------------------------------------------------
  const proveedores = await Promise.all(
    [
      { documento: '900456789-1', razonSocial: 'Envases Plásticos de Colombia S.A.S.', contacto: 'Jorge Ramírez', telefono: '601 745 2200', email: 'ventas@envasesplasticos.co', ciudad: 'Bogotá D.C.' },
      { documento: '800321654-3', razonSocial: 'Tapas y Sellos Andinos Ltda.', contacto: 'María Gómez', telefono: '604 322 1188', email: 'pedidos@tapasandinas.co', ciudad: 'Medellín' },
      { documento: '901112233-5', razonSocial: 'Etiquetas Gráficas del Valle S.A.S.', contacto: 'Luis Herrera', telefono: '602 488 9090', email: 'comercial@etiquetasvalle.co', ciudad: 'Cali' },
      { documento: '860998877-2', razonSocial: 'Empaques Flexibles S.A.', contacto: 'Paola Rincón', telefono: '601 600 4545', email: 'info@empaquesflexibles.co', ciudad: 'Funza' },
    ].map((d) => prisma.proveedor.create({ data: d })),
  );
  const proveedorDe: Record<string, number> = {
    'PRE-600': proveedores[0].id, 'PRE-1500': proveedores[0].id, 'GAR-20': proveedores[0].id,
    'TAP-28': proveedores[1].id, 'TAP-55': proveedores[1].id,
    'ETQ-600': proveedores[2].id, 'ETQ-1500': proveedores[2].id, 'ETQ-GAR': proveedores[2].id,
    'SEL-GAR': proveedores[3].id, 'TER-KG': proveedores[3].id,
  };

  const clientes = await Promise.all(
    [
      { tipoDocumento: 'NIT', documento: '900111222-3', nombre: 'Supermercado La Economía S.A.S.', contacto: 'Ricardo Peña', telefono: '310 555 1020', ciudad: 'Bogotá D.C.' },
      { tipoDocumento: 'NIT', documento: '901234567-8', nombre: 'Distribuidora El Oasis S.A.S.', contacto: 'Sandra Díaz', telefono: '315 222 3344', ciudad: 'Soacha' },
      { tipoDocumento: 'CC', documento: '79456123', nombre: 'Tienda Don Pedro', contacto: 'Pedro Castillo', telefono: '311 678 9900', ciudad: 'Bogotá D.C.' },
      { tipoDocumento: 'NIT', documento: '830765432-1', nombre: 'Hotel Los Andes', contacto: 'Claudia Mora', telefono: '601 333 8080', ciudad: 'Chía' },
      { tipoDocumento: 'NIT', documento: '901876543-2', nombre: 'Gimnasio Vital Fit S.A.S.', contacto: 'Andrés León', telefono: '320 444 5566', ciudad: 'Bogotá D.C.' },
      { tipoDocumento: 'NIT', documento: '860555444-9', nombre: 'Colegio San José', contacto: 'Hna. Beatriz Ruiz', telefono: '601 222 7070', ciudad: 'Zipaquirá' },
      { tipoDocumento: 'CC', documento: '52987654', nombre: 'Minimercado Santa Fe', contacto: 'Gloria Vargas', telefono: '312 999 1122', ciudad: 'Bogotá D.C.' },
      { tipoDocumento: 'NIT', documento: '900765765-0', nombre: 'Droguería Salud Total', contacto: 'Felipe Ortiz', telefono: '318 765 4321', ciudad: 'Cajicá' },
    ].map((d) => prisma.cliente.create({ data: d })),
  );
  const pesoCliente = [5, 4, 2, 3, 2, 2, 1, 1]; // los primeros compran más
  const clienteAleatorio = () => {
    const total = pesoCliente.reduce((s, x) => s + x, 0);
    let r = rnd() * total;
    for (let i = 0; i < clientes.length; i++) {
      r -= pesoCliente[i];
      if (r <= 0) return clientes[i];
    }
    return clientes[0];
  };

  // --- Operación de los últimos 60 días ------------------------------------------
  const finRango = hoy();
  const inicio = sumarDias(finRango, -60);
  const costoBase = Object.fromEntries(insumos.map((i) => [i.codigo, i.costo]));
  let factura = 4500;

  const comprar = async (fecha: string, cantidades: Record<string, number>) => {
    const porProveedor = new Map<number, { productoId: number; cantidad: number; costoUnitario: number }[]>();
    for (const [codigo, cantidad] of Object.entries(cantidades)) {
      const prov = proveedorDe[codigo];
      const variacion = 1 + (rnd() - 0.5) * 0.08; // ±4 % en el precio de compra
      const lista = porProveedor.get(prov) ?? [];
      lista.push({ productoId: id[codigo], cantidad, costoUnitario: Math.round(costoBase[codigo] * variacion * 100) / 100 });
      porProveedor.set(prov, lista);
    }
    for (const [proveedorId, detalles] of porProveedor) {
      await crearEntrada(ctx, { tipo: 'COMPRA', proveedorId, fecha, documento: `FE-${factura++}`, motivo: null, observaciones: null, detalles });
    }
  };

  // Compra inicial
  await comprar(inicio, {
    'PRE-600': 60000, 'PRE-1500': 24000, 'GAR-20': 1200, 'TAP-28': 90000, 'TAP-55': 1500,
    'ETQ-600': 60000, 'ETQ-1500': 24000, 'ETQ-GAR': 1500, 'SEL-GAR': 1500, 'TER-KG': 250,
  });

  const lotes = { 'AG-600-P24': [70, 140], 'AG-1500-P12': [30, 70], 'AG-GAR-20': [40, 90] } as const;
  const ventasHechas: number[] = [];

  for (let dia = 1; dia <= 60; dia++) {
    const fecha = sumarDias(inicio, dia);
    const diaSemana = new Date(`${fecha}T12:00:00Z`).getUTCDay();
    if (diaSemana === 0) continue; // domingo no se opera

    // Reposición de insumos cuando bajan del doble del mínimo
    const stock = await prisma.producto.findMany({ where: { tipo: 'INSUMO' } });
    const pedido: Record<string, number> = {};
    for (const p of stock) {
      if (p.stockActual.toNumber() < p.stockMinimo.toNumber() * 2.2 && dia < 52) {
        pedido[p.codigo] = Math.ceil(p.stockMinimo.toNumber() * 5);
      }
    }
    if (Object.keys(pedido).length) await comprar(fecha, pedido);

    // Producción del día (la garrafa todos los días, las pacas en días alternos)
    for (const [codigo, [min, max]] of Object.entries(lotes)) {
      if (codigo === 'AG-1500-P12' && dia % 2 === 0) continue;
      const cantidad = entre(min, max);
      try {
        const orden = await crearOrden(ctx, { productoId: id[codigo], cantidadPlanificada: cantidad, fechaPlanificada: fecha, observaciones: null });
        await iniciarOrden(ctx, orden.id, { fecha });
        const producido = rnd() < 0.3 ? cantidad - entre(1, 4) : cantidad;
        await finalizarOrden(ctx, orden.id, { cantidadProducida: producido, fechaProduccion: fecha, observaciones: null });
      } catch {
        // Sin insumos suficientes ese día: se omite el lote
      }
    }

    // Ventas del día
    const nVentas = entre(2, 5);
    for (let v = 0; v < nVentas; v++) {
      const terminadosStock = await prisma.producto.findMany({ where: { tipo: 'PRODUCTO_TERMINADO' } });
      const detalles = terminadosStock
        .filter(() => rnd() < 0.65)
        .map((p) => ({ productoId: p.id, cantidad: Math.min(entre(5, 40), Math.floor(p.stockActual.toNumber() * 0.35)) }))
        .filter((d) => d.cantidad > 0);
      if (!detalles.length) continue;
      const venta = await crearSalida(ctx, {
        tipo: 'VENTA', clienteId: clienteAleatorio().id, fecha, documento: `FV-${10000 + ventasHechas.length}`,
        motivo: null, observaciones: null, detalles,
      });
      ventasHechas.push(venta.id);
    }

    // Una merma semanal
    if (diaSemana === 5) {
      const codigo = elegir(['AG-600-P24', 'AG-1500-P12', 'AG-GAR-20', 'ETQ-600', 'PRE-600']);
      const p = await prisma.producto.findUniqueOrThrow({ where: { id: id[codigo] } });
      const cantidad = codigo.startsWith('AG') ? entre(1, 4) : entre(20, 80);
      if (p.stockActual.toNumber() > cantidad) {
        await crearSalida(ctx, {
          tipo: 'MERMA', clienteId: null, fecha, documento: null, observaciones: null,
          motivo: elegir(['Producto averiado en bodega', 'Botellas defectuosas en soplado', 'Daño en transporte', 'Etiquetas mal impresas']),
          detalles: [{ productoId: p.id, cantidad }],
        });
      }
    }
  }

  // Una venta anulada para mostrar el flujo de anulación
  if (ventasHechas.length > 5) {
    await anularSalida(ctx, ventasHechas[ventasHechas.length - 5], 'Pedido devuelto por el cliente');
  }

  // Órdenes abiertas para hoy
  const planificada = await crearOrden(ctx, { productoId: id['AG-600-P24'], cantidadPlanificada: 120, fechaPlanificada: finRango, observaciones: 'Turno de la tarde' });
  const enProceso = await crearOrden(ctx, { productoId: id['AG-GAR-20'], cantidadPlanificada: 50, fechaPlanificada: finRango, observaciones: null });
  try {
    await iniciarOrden(ctx, enProceso.id, { fecha: finRango });
  } catch {
    /* sin insumos: queda planificada */
  }
  console.log(`  Orden planificada ${planificada.lote} y orden en proceso ${enProceso.lote}`);
  console.log(`  ${await prisma.entrada.count()} entradas, ${await prisma.salida.count()} salidas, ${await prisma.ordenProduccion.count()} órdenes de producción`);
}
