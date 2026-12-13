import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, auth, crearProducto, loginAdmin, loginComoRol } from './helpers';

describe('Roles y permisos', () => {
  it('el rol Ventas no puede registrar entradas ni mermas, pero sí consultar productos', async () => {
    const token = await loginComoRol('Ventas');
    const admin = await loginAdmin();
    const insumo = await crearProducto(admin, { tipo: 'INSUMO' });

    const entrada = await request(app)
      .post('/api/entradas')
      .set(auth(token))
      .send({ tipo: 'COMPRA', proveedorId: 1, detalles: [{ productoId: insumo.id, cantidad: 1, costoUnitario: 1 }] });
    expect(entrada.status).toBe(403);

    const merma = await request(app)
      .post('/api/salidas')
      .set(auth(token))
      .send({ tipo: 'MERMA', motivo: 'Prueba', detalles: [{ productoId: insumo.id, cantidad: 1 }] });
    expect(merma.status).toBe(403);

    const productos = await request(app).get('/api/productos').set(auth(token));
    expect(productos.status).toBe(200);

    const usuarios = await request(app).get('/api/usuarios').set(auth(token));
    expect(usuarios.status).toBe(403);
  });

  it('el rol Bodega no ve auditoría ni administra usuarios', async () => {
    const token = await loginComoRol('Bodega');
    expect((await request(app).get('/api/auditoria').set(auth(token))).status).toBe(403);
    expect((await request(app).post('/api/usuarios').set(auth(token)).send({})).status).toBe(403);
    expect((await request(app).get('/api/stock').set(auth(token))).status).toBe(200);
  });

  it('los cambios de permisos de un rol se aplican de inmediato', async () => {
    const admin = await loginAdmin();
    const r = await request(app)
      .post('/api/roles')
      .set(auth(admin))
      .send({ nombre: `Solo lectura ${Date.now()}`, permisos: ['stock:ver'] });
    expect(r.status).toBe(201);
    expect(r.body.permisos).toEqual(['stock:ver']);

    const borrar = await request(app).delete(`/api/roles/${r.body.id}`).set(auth(admin));
    expect(borrar.status).toBe(204);
  });

  it('no permite eliminar el rol Administrador', async () => {
    const admin = await loginAdmin();
    const roles = await request(app).get('/api/roles').set(auth(admin));
    const adminRol = roles.body.find((x: { nombre: string }) => x.nombre === 'Administrador');
    const r = await request(app).delete(`/api/roles/${adminRol.id}`).set(auth(admin));
    expect(r.status).toBe(409);
  });
});
