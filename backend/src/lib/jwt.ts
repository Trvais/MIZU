import jwt, { SignOptions } from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import { env } from '../config/env';

export interface PayloadAcceso {
  sub: number;
}

export function firmarAcceso(usuarioId: number): string {
  return jwt.sign({ sub: usuarioId }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES as SignOptions['expiresIn'],
  });
}

export function verificarAcceso(token: string): PayloadAcceso {
  const p = jwt.verify(token, env.JWT_ACCESS_SECRET) as unknown as { sub: number | string };
  return { sub: Number(p.sub) };
}

export function firmarRefresh(usuarioId: number): { token: string; expiraEn: Date } {
  const expiraEn = new Date(Date.now() + env.JWT_REFRESH_DAYS * 24 * 60 * 60 * 1000);
  const token = jwt.sign({ sub: usuarioId, jti: randomBytes(16).toString('hex') }, env.JWT_REFRESH_SECRET, {
    expiresIn: `${env.JWT_REFRESH_DAYS}d`,
  });
  return { token, expiraEn };
}

export function verificarRefresh(token: string): { sub: number } {
  const p = jwt.verify(token, env.JWT_REFRESH_SECRET) as unknown as { sub: number | string };
  return { sub: Number(p.sub) };
}

export const sha256 = (valor: string) => createHash('sha256').update(valor).digest('hex');
