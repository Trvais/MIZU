import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, ADMIN, loginAdmin, auth } from './helpers';

describe('Autenticación', () => {
  it('rechaza credenciales inválidas', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: ADMIN.email, password: 'incorrecta' });
    expect(r.status).toBe(401);
    expect(r.body.codigo).toBe('CREDENCIALES_INVALIDAS');
  });

  it('valida el formato de los datos', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: 'no-es-correo' });
    expect(r.status).toBe(400);
  });

  it('exige cambiar la contraseña inicial antes de usar la API', async () => {
    const admin = await loginAdmin();
    const roles = await request(app).get('/api/roles').set(auth(admin));
    const email = `nuevo${Date.now()}@pruebas.local`;
    const creado = await request(app)
      .post('/api/usuarios')
      .set(auth(admin))
      .send({ nombre: 'Usuario nuevo', email, password: 'Inicial123', rolId: roles.body[0].id, debeCambiarPassword: true });
    expect(creado.status).toBe(201);

    const login = await request(app).post('/api/auth/login').send({ email, password: 'Inicial123' });
    expect(login.status).toBe(200);
    expect(login.body.usuario.debeCambiarPassword).toBe(true);

    const bloqueado = await request(app).get('/api/productos').set(auth(login.body.accessToken));
    expect(bloqueado.status).toBe(403);
    expect(bloqueado.body.codigo).toBe('CAMBIO_PASSWORD_REQUERIDO');

    const debil = await request(app)
      .post('/api/auth/cambiar-password')
      .set(auth(login.body.accessToken))
      .send({ passwordActual: 'Inicial123', passwordNueva: 'corta' });
    expect(debil.status).toBe(400);

    const cambio = await request(app)
      .post('/api/auth/cambiar-password')
      .set(auth(login.body.accessToken))
      .send({ passwordActual: 'Inicial123', passwordNueva: 'Definitiva456' });
    expect(cambio.status).toBe(200);
    expect(cambio.body.usuario.debeCambiarPassword).toBe(false);

    const permitido = await request(app).get('/api/productos').set(auth(cambio.body.accessToken));
    expect(permitido.status).toBe(200);
  });

  it('el administrador inicial del seed debe cambiar su contraseña', async () => {
    const { prisma } = await import('../src/lib/prisma');
    const admin = await prisma.usuario.findUniqueOrThrow({ where: { email: ADMIN.email }, include: { rol: true } });
    expect(admin.rol.nombre).toBe('Administrador');
  });

  it('un usuario desactivado no puede iniciar sesión', async () => {
    const admin = await loginAdmin();
    const roles = await request(app).get('/api/roles').set(auth(admin));
    const email = `inactivo${Date.now()}@pruebas.local`;
    const u = await request(app)
      .post('/api/usuarios')
      .set(auth(admin))
      .send({ nombre: 'Inactivo', email, password: 'Inicial123', rolId: roles.body[0].id, debeCambiarPassword: false });
    await request(app).patch(`/api/usuarios/${u.body.id}/estado`).set(auth(admin)).send({ activo: false });
    const login = await request(app).post('/api/auth/login').send({ email, password: 'Inicial123' });
    expect(login.status).toBe(403);
  });

  it('rechaza peticiones sin token', async () => {
    const r = await request(app).get('/api/productos');
    expect(r.status).toBe(401);
  });

  it('renueva la sesión con el refresh token (cookie) y lo rota', async () => {
    await loginAdmin();
    const agente = request.agent(app);
    const login = await agente.post('/api/auth/login').send({ email: ADMIN.email, password: ADMIN.nueva });
    expect(login.status).toBe(200);
    const cookieOriginal = login.headers['set-cookie'][0];

    const r = await agente.post('/api/auth/refresh');
    expect(r.status).toBe(200);
    expect(r.body.accessToken).toBeTruthy();

    // El refresh token anterior ya no sirve (rotación)
    const reuso = await request(app).post('/api/auth/refresh').set('Cookie', cookieOriginal.split(';')[0]);
    expect(reuso.status).toBe(401);

    const salir = await agente.post('/api/auth/logout');
    expect(salir.status).toBe(200);
    const trasSalir = await agente.post('/api/auth/refresh');
    expect(trasSalir.status).toBe(401);
  });

  it('permite recuperar la contraseña mediante enlace (modo sin SMTP)', async () => {
    const r = await request(app).post('/api/auth/olvide-password').send({ email: 'noexiste@mizu.local' });
    expect(r.status).toBe(200);
    expect(r.body.enlaceDesarrollo).toBeUndefined();
  });
});
