/**
 * Catálogo de módulos y acciones disponibles. Es la fuente única que usan
 * el seed (para crear la tabla de permisos) y la pantalla de roles.
 * En los documentos de inventario, "eliminar" equivale a anular/cancelar.
 */
export type Accion = 'ver' | 'crear' | 'editar' | 'eliminar';

export const MODULOS: { clave: string; nombre: string; acciones: Accion[] }[] = [
  { clave: 'dashboard', nombre: 'Dashboard', acciones: ['ver'] },
  { clave: 'productos', nombre: 'Productos', acciones: ['ver', 'crear', 'editar', 'eliminar'] },
  { clave: 'catalogos', nombre: 'Presentaciones y catálogos', acciones: ['ver', 'crear', 'editar', 'eliminar'] },
  { clave: 'recetas', nombre: 'Recetas (lista de materiales)', acciones: ['ver', 'editar'] },
  { clave: 'entradas', nombre: 'Entradas de inventario', acciones: ['ver', 'crear', 'eliminar'] },
  { clave: 'ventas', nombre: 'Ventas / despachos', acciones: ['ver', 'crear', 'eliminar'] },
  { clave: 'ajustes', nombre: 'Mermas y ajustes', acciones: ['ver', 'crear', 'eliminar'] },
  { clave: 'produccion', nombre: 'Producción', acciones: ['ver', 'crear', 'editar', 'eliminar'] },
  { clave: 'stock', nombre: 'Stock y kardex', acciones: ['ver'] },
  { clave: 'clientes', nombre: 'Clientes', acciones: ['ver', 'crear', 'editar', 'eliminar'] },
  { clave: 'proveedores', nombre: 'Proveedores', acciones: ['ver', 'crear', 'editar', 'eliminar'] },
  { clave: 'reportes', nombre: 'Exportar reportes', acciones: ['ver'] },
  { clave: 'auditoria', nombre: 'Auditoría', acciones: ['ver'] },
  { clave: 'usuarios', nombre: 'Usuarios', acciones: ['ver', 'crear', 'editar', 'eliminar'] },
  { clave: 'roles', nombre: 'Roles y permisos', acciones: ['ver', 'crear', 'editar', 'eliminar'] },
  { clave: 'configuracion', nombre: 'Configuración (empresa e IVA)', acciones: ['ver', 'editar'] },
];

export const ACCIONES_NOMBRE: Record<Accion, string> = {
  ver: 'Ver',
  crear: 'Crear',
  editar: 'Editar',
  eliminar: 'Eliminar / anular',
};

export const permisoClave = (modulo: string, accion: string) => `${modulo}:${accion}`;

/** Permisos por defecto de los roles del sistema */
const todos = MODULOS.flatMap((m) => m.acciones.map((a) => permisoClave(m.clave, a)));

export const ROLES_INICIALES: { nombre: string; descripcion: string; esSistema: boolean; permisos: string[] }[] = [
  {
    nombre: 'Administrador',
    descripcion: 'Acceso total al sistema',
    esSistema: true,
    permisos: todos,
  },
  {
    nombre: 'Producción',
    descripcion: 'Planifica y ejecuta órdenes de producción',
    esSistema: false,
    permisos: [
      'dashboard:ver',
      'produccion:ver', 'produccion:crear', 'produccion:editar', 'produccion:eliminar',
      'recetas:ver', 'recetas:editar',
      'productos:ver', 'catalogos:ver', 'stock:ver', 'reportes:ver',
    ],
  },
  {
    nombre: 'Bodega',
    descripcion: 'Entradas, mermas, ajustes y control de existencias',
    esSistema: false,
    permisos: [
      'dashboard:ver',
      'entradas:ver', 'entradas:crear', 'entradas:eliminar',
      'ajustes:ver', 'ajustes:crear', 'ajustes:eliminar',
      'ventas:ver',
      'productos:ver', 'productos:crear', 'productos:editar',
      'catalogos:ver', 'catalogos:crear', 'catalogos:editar',
      'proveedores:ver', 'proveedores:crear', 'proveedores:editar',
      'produccion:ver', 'recetas:ver', 'stock:ver', 'reportes:ver',
    ],
  },
  {
    nombre: 'Ventas',
    descripcion: 'Ventas, despachos y gestión de clientes',
    esSistema: false,
    permisos: [
      'dashboard:ver',
      'ventas:ver', 'ventas:crear',
      'clientes:ver', 'clientes:crear', 'clientes:editar',
      'productos:ver', 'stock:ver', 'reportes:ver',
    ],
  },
];
