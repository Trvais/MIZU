import { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { AppError } from '../lib/errores';

export function rutaNoEncontrada(req: Request, res: Response) {
  res.status(404).json({ mensaje: `Ruta no encontrada: ${req.method} ${req.originalUrl}`, codigo: 'RUTA_NO_ENCONTRADA' });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function manejarErrores(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ mensaje: err.message, codigo: err.codigo, detalles: err.detalles });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      mensaje: 'Datos inválidos: ' + err.issues.map((i) => `${i.path.join('.') || 'valor'}: ${i.message}`).join('; '),
      codigo: 'VALIDACION',
      detalles: err.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })),
    });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const campos = (err.meta?.target as string[] | undefined)?.join(', ');
      return res.status(409).json({ mensaje: `Ya existe un registro con ese valor${campos ? ` (${campos})` : ''}`, codigo: 'DUPLICADO' });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({ mensaje: 'Registro no encontrado', codigo: 'NO_ENCONTRADO' });
    }
    if (err.code === 'P2003') {
      return res.status(409).json({ mensaje: 'El registro está siendo usado por otros datos y no se puede eliminar', codigo: 'EN_USO' });
    }
  }
  // Violación de una restricción CHECK (p. ej. stock negativo)
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('productos_stock_no_negativo') || msg.includes('movimientos_saldo_no_negativo')) {
    return res.status(409).json({ mensaje: 'La operación dejaría el stock en negativo', codigo: 'STOCK_INSUFICIENTE' });
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ mensaje: 'JSON inválido en la solicitud', codigo: 'JSON_INVALIDO' });
  }
  console.error(err);
  return res.status(500).json({ mensaje: 'Error interno del servidor', codigo: 'ERROR_INTERNO' });
}
