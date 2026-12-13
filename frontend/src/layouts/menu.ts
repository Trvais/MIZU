export interface ItemMenu {
  ruta: string;
  texto: string;
  icono: string;
  permiso: string | string[];
}

export interface GrupoMenu {
  titulo: string;
  icono: string;
  items: ItemMenu[];
}

/** Menú lateral: cada opción solo se muestra si el usuario tiene el permiso */
export const MENU: GrupoMenu[] = [
  {
    titulo: 'General',
    icono: 'fa-house',
    items: [{ ruta: '/', texto: 'Dashboard', icono: 'fa-gauge-high', permiso: 'dashboard:ver' }],
  },
  {
    titulo: 'Inventario',
    icono: 'fa-warehouse',
    items: [
      { ruta: '/stock', texto: 'Stock y kardex', icono: 'fa-boxes-stacked', permiso: 'stock:ver' },
      { ruta: '/entradas', texto: 'Entradas', icono: 'fa-truck-ramp-box', permiso: 'entradas:ver' },
      { ruta: '/ventas', texto: 'Ventas y despachos', icono: 'fa-cart-shopping', permiso: 'ventas:ver' },
      { ruta: '/ajustes', texto: 'Mermas y ajustes', icono: 'fa-scale-unbalanced', permiso: 'ajustes:ver' },
    ],
  },
  {
    titulo: 'Producción',
    icono: 'fa-industry',
    items: [
      { ruta: '/produccion', texto: 'Órdenes de producción', icono: 'fa-industry', permiso: 'produccion:ver' },
      { ruta: '/recetas', texto: 'Recetas', icono: 'fa-list-check', permiso: 'recetas:ver' },
    ],
  },
  {
    titulo: 'Catálogo',
    icono: 'fa-tags',
    items: [
      { ruta: '/productos', texto: 'Productos e insumos', icono: 'fa-bottle-water', permiso: 'productos:ver' },
      { ruta: '/catalogos', texto: 'Presentaciones y catálogos', icono: 'fa-tags', permiso: 'catalogos:ver' },
    ],
  },
  {
    titulo: 'Terceros',
    icono: 'fa-address-book',
    items: [
      { ruta: '/clientes', texto: 'Clientes', icono: 'fa-users', permiso: 'clientes:ver' },
      { ruta: '/proveedores', texto: 'Proveedores', icono: 'fa-truck-field', permiso: 'proveedores:ver' },
    ],
  },
  {
    titulo: 'Administración',
    icono: 'fa-gears',
    items: [
      { ruta: '/usuarios', texto: 'Usuarios', icono: 'fa-user-gear', permiso: 'usuarios:ver' },
      { ruta: '/roles', texto: 'Roles y permisos', icono: 'fa-user-shield', permiso: 'roles:ver' },
      { ruta: '/auditoria', texto: 'Auditoría', icono: 'fa-clipboard-list', permiso: 'auditoria:ver' },
      { ruta: '/configuracion', texto: 'Configuración', icono: 'fa-sliders', permiso: 'configuracion:ver' },
    ],
  },
];

/** Primera ruta a la que el usuario tiene acceso (para redirigir tras el login) */
export function rutaInicial(puedeAlguno: (...c: string[]) => boolean): string {
  for (const g of MENU) {
    for (const i of g.items) {
      if (puedeAlguno(...(Array.isArray(i.permiso) ? i.permiso : [i.permiso]))) return i.ruta;
    }
  }
  return '/sin-acceso';
}
