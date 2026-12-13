import { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { verificarAcceso } from '../lib/jwt';
import { AppError, noAutorizado, prohibido } from '../lib/errores';
import { permisoClave } from '../lib/permisos';

export interface UsuarioSesion {
  id: number;
  nombre: string;
  email: string;
  rolId: number;
  rol: string;
  debeCambiarPassword: boolean;
  permisos: Set<string>;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: UsuarioSesion;
    }
  }
}

export async function cargarUsuarioSesion(id: number): Promise<UsuarioSesion | null> {
  const u = await prisma.usuario.findUnique({
    where: { id },
    include: { rol: { include: { permisos: { include: { permiso: true } } } } },
  });
  if (!u || !u.activo) return null;
  return {
    id: u.id,
    nombre: u.nombre,
    email: u.email,
    rolId: u.rolId,
    rol: u.rol.nombre,
    debeCambiarPassword: u.debeCambiarPassword,
    permisos: new Set(u.rol.permisos.map((rp) => permisoClave(rp.permiso.modulo, rp.permiso.accion))),
  };
}

/** Exige un access token válido (Authorization: Bearer ...) */
export async function autenticar(req: Request, _res: Response, next: NextFunction) {
  const cabecera = req.headers.authorization;
  if (!cabecera?.startsWith('Bearer ')) throw noAutorizado();
  let id: number;
  try {
    id = verificarAcceso(cabecera.slice(7)).sub;
  } catch {
    throw new AppError(401, 'Sesión expirada o token inválido', 'TOKEN_INVALIDO');
  }
  const usuario = await cargarUsuarioSesion(id);
  if (!usuario) throw new AppError(401, 'Usuario inactivo o inexistente', 'USUARIO_INACTIVO');
  req.usuario = usuario;
  next();
}

/** Bloquea el resto de la API mientras el usuario deba cambiar su contraseña */
export function exigirPasswordVigente(req: Request, _res: Response, next: NextFunction) {
  if (req.usuario?.debeCambiarPassword) {
    throw new AppError(403, 'Debe cambiar su contraseña antes de continuar', 'CAMBIO_PASSWORD_REQUERIDO');
  }
  next();
}

/** Exige que el rol del usuario tenga el permiso indicado */
export function requierePermiso(modulo: string, accion: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.usuario) throw noAutorizado();
    if (!req.usuario.permisos.has(permisoClave(modulo, accion))) throw prohibido();
    next();
  };
}

/** Exige al menos uno de los permisos indicados ('modulo:accion') */
export function requiereAlguno(...claves: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.usuario) throw noAutorizado();
    if (!claves.some((c) => req.usuario!.permisos.has(c))) throw prohibido();
    next();
  };
}

export const tienePermiso = (req: Request, clave: string) => !!req.usuario?.permisos.has(clave);
