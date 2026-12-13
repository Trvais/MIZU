import { Router, Request, Response, CookieOptions } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { env } from '../../config/env';
import { AppError, noAutorizado, solicitudInvalida } from '../../lib/errores';
import { firmarAcceso, firmarRefresh, sha256, verificarRefresh } from '../../lib/jwt';
import { autenticar, cargarUsuarioSesion, UsuarioSesion } from '../../middlewares/auth';
import { auditar, contexto } from '../../core/auditoria.service';
import { enviarCorreo } from '../../lib/correo';
import { passwordSegura } from './password';

export const authRouter = Router();

const COOKIE = 'mizu_rt';
const opcionesCookie = (expira?: Date): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: env.NODE_ENV === 'production',
  path: '/api/auth',
  expires: expira,
});

export function perfil(u: UsuarioSesion) {
  return {
    id: u.id,
    nombre: u.nombre,
    email: u.email,
    rolId: u.rolId,
    rol: u.rol,
    debeCambiarPassword: u.debeCambiarPassword,
    permisos: [...u.permisos].sort(),
  };
}

async function emitirSesion(res: Response, usuario: UsuarioSesion) {
  const { token, expiraEn } = firmarRefresh(usuario.id);
  await prisma.refreshToken.create({ data: { tokenHash: sha256(token), usuarioId: usuario.id, expiraEn } });
  res.cookie(COOKIE, token, opcionesCookie(expiraEn));
  return { accessToken: firmarAcceso(usuario.id), usuario: perfil(usuario) };
}

// --- Iniciar sesión ---------------------------------------------------------
const esquemaLogin = z.object({
  email: z.string().trim().toLowerCase().email('Correo inválido'),
  password: z.string().min(1, 'La contraseña es obligatoria'),
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = esquemaLogin.parse(req.body);
  const u = await prisma.usuario.findUnique({ where: { email } });
  const ok = u ? await bcrypt.compare(password, u.passwordHash) : false;
  if (!u || !ok) {
    await auditar({ ...contexto(req), usuarioId: u?.id ?? null }, {
      accion: 'LOGIN_FALLIDO', entidad: 'Sesion', descripcion: `Intento fallido para ${email}`,
    });
    throw new AppError(401, 'Correo o contraseña incorrectos', 'CREDENCIALES_INVALIDAS');
  }
  if (!u.activo) throw new AppError(403, 'El usuario está desactivado. Contacte al administrador.', 'USUARIO_INACTIVO');

  await prisma.usuario.update({ where: { id: u.id }, data: { ultimoAcceso: new Date() } });
  const sesion = (await cargarUsuarioSesion(u.id))!;
  await auditar({ ...contexto(req), usuarioId: u.id }, { accion: 'LOGIN', entidad: 'Sesion', descripcion: 'Inicio de sesión' });
  res.json(await emitirSesion(res, sesion));
});

// --- Renovar access token (rotación del refresh token) ---------------------
authRouter.post('/refresh', async (req: Request, res: Response) => {
  const token: string | undefined = req.cookies?.[COOKIE];
  if (!token) throw noAutorizado('No hay sesión activa');
  let usuarioId: number;
  try {
    usuarioId = verificarRefresh(token).sub;
  } catch {
    res.clearCookie(COOKIE, opcionesCookie());
    throw noAutorizado('La sesión expiró, inicie sesión nuevamente');
  }
  const registro = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!registro || registro.revocadoEn || registro.expiraEn < new Date()) {
    // Posible reutilización de un token robado: se cierran todas las sesiones del usuario
    if (registro?.revocadoEn) {
      await prisma.refreshToken.updateMany({ where: { usuarioId, revocadoEn: null }, data: { revocadoEn: new Date() } });
    }
    res.clearCookie(COOKIE, opcionesCookie());
    throw noAutorizado('La sesión ya no es válida, inicie sesión nuevamente');
  }
  const usuario = await cargarUsuarioSesion(usuarioId);
  if (!usuario) {
    res.clearCookie(COOKIE, opcionesCookie());
    throw noAutorizado('Usuario inactivo');
  }
  await prisma.refreshToken.update({ where: { id: registro.id }, data: { revocadoEn: new Date() } });
  res.json(await emitirSesion(res, usuario));
});

// --- Cerrar sesión ----------------------------------------------------------
authRouter.post('/logout', async (req, res) => {
  const token: string | undefined = req.cookies?.[COOKIE];
  if (token) {
    const registro = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (registro) {
      await prisma.refreshToken.update({ where: { id: registro.id }, data: { revocadoEn: new Date() } });
      await auditar({ ...contexto(req), usuarioId: registro.usuarioId }, { accion: 'LOGOUT', entidad: 'Sesion', descripcion: 'Cierre de sesión' });
    }
  }
  res.clearCookie(COOKIE, opcionesCookie());
  res.json({ mensaje: 'Sesión cerrada' });
});

// --- Perfil actual ----------------------------------------------------------
authRouter.get('/me', autenticar, (req, res) => {
  res.json(perfil(req.usuario!));
});

// --- Cambiar contraseña (también la obligatoria del primer ingreso) --------
const esquemaCambio = z.object({
  passwordActual: z.string().min(1, 'Ingrese su contraseña actual'),
  passwordNueva: passwordSegura,
});

authRouter.post('/cambiar-password', autenticar, async (req, res) => {
  const { passwordActual, passwordNueva } = esquemaCambio.parse(req.body);
  const u = await prisma.usuario.findUniqueOrThrow({ where: { id: req.usuario!.id } });
  if (!(await bcrypt.compare(passwordActual, u.passwordHash))) {
    throw solicitudInvalida('La contraseña actual no es correcta');
  }
  if (await bcrypt.compare(passwordNueva, u.passwordHash)) {
    throw solicitudInvalida('La nueva contraseña debe ser diferente a la actual');
  }
  await prisma.$transaction([
    prisma.usuario.update({
      where: { id: u.id },
      data: { passwordHash: await bcrypt.hash(passwordNueva, 10), debeCambiarPassword: false },
    }),
    prisma.refreshToken.updateMany({ where: { usuarioId: u.id, revocadoEn: null }, data: { revocadoEn: new Date() } }),
  ]);
  await auditar(contexto(req), { accion: 'CAMBIAR_PASSWORD', entidad: 'Usuario', entidadId: u.id, descripcion: 'Cambio de contraseña' });
  res.json(await emitirSesion(res, (await cargarUsuarioSesion(u.id))!));
});

// --- Recuperar contraseña ---------------------------------------------------
authRouter.post('/olvide-password', async (req, res) => {
  const { email } = z.object({ email: z.string().trim().toLowerCase().email('Correo inválido') }).parse(req.body);
  const u = await prisma.usuario.findUnique({ where: { email } });
  const respuesta: { mensaje: string; enlaceDesarrollo?: string } = {
    mensaje: 'Si el correo está registrado, recibirá un enlace para restablecer la contraseña.',
  };
  if (u && u.activo) {
    const token = randomBytes(32).toString('hex');
    await prisma.tokenRecuperacion.create({
      data: { tokenHash: sha256(token), usuarioId: u.id, expiraEn: new Date(Date.now() + 60 * 60 * 1000) },
    });
    const enlace = `${env.FRONTEND_URL}/restablecer-password?token=${token}`;
    const enviado = await enviarCorreo(
      u.email,
      'MIZU - Restablecer contraseña',
      `<p>Hola ${u.nombre},</p><p>Para restablecer su contraseña ingrese al siguiente enlace (válido por 1 hora):</p><p><a href="${enlace}">${enlace}</a></p><p>Si usted no lo solicitó, ignore este mensaje.</p>`,
    );
    if (!enviado) {
      console.log(`\n[MIZU] Enlace de recuperación para ${u.email}:\n${enlace}\n`);
      if (env.NODE_ENV !== 'production') respuesta.enlaceDesarrollo = enlace;
    }
    await auditar({ ...contexto(req), usuarioId: u.id }, { accion: 'SOLICITAR_RECUPERACION', entidad: 'Usuario', entidadId: u.id });
  }
  res.json(respuesta);
});

authRouter.post('/restablecer-password', async (req, res) => {
  const { token, passwordNueva } = z.object({ token: z.string().min(10), passwordNueva: passwordSegura }).parse(req.body);
  const registro = await prisma.tokenRecuperacion.findUnique({ where: { tokenHash: sha256(token) } });
  if (!registro || registro.usadoEn || registro.expiraEn < new Date()) {
    throw solicitudInvalida('El enlace no es válido o ya expiró. Solicite uno nuevo.');
  }
  await prisma.$transaction([
    prisma.usuario.update({
      where: { id: registro.usuarioId },
      data: { passwordHash: await bcrypt.hash(passwordNueva, 10), debeCambiarPassword: false },
    }),
    prisma.tokenRecuperacion.update({ where: { id: registro.id }, data: { usadoEn: new Date() } }),
    prisma.refreshToken.updateMany({ where: { usuarioId: registro.usuarioId, revocadoEn: null }, data: { revocadoEn: new Date() } }),
  ]);
  await auditar({ ...contexto(req), usuarioId: registro.usuarioId }, {
    accion: 'RESTABLECER_PASSWORD', entidad: 'Usuario', entidadId: registro.usuarioId,
  });
  res.json({ mensaje: 'Contraseña actualizada. Ya puede iniciar sesión.' });
});
