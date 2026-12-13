import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, auth, comprar, crearCliente, crearProducto, loginAdmin, stockDe } from './helpers';
import { prisma } from '../src/lib/prisma';

describe('Movimientos de inventario', () => {
  it('una compra suma stock y recalcula el costo promedio ponderado', async () => {
    const t = await loginAdmin();
    const insumo = await crearProducto(t, { tipo: 'INSUMO' });

    await comprar(t, insumo.id, 100, 10);
    expect(await stockDe(insumo.id)).toEqual({ stock: 100, costo: 10 });

    await comprar(t, insumo.id, 100, 20);
    expect(await stockDe(insumo.id)).toEqual({ stock: 200, costo: 15 });

    const kardex = await request(app).get(`/api/stock/kardex/${insumo.id}`).set(auth(t));
    expect(kardex.status).toBe(200);
    expect(kardex.body.data).toHaveLength(2);
    expect(kardex.body.data[1].saldo).toBe(200);
  });

  it('no permite stock negativo y revierte todo el documento (transacción)', async () => {
    const t = await loginAdmin();
    const a = await crearProducto(t, { tipo: 'PRODUCTO_TERMINADO', precioVenta: 1000 });
    const b = await crearProducto(t, { tipo: 'PRODUCTO_TERMINADO', precioVenta: 1000 });
    await comprar(t, a.id, 50, 100);
    await comprar(t, b.id, 5, 100);
    const cliente = await crearCliente(t);
    const salidasAntes = await prisma.salida.count();

    const r = await request(app)
      .post('/api/salidas')
      .set(auth(t))
      .send({ tipo: 'VENTA', clienteId: cliente.id, detalles: [{ productoId: a.id, cantidad: 10 }, { productoId: b.id, cantidad: 6 }] });

    expect(r.status).toBe(409);
    expect(r.body.codigo).toBe('STOCK_INSUFICIENTE');
    expect(r.body.detalles[0]).toMatchObject({ productoId: b.id, disponible: 5, requerido: 6 });
    // Ninguna de las dos líneas quedó aplicada
    expect((await stockDe(a.id)).stock).toBe(50);
    expect((await stockDe(b.id)).stock).toBe(5);
    expect(await prisma.salida.count()).toBe(salidasAntes);
  });

  it('una venta calcula IVA según la configuración y la tarifa del producto', async () => {
    const t = await loginAdmin();
    const gravado = await crearProducto(t, { tipo: 'PRODUCTO_TERMINADO', precioVenta: 10000 }); // usa 19 %
    const exento = await crearProducto(t, { tipo: 'PRODUCTO_TERMINADO', precioVenta: 5000, ivaPorcentaje: 0 });
    await comprar(t, gravado.id, 10, 4000);
    await comprar(t, exento.id, 10, 2000);
    const cliente = await crearCliente(t);

    const r = await request(app)
      .post('/api/salidas')
      .set(auth(t))
      .send({ tipo: 'VENTA', clienteId: cliente.id, detalles: [{ productoId: gravado.id, cantidad: 2 }, { productoId: exento.id, cantidad: 1 }] });
    expect(r.status).toBe(201);
    expect(r.body.subtotal).toBe(25000);
    expect(r.body.iva).toBe(3800);
    expect(r.body.total).toBe(28800);
    expect(r.body.costoTotal).toBe(10000);
    expect((await stockDe(gravado.id)).stock).toBe(8);

    // Con el IVA deshabilitado no se cobra impuesto
    const config = (await request(app).get('/api/configuracion').set(auth(t))).body;
    await request(app).put('/api/configuracion').set(auth(t)).send({ ...config, ivaHabilitado: false });
    const sinIva = await request(app)
      .post('/api/salidas')
      .set(auth(t))
      .send({ tipo: 'VENTA', clienteId: cliente.id, detalles: [{ productoId: gravado.id, cantidad: 1 }] });
    expect(sinIva.body.iva).toBe(0);
    await request(app).put('/api/configuracion').set(auth(t)).send({ ...config, ivaHabilitado: true });
  });

  it('con ventas simultáneas nunca se vende más de lo disponible', async () => {
    const t = await loginAdmin();
    const p = await crearProducto(t, { tipo: 'PRODUCTO_TERMINADO', precioVenta: 1000 });
    await comprar(t, p.id, 10, 100);
    const cliente = await crearCliente(t);
    const venta = () =>
      request(app)
        .post('/api/salidas')
        .set(auth(t))
        .send({ tipo: 'VENTA', clienteId: cliente.id, detalles: [{ productoId: p.id, cantidad: 3 }] });

    const resultados = await Promise.all([venta(), venta(), venta(), venta(), venta()]);
    const exitosas = resultados.filter((r) => r.status === 201).length;
    expect(exitosas).toBe(3);
    expect(resultados.filter((r) => r.status === 409)).toHaveLength(2);
    expect((await stockDe(p.id)).stock).toBe(1);
  });

  it('las mermas exigen motivo', async () => {
    const t = await loginAdmin();
    const p = await crearProducto(t, { tipo: 'INSUMO' });
    const r = await request(app).post('/api/salidas').set(auth(t)).send({ tipo: 'MERMA', detalles: [{ productoId: p.id, cantidad: 1 }] });
    expect(r.status).toBe(400);
  });

  it('anular una venta devuelve el stock; anular una compra ya consumida no se permite', async () => {
    const t = await loginAdmin();
    const p = await crearProducto(t, { tipo: 'PRODUCTO_TERMINADO', precioVenta: 1000 });
    const compra = await comprar(t, p.id, 10, 500);
    const cliente = await crearCliente(t);
    const venta = await request(app)
      .post('/api/salidas')
      .set(auth(t))
      .send({ tipo: 'VENTA', clienteId: cliente.id, detalles: [{ productoId: p.id, cantidad: 8 }] });
    expect((await stockDe(p.id)).stock).toBe(2);

    const anularCompra = await request(app).post(`/api/entradas/${compra.id}/anular`).set(auth(t)).send({ motivo: 'Error de digitación' });
    expect(anularCompra.status).toBe(409);
    expect((await stockDe(p.id)).stock).toBe(2);

    const anularVenta = await request(app).post(`/api/salidas/${venta.body.id}/anular`).set(auth(t)).send({ motivo: 'Devolución' });
    expect(anularVenta.status).toBe(200);
    expect(anularVenta.body.estado).toBe('ANULADA');
    expect((await stockDe(p.id)).stock).toBe(10);

    const otraVez = await request(app).post(`/api/salidas/${venta.body.id}/anular`).set(auth(t)).send({ motivo: 'Devolución' });
    expect(otraVez.status).toBe(409);

    const ahora = await request(app).post(`/api/entradas/${compra.id}/anular`).set(auth(t)).send({ motivo: 'Error de digitación' });
    expect(ahora.status).toBe(200);
    expect((await stockDe(p.id)).stock).toBe(0);
  });

  it('registra la auditoría de los movimientos', async () => {
    const t = await loginAdmin();
    const r = await request(app).get('/api/auditoria?entidad=Entrada').set(auth(t));
    expect(r.status).toBe(200);
    expect(r.body.total).toBeGreaterThan(0);
    expect(r.body.data[0].usuario.email).toBe('admin@mizu.local');
  });
});
