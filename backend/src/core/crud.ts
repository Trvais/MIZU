import { Router } from 'express';
import { z } from 'zod';
import { requiereAlguno, requierePermiso } from '../middlewares/auth';
import { esquemaPaginacion, idParam, paginar, queryBool, respuestaPaginada } from '../lib/utils';
import { conflicto, noEncontrado } from '../lib/errores';
import { auditar, contexto } from './auditoria.service';

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Delegado {
  findMany(a: any): Promise<any[]>;
  count(a: any): Promise<number>;
  findUnique(a: any): Promise<any>;
  create(a: any): Promise<any>;
  update(a: any): Promise<any>;
  delete(a: any): Promise<any>;
}

interface OpcionesCrud {
  delegado: Delegado;
  /** Nombre de la entidad para auditoría y mensajes, ej. 'Cliente' */
  entidad: string;
  /** Módulo de permisos, ej. 'clientes' */
  modulo: string;
  /** Permisos adicionales que habilitan la lectura (para listas desplegables de otros módulos) */
  lecturaExtra?: string[];
  esquema: z.ZodObject<any>;
  buscarEn: string[];
  orden: Record<string, 'asc' | 'desc'>;
  etiqueta: (r: any) => string;
}

/** Router CRUD estándar: listar (paginado), ver, crear, editar, activar/desactivar y eliminar */
export function crudRouter(o: OpcionesCrud): Router {
  const r = Router();
  const lectura = requiereAlguno(`${o.modulo}:ver`, ...(o.lecturaExtra ?? []));

  r.get('/', lectura, async (req, res) => {
    const p = esquemaPaginacion.extend({ activo: queryBool }).parse(req.query);
    const where = {
      ...(p.activo !== undefined ? { activo: p.activo } : {}),
      ...(p.q ? { OR: o.buscarEn.map((c) => ({ [c]: { contains: p.q, mode: 'insensitive' } })) } : {}),
    };
    const [data, total] = await Promise.all([
      o.delegado.findMany({ where, orderBy: o.orden, ...paginar(p) }),
      o.delegado.count({ where }),
    ]);
    res.json(respuestaPaginada(data, total, p));
  });

  r.get('/:id', lectura, async (req, res) => {
    const { id } = idParam.parse(req.params);
    const reg = await o.delegado.findUnique({ where: { id } });
    if (!reg) throw noEncontrado(o.entidad);
    res.json(reg);
  });

  r.post('/', requierePermiso(o.modulo, 'crear'), async (req, res) => {
    const datos = o.esquema.parse(req.body);
    const reg = await o.delegado.create({ data: datos });
    await auditar(contexto(req), { accion: 'CREAR', entidad: o.entidad, entidadId: reg.id, descripcion: o.etiqueta(reg), despues: reg });
    res.status(201).json(reg);
  });

  r.put('/:id', requierePermiso(o.modulo, 'editar'), async (req, res) => {
    const { id } = idParam.parse(req.params);
    const datos = o.esquema.partial().parse(req.body);
    const antes = await o.delegado.findUnique({ where: { id } });
    if (!antes) throw noEncontrado(o.entidad);
    const reg = await o.delegado.update({ where: { id }, data: datos });
    await auditar(contexto(req), { accion: 'EDITAR', entidad: o.entidad, entidadId: id, descripcion: o.etiqueta(reg), antes, despues: reg });
    res.json(reg);
  });

  r.patch('/:id/estado', requierePermiso(o.modulo, 'editar'), async (req, res) => {
    const { id } = idParam.parse(req.params);
    const { activo } = z.object({ activo: z.boolean() }).parse(req.body);
    const reg = await o.delegado.update({ where: { id }, data: { activo } });
    await auditar(contexto(req), { accion: activo ? 'ACTIVAR' : 'DESACTIVAR', entidad: o.entidad, entidadId: id, descripcion: o.etiqueta(reg) });
    res.json(reg);
  });

  r.delete('/:id', requierePermiso(o.modulo, 'eliminar'), async (req, res) => {
    const { id } = idParam.parse(req.params);
    const antes = await o.delegado.findUnique({ where: { id } });
    if (!antes) throw noEncontrado(o.entidad);
    try {
      await o.delegado.delete({ where: { id } });
    } catch (e: any) {
      if (e?.code === 'P2003') {
        throw conflicto(`No se puede eliminar porque tiene movimientos o registros asociados. Puede desactivarlo en su lugar.`);
      }
      throw e;
    }
    await auditar(contexto(req), { accion: 'ELIMINAR', entidad: o.entidad, entidadId: id, descripcion: o.etiqueta(antes), antes });
    res.status(204).end();
  });

  return r;
}
