import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { MODULOS, ROLES_INICIALES, permisoClave } from '../src/lib/permisos';

export const ADMIN_EMAIL = 'admin@mizu.local';
export const ADMIN_PASSWORD = 'Admin123*';

/**
 * Datos mínimos para operar: permisos, roles, usuario administrador,
 * configuración, unidades, categorías y presentaciones. Es idempotente.
 */
export async function seedBase(prisma: PrismaClient) {
  // Permisos
  for (const m of MODULOS) {
    for (const accion of m.acciones) {
      await prisma.permiso.upsert({
        where: { modulo_accion: { modulo: m.clave, accion } },
        create: { modulo: m.clave, accion, descripcion: `${m.nombre}: ${accion}` },
        update: { descripcion: `${m.nombre}: ${accion}` },
      });
    }
  }
  const permisos = await prisma.permiso.findMany();
  const idPorClave = new Map(permisos.map((p) => [permisoClave(p.modulo, p.accion), p.id]));

  // Roles (solo se asignan permisos si el rol es nuevo, o si es el de sistema)
  for (const r of ROLES_INICIALES) {
    const existente = await prisma.rol.findUnique({ where: { nombre: r.nombre } });
    const rol = existente ?? (await prisma.rol.create({ data: { nombre: r.nombre, descripcion: r.descripcion, esSistema: r.esSistema } }));
    if (!existente || r.esSistema) {
      await prisma.rolPermiso.deleteMany({ where: { rolId: rol.id } });
      await prisma.rolPermiso.createMany({
        data: r.permisos.map((c) => ({ rolId: rol.id, permisoId: idPorClave.get(c)! })),
      });
    }
  }

  // Administrador inicial (debe cambiar la contraseña al entrar)
  const admin = await prisma.rol.findUniqueOrThrow({ where: { nombre: 'Administrador' } });
  await prisma.usuario.upsert({
    where: { email: ADMIN_EMAIL },
    create: {
      nombre: 'Administrador MIZU',
      email: ADMIN_EMAIL,
      passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10),
      rolId: admin.id,
      debeCambiarPassword: true,
    },
    update: {},
  });

  await prisma.configuracion.upsert({
    where: { id: 1 },
    create: { id: 1, nombreEmpresa: 'MIZU Agua Embotellada S.A.S.', nit: '900.123.456-7', ciudad: 'Bogotá D.C.', ivaHabilitado: true, ivaPorDefecto: 19 },
    update: {},
  });

  const unidades = [
    ['UND', 'Unidad'], ['PACA', 'Paca'], ['CAJA', 'Caja'], ['ROLLO', 'Rollo'], ['KG', 'Kilogramo'], ['MILLAR', 'Millar'],
  ];
  for (const [codigo, nombre] of unidades) {
    await prisma.unidad.upsert({ where: { codigo }, create: { codigo, nombre }, update: {} });
  }

  const categorias = [
    ['Agua embotellada', 'Producto terminado'], ['Preformas', 'Preformas PET para soplado'], ['Botellas', 'Botellas y envases'],
    ['Tapas', 'Tapas y tapones'], ['Etiquetas', 'Etiquetas termoencogibles y adhesivas'], ['Garrafones', 'Garrafones retornables'],
    ['Termoencogible', 'Película para empaque en pacas'], ['Otros insumos', 'Sellos, químicos y varios'],
  ];
  for (const [nombre, descripcion] of categorias) {
    await prisma.categoria.upsert({ where: { nombre }, create: { nombre, descripcion }, update: {} });
  }

  const presentaciones: [string, number, string][] = [
    ['Botella 600 ml', 600, 'ml'], ['Botella 1.5 L', 1.5, 'L'], ['Garrafón 20 L', 20, 'L'],
  ];
  for (const [nombre, capacidad, unidadCapacidad] of presentaciones) {
    await prisma.presentacion.upsert({ where: { nombre }, create: { nombre, capacidad, unidadCapacidad }, update: {} });
  }
}
