import request from 'supertest';
import { crearApp } from '../src/app';
import { prisma } from '../src/lib/prisma';

export const app = crearApp();
export const ADMIN = { email: 'admin@mizu.local', password: 'Admin123*', nueva: 'NuevaClave2026' };

let tokenAdmin: string | null = null;

/** Token del administrador (cambia la contraseña inicial la primera vez) */
export async function loginAdmin(): Promise<string> {
  if (tokenAdmin) return tokenAdmin;
  let r = await request(app).post('/api/auth/login').send({ email: ADMIN.email, password: ADMIN.password });
  if (r.status === 200 && r.body.usuario.debeCambiarPassword) {
    r = await request(app)
      .post('/api/auth/cambiar-password')
      .set('Authorization', `Bearer ${r.body.accessToken}`)
      .send({ passwordActual: ADMIN.password, passwordNueva: ADMIN.nueva });
  } else if (r.status !== 200) {
    r = await request(app).post('/api/auth/login').send({ email: ADMIN.email, password: ADMIN.nueva });
  }
  tokenAdmin = r.body.accessToken;
  return tokenAdmin!;
}

export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Crea (si no existe) un usuario con el rol indicado, sin cambio de contraseña pendiente, y devuelve su token */
export async function loginComoRol(rol: string): Promise<string> {
  const email = `${rol.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}@pruebas.local`;
  const password = 'ClaveSegura1';
  const admin = await loginAdmin();
  const existe = await prisma.usuario.findUnique({ where: { email } });
  if (!existe) {
    const roles = await request(app).get('/api/roles').set(auth(admin));
    const rolId = roles.body.find((r: { nombre: string }) => r.nombre === rol).id;
    await request(app)
      .post('/api/usuarios')
      .set(auth(admin))
      .send({ nombre: `Usuario ${rol}`, email, password, rolId, debeCambiarPassword: false });
  }
  const r = await request(app).post('/api/auth/login').send({ email, password });
  return r.body.accessToken;
}

let secuencia = 0;
const sufijo = () => `${Date.now().toString(36)}${secuencia++}`.toUpperCase();

export async function idUnidad() {
  return (await prisma.unidad.findUniqueOrThrow({ where: { codigo: 'UND' } })).id;
}

export async function crearProducto(
  token: string,
  datos: { tipo: 'INSUMO' | 'PRODUCTO_TERMINADO'; precioVenta?: number; ivaPorcentaje?: number | null; nombre?: string },
) {
  const r = await request(app)
    .post('/api/productos')
    .set(auth(token))
    .send({ codigo: `T-${sufijo()}`, nombre: datos.nombre ?? `Producto prueba ${sufijo()}`, unidadId: await idUnidad(), ...datos });
  if (r.status !== 201) throw new Error(`No se pudo crear producto: ${JSON.stringify(r.body)}`);
  return r.body as { id: number; codigo: string };
}

export async function crearProveedor(token: string) {
  const r = await request(app).post('/api/proveedores').set(auth(token)).send({ documento: `P${sufijo()}`, razonSocial: `Proveedor ${sufijo()}` });
  return r.body as { id: number };
}

export async function crearCliente(token: string) {
  const r = await request(app).post('/api/clientes').set(auth(token)).send({ tipoDocumento: 'NIT', documento: `C${sufijo()}`, nombre: `Cliente ${sufijo()}` });
  return r.body as { id: number };
}

export async function comprar(token: string, productoId: number, cantidad: number, costoUnitario: number) {
  const proveedor = await crearProveedor(token);
  const r = await request(app)
    .post('/api/entradas')
    .set(auth(token))
    .send({ tipo: 'COMPRA', proveedorId: proveedor.id, documento: 'FAC-1', detalles: [{ productoId, cantidad, costoUnitario }] });
  if (r.status !== 201) throw new Error(`No se pudo registrar la compra: ${JSON.stringify(r.body)}`);
  return r.body;
}

export async function stockDe(productoId: number) {
  const p = await prisma.producto.findUniqueOrThrow({ where: { id: productoId } });
  return { stock: p.stockActual.toNumber(), costo: p.costoPromedio.toNumber() };
}
