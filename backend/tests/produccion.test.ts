import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, auth, comprar, crearProducto, loginAdmin, stockDe } from './helpers';

async function prepararProducto(t: string) {
  const preforma = await crearProducto(t, { tipo: 'INSUMO', nombre: 'Preforma prueba' });
  const tapa = await crearProducto(t, { tipo: 'INSUMO', nombre: 'Tapa prueba' });
  const agua = await crearProducto(t, { tipo: 'PRODUCTO_TERMINADO', precioVenta: 1500, nombre: 'Agua prueba' });
  await comprar(t, preforma.id, 1000, 200);
  await comprar(t, tapa.id, 1000, 50);
  const receta = await request(app)
    .put(`/api/recetas/${agua.id}`)
    .set(auth(t))
    .send({ items: [{ insumoId: preforma.id, cantidad: 1 }, { insumoId: tapa.id, cantidad: 1 }] });
  expect(receta.status).toBe(200);
  expect(receta.body.costoEstimadoUnitario).toBe(250);
  return { preforma, tapa, agua };
}

describe('Producción', () => {
  it('flujo planificada → en proceso → finalizada descuenta insumos y suma producto terminado', async () => {
    const t = await loginAdmin();
    const { preforma, tapa, agua } = await prepararProducto(t);

    const orden = await request(app).post('/api/produccion').set(auth(t)).send({ productoId: agua.id, cantidadPlanificada: 100 });
    expect(orden.status).toBe(201);
    expect(orden.body.estado).toBe('PLANIFICADA');
    expect(orden.body.lote).toMatch(/^L-\d{8}-\d{2}$/);
    expect(orden.body.consumos).toHaveLength(2);
    // Planificar no mueve inventario
    expect((await stockDe(preforma.id)).stock).toBe(1000);

    // Al iniciar se descuentan los insumos (con una merma extra de 5 preformas)
    const iniciada = await request(app)
      .post(`/api/produccion/${orden.body.id}/iniciar`)
      .set(auth(t))
      .send({ consumos: [{ insumoId: preforma.id, cantidadReal: 105 }] });
    expect(iniciada.status).toBe(200);
    expect(iniciada.body.estado).toBe('EN_PROCESO');
    expect((await stockDe(preforma.id)).stock).toBe(895);
    expect((await stockDe(tapa.id)).stock).toBe(900);

    const finalizada = await request(app)
      .post(`/api/produccion/${orden.body.id}/finalizar`)
      .set(auth(t))
      .send({ cantidadProducida: 98 });
    expect(finalizada.status).toBe(200);
    expect(finalizada.body.estado).toBe('FINALIZADA');
    // Costo = 105*200 + 100*50 = 26000 → 26000 / 98
    expect(finalizada.body.costoTotal).toBe(26000);
    const prod = await stockDe(agua.id);
    expect(prod.stock).toBe(98);
    expect(prod.costo).toBeCloseTo(26000 / 98, 3);

    // Cancelar una orden finalizada revierte el producto terminado y devuelve insumos
    const cancelada = await request(app).post(`/api/produccion/${orden.body.id}/cancelar`).set(auth(t)).send({ motivo: 'Lote contaminado' });
    expect(cancelada.status).toBe(200);
    expect((await stockDe(agua.id)).stock).toBe(0);
    expect((await stockDe(preforma.id)).stock).toBe(1000);
  });

  it('no permite iniciar una orden si faltan insumos', async () => {
    const t = await loginAdmin();
    const { preforma, agua } = await prepararProducto(t);
    const orden = await request(app).post('/api/produccion').set(auth(t)).send({ productoId: agua.id, cantidadPlanificada: 5000 });
    expect(orden.status).toBe(201);

    const sim = await request(app).get(`/api/produccion/requerimientos?productoId=${agua.id}&cantidad=5000`).set(auth(t));
    expect(sim.body.alcanza).toBe(false);

    const r = await request(app).post(`/api/produccion/${orden.body.id}/iniciar`).set(auth(t)).send({});
    expect(r.status).toBe(409);
    expect(r.body.codigo).toBe('STOCK_INSUFICIENTE');
    expect((await stockDe(preforma.id)).stock).toBe(1000);
  });

  it('no permite planificar productos sin receta', async () => {
    const t = await loginAdmin();
    const sinReceta = await crearProducto(t, { tipo: 'PRODUCTO_TERMINADO' });
    const r = await request(app).post('/api/produccion').set(auth(t)).send({ productoId: sinReceta.id, cantidadPlanificada: 10 });
    expect(r.status).toBe(400);
  });
});

describe('Reportes y dashboard', () => {
  it('exporta Excel y PDF', async () => {
    const t = await loginAdmin();
    const xlsx = await request(app).get('/api/reportes/stock?formato=xlsx').set(auth(t)).buffer(true);
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
    const pdf = await request(app).get('/api/reportes/entradas?formato=pdf').set(auth(t)).buffer(true);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
  });

  it('devuelve los datos del dashboard', async () => {
    const t = await loginAdmin();
    const r = await request(app).get('/api/dashboard').set(auth(t));
    expect(r.status).toBe(200);
    expect(r.body.kpis).toHaveProperty('ventasTotal');
    expect(r.body.ventasPorPeriodo).toHaveLength(30);
  });
});
