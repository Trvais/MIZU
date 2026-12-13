export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public codigo?: string,
    public detalles?: unknown,
  ) {
    super(message);
  }
}

export const noEncontrado = (que = 'Registro') => new AppError(404, `${que} no encontrado`, 'NO_ENCONTRADO');
export const solicitudInvalida = (msg: string, detalles?: unknown) =>
  new AppError(400, msg, 'SOLICITUD_INVALIDA', detalles);
export const conflicto = (msg: string, detalles?: unknown) => new AppError(409, msg, 'CONFLICTO', detalles);
export const noAutorizado = (msg = 'No autenticado') => new AppError(401, msg, 'NO_AUTENTICADO');
export const prohibido = (msg = 'No tiene permiso para realizar esta acción') => new AppError(403, msg, 'PROHIBIDO');
