import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { requiereAlguno, requierePermiso } from '../../middlewares/auth';
import { idParam } from '../../lib/utils';
import { conflicto, noEncontrado } from '../../lib/errores';
import { auditar, contexto } from '../../core/auditoria.service';
import { ACCIONES_NOMBRE, MODULOS, permisoClave } from '../../lib/permisos';

export const rolesRouter = Router();

const incluir = { permisos: { include: { permiso: true } }, _count: { select: { usuarios: true } } } as const;

function formatear(r: {
  id: number; nombre: string; descripcion: string | null; esSistema: boolean;
  permisos: { permiso: { modulo: string; accion: string } }[]; _count: { usuarios: number };
}) {
  return {
    id: r.id,
    nombre: r.nombre,
    descripcion: r.descripcion,
    esSistema: r.esSistema,
    usuarios: r._count.usuarios,
    permisos: r.permisos.map((p) => permisoClave(p.permiso.modulo, p.permiso.accion)).sort(),
  };
}

const esquema = z.object({
  nombre: z.string().trim().min(2, 'El nombre es obligatorio').max(60),
  descripcion: z.string().trim().max(200).nullish(),
  permisos: z.array(z.string().regex(/^[a-z_]+:[a-z]+$/)).default([]),
});

async function idsPermisos(claves: string[]) {
  const todos = await prisma.permiso.findMany();
  return todos.filter((p) => claves.includes(permisoClave(p.modulo, p.accion))).map((p) => p.id);
}

/** Catálogo de módulos/acciones para pintar la matriz de permisos */
rolesRouter.get('/catalogo-permisos', requiereAlguno('roles:ver', 'usuarios:ver'), (_req, res) => {
  res.json({ modulos: MODULOS, acciones: ACCIONES_NOMBRE });
});

rolesRouter.get('/', requiereAlguno('roles:ver', 'usuarios:ver'), async (_req, res) => {
  const roles = await prisma.rol.findMany({ include: incluir, orderBy: { id: 'asc' } });
  res.json(roles.map(formatear));
});

rolesRouter.get('/:id', requierePermiso('roles', 'ver'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const r = await prisma.rol.findUnique({ where: { id }, include: incluir });
  if (!r) throw noEncontrado('Rol');
  res.json(formatear(r));
});

rolesRouter.post('/', requierePermiso('roles', 'crear'), async (req, res) => {
  const d = esquema.parse(req.body);
  const ids = await idsPermisos(d.permisos);
  const r = await prisma.rol.create({
    data: { nombre: d.nombre, descripcion: d.descripcion, permisos: { create: ids.map((permisoId) => ({ permisoId })) } },
    include: incluir,
  });
  const res_ = formatear(r);
  await auditar(contexto(req), { accion: 'CREAR', entidad: 'Rol', entidadId: r.id, descripcion: `Rol ${r.nombre}`, despues: res_ });
  res.status(201).json(res_);
});

rolesRouter.put('/:id', requierePermiso('roles', 'editar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const d = esquema.parse(req.body);
  const antes = await prisma.rol.findUnique({ where: { id }, include: incluir });
  if (!antes) throw noEncontrado('Rol');
  if (antes.esSistema && d.nombre !== antes.nombre) throw conflicto('No se puede renombrar un rol del sistema');
  // El rol Administrador siempre conserva todos los permisos para no bloquear el sistema
  const claves = antes.esSistema
    ? MODULOS.flatMap((m) => m.acciones.map((a) => permisoClave(m.clave, a)))
    : d.permisos;
  const ids = await idsPermisos(claves);
  const r = await prisma.$transaction(async (tx) => {
    await tx.rolPermiso.deleteMany({ where: { rolId: id } });
    await tx.rolPermiso.createMany({ data: ids.map((permisoId) => ({ rolId: id, permisoId })) });
    return tx.rol.update({ where: { id }, data: { nombre: d.nombre, descripcion: d.descripcion }, include: incluir });
  });
  const despues = formatear(r);
  await auditar(contexto(req), {
    accion: 'EDITAR', entidad: 'Rol', entidadId: id, descripcion: `Rol ${r.nombre}`, antes: formatear(antes), despues,
  });
  res.json(despues);
});

rolesRouter.delete('/:id', requierePermiso('roles', 'eliminar'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const r = await prisma.rol.findUnique({ where: { id }, include: incluir });
  if (!r) throw noEncontrado('Rol');
  if (r.esSistema) throw conflicto('No se puede eliminar un rol del sistema');
  if (r._count.usuarios > 0) throw conflicto(`El rol tiene ${r._count.usuarios} usuario(s) asignado(s)`);
  await prisma.rol.delete({ where: { id } });
  await auditar(contexto(req), { accion: 'ELIMINAR', entidad: 'Rol', entidadId: id, descripcion: `Rol ${r.nombre}`, antes: formatear(r) });
  res.status(204).end();
});
