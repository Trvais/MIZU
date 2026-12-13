import { Router } from 'express';
import { z } from 'zod';
import { Db, prisma } from '../../lib/prisma';
import { requierePermiso } from '../../middlewares/auth';
import { textoOpcional } from '../../lib/utils';
import { auditar, contexto } from '../../core/auditoria.service';

export const configuracionRouter = Router();

export async function obtenerConfiguracion(db: Db = prisma) {
  return db.configuracion.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
}

/** Cualquier usuario autenticado puede leerla (se necesita para calcular IVA en ventas) */
configuracionRouter.get('/', async (_req, res) => {
  res.json(await obtenerConfiguracion());
});

const esquema = z.object({
  nombreEmpresa: z.string().trim().min(2).max(150),
  nit: textoOpcional,
  direccion: textoOpcional,
  telefono: textoOpcional,
  email: textoOpcional,
  ciudad: textoOpcional,
  ivaHabilitado: z.boolean(),
  ivaPorDefecto: z.coerce.number().min(0).max(100),
});

configuracionRouter.put('/', requierePermiso('configuracion', 'editar'), async (req, res) => {
  const d = esquema.parse(req.body);
  const antes = await obtenerConfiguracion();
  const c = await prisma.configuracion.update({ where: { id: 1 }, data: d });
  await auditar(contexto(req), { accion: 'EDITAR', entidad: 'Configuracion', entidadId: 1, antes, despues: c });
  res.json(c);
});
