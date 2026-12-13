import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { requierePermiso } from '../../middlewares/auth';
import { esquemaPaginacion, idParam, paginar, queryBool, respuestaPaginada } from '../../lib/utils';
import { conflicto, noEncontrado } from '../../lib/errores';
import { auditar, contexto } from '../../core/auditoria.service';
import { passwordSegura } from '../auth/password';

export const usuariosRouter = Router();

const seleccion = {
  id: true, nombre: true, email: true, activo: true, debeCambiarPassword: true,
  rolId: true, ultimoAcceso: true, createdAt: true, updatedAt: true,
  rol: { select: { id: true, nombre: true } },
} satisfies Prisma.UsuarioSelect;

const base = z.object({
  nombre: z.string().trim().min(2, 'El nombre es obligatorio').max(120),
  email: z.string().trim().toLowerCase().email('Correo inválido'),
  rolId: z.coerce.number().int().positive('Seleccione un rol'),
  activo: z.boolean().default(true),
});
const esquemaCrear = base.extend({ password: passwordSegura, debeCambiarPassword: z.boolean().default(true) });
const esquemaEditar = base.partial().extend({
  password: passwordSegura.optional().or(z.literal('').transform(() => undefined)),
  debeCambiarPassword: z.boolean().optional(),
});

usuariosRouter.get('/', requierePermiso('usuarios', 'ver'), async (req, res) => {
  const p = esquemaPaginacion.extend({ activo: queryBool, rolId: z.coerce.number().int().optional() }).parse(req.query);
  const where: Prisma.UsuarioWhereInput = {
    ...(p.activo !== undefined ? { activo: p.activo } : {}),
    ...(p.rolId ? { rolId: p.rolId } : {}),
    ...(p.q ? { OR: [{ nombre: { contains: p.q, mode: 'insensitive' } }, { email: { contains: p.q, mode: 'insensitive' } }] } : {}),
  };
  const [data, total] = await Promise.all([
    prisma.usuario.findMany({ where, select: seleccion, orderBy: { nombre: 'asc' }, ...paginar(p) }),
    prisma.usuario.count({ where }),
  ]);
  res.json(respuestaPaginada(data, total, p));
});

usuariosRouter.get('/:id', requierePermiso('usuarios', 'ver'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const u = await prisma.usuario.findUnique({ where: { id }, select: seleccion });
  if (!u) throw noEncontrado('Usuario');
  res.json(u);
});

usuariosRouter.post('/', requierePermiso('usuarios', 'crear'), async (req, res) => {
  const { password, ...datos } = esquemaCrear.parse(req.body);
  const u = await prisma.usuario.create({
    data: { ...datos, passwordHash: await bcrypt.hash(password, 10) },
    select: seleccion,
  });
  await auditar(contexto(req), { accion: 'CREAR', entidad: 'Usuario', entidadId: u.id, descripcion: `Usuario ${u.email}`, despues: u });
  res.status(201).json(u);
});

usuariosRouter.put('/:id', requierePermiso('usuarios', 'editar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { password, ...datos } = esquemaEditar.parse(req.body);
  const antes = await prisma.usuario.findUnique({ where: { id }, select: seleccion });
  if (!antes) throw noEncontrado('Usuario');
  if (id === req.usuario!.id && (datos.activo === false || (datos.rolId && datos.rolId !== antes.rolId))) {
    throw conflicto('No puede desactivarse ni cambiar su propio rol');
  }
  const u = await prisma.usuario.update({
    where: { id },
    data: { ...datos, ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}) },
    select: seleccion,
  });
  if (datos.activo === false || password) {
    await prisma.refreshToken.updateMany({ where: { usuarioId: id, revocadoEn: null }, data: { revocadoEn: new Date() } });
  }
  await auditar(contexto(req), {
    accion: 'EDITAR', entidad: 'Usuario', entidadId: id,
    descripcion: `Usuario ${u.email}${password ? ' (contraseña restablecida)' : ''}`, antes, despues: u,
  });
  res.json(u);
});

/** Eliminar: solo usuarios sin movimientos registrados (si no, se deben desactivar) */
usuariosRouter.delete('/:id', requierePermiso('usuarios', 'eliminar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  if (id === req.usuario!.id) throw conflicto('No puede eliminar su propio usuario');
  const u = await prisma.usuario.findUnique({
    where: { id },
    select: { ...seleccion, _count: { select: { entradas: true, salidas: true, ordenesProduccion: true, movimientos: true } } },
  });
  if (!u) throw noEncontrado('Usuario');
  const { _count: c, ...datos } = u;
  if (c.entradas + c.salidas + c.ordenesProduccion + c.movimientos > 0) {
    throw conflicto('El usuario tiene movimientos registrados; desactívelo para conservar la trazabilidad');
  }
  await prisma.usuario.delete({ where: { id } });
  await auditar(contexto(req), { accion: 'ELIMINAR', entidad: 'Usuario', entidadId: id, descripcion: `Usuario ${u.email}`, antes: datos });
  res.status(204).end();
});

/** Activar / desactivar */
usuariosRouter.patch('/:id/estado', requierePermiso('usuarios', 'editar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { activo } = z.object({ activo: z.boolean() }).parse(req.body);
  if (id === req.usuario!.id) throw conflicto('No puede cambiar el estado de su propio usuario');
  const u = await prisma.usuario.update({ where: { id }, data: { activo }, select: seleccion });
  if (!activo) {
    await prisma.refreshToken.updateMany({ where: { usuarioId: id, revocadoEn: null }, data: { revocadoEn: new Date() } });
  }
  await auditar(contexto(req), {
    accion: activo ? 'ACTIVAR' : 'DESACTIVAR', entidad: 'Usuario', entidadId: id, descripcion: `Usuario ${u.email}`,
  });
  res.json(u);
});
