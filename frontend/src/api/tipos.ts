export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  rolId: number;
  rol: string;
  debeCambiarPassword: boolean;
  permisos: string[];
}

export interface SesionRespuesta {
  accessToken: string;
  usuario: Usuario;
}

export interface Paginado<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type TipoProducto = 'PRODUCTO_TERMINADO' | 'INSUMO';

export interface Ref {
  id: number;
  nombre: string;
}

export interface Producto {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  tipo: TipoProducto;
  categoriaId: number | null;
  unidadId: number;
  presentacionId: number | null;
  stockMinimo: number;
  stockActual: number;
  costoPromedio: number;
  precioVenta: number;
  ivaPorcentaje: number | null;
  activo: boolean;
  categoria?: Ref | null;
  unidad?: { id: number; codigo: string; nombre: string };
  presentacion?: Ref | null;
  receta?: { id: number; _count: { items: number } } | null;
  valorInventario?: number;
  estadoStock?: 'ok' | 'bajo' | 'agotado';
}

export interface Cliente {
  id: number;
  tipoDocumento: string;
  documento: string;
  nombre: string;
  contacto: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  ciudad: string | null;
  activo: boolean;
}

export interface Proveedor {
  id: number;
  documento: string;
  razonSocial: string;
  contacto: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  ciudad: string | null;
  activo: boolean;
}

export interface LineaDoc {
  id: number;
  productoId: number;
  cantidad: number;
  costoUnitario: number;
  subtotal: number;
  precioUnitario?: number;
  ivaPorcentaje?: number;
  valorIva?: number;
  total?: number;
  producto: { id: number; codigo: string; nombre: string; unidad: { codigo: string } };
}

export interface Entrada {
  id: number;
  numero: string;
  tipo: 'COMPRA' | 'AJUSTE_POSITIVO';
  fecha: string;
  documento: string | null;
  motivo: string | null;
  observaciones: string | null;
  total: number;
  estado: 'ACTIVA' | 'ANULADA';
  motivoAnulacion: string | null;
  anuladaEn: string | null;
  createdAt: string;
  proveedor?: { id?: number; documento?: string; razonSocial: string } | null;
  usuario?: { nombre: string };
  detalles?: LineaDoc[];
  _count?: { detalles: number };
}

export type TipoSalida = 'VENTA' | 'MERMA' | 'AJUSTE_NEGATIVO';

export interface Salida {
  id: number;
  numero: string;
  tipo: TipoSalida;
  fecha: string;
  documento: string | null;
  motivo: string | null;
  observaciones: string | null;
  subtotal: number;
  iva: number;
  total: number;
  costoTotal: number;
  estado: 'ACTIVA' | 'ANULADA';
  motivoAnulacion: string | null;
  anuladaEn: string | null;
  createdAt: string;
  cliente?: { id?: number; documento?: string; nombre: string } | null;
  usuario?: { nombre: string };
  detalles?: LineaDoc[];
  _count?: { detalles: number };
}

export type EstadoProduccion = 'PLANIFICADA' | 'EN_PROCESO' | 'FINALIZADA' | 'CANCELADA';

export interface OrdenProduccion {
  id: number;
  lote: string;
  productoId: number;
  cantidadPlanificada: number;
  cantidadProducida: number | null;
  fechaPlanificada: string;
  fechaInicio: string | null;
  fechaFin: string | null;
  fechaProduccion: string | null;
  estado: EstadoProduccion;
  observaciones: string | null;
  motivoCancelacion: string | null;
  costoTotal: number;
  costoUnitario: number;
  createdAt: string;
  producto: {
    id?: number;
    codigo: string;
    nombre: string;
    stockActual?: number;
    unidad: { codigo: string };
    presentacion: { id?: number; nombre: string } | null;
  };
  usuario?: { nombre: string };
  consumos?: {
    id: number;
    insumoId: number;
    cantidadTeorica: number;
    cantidadReal: number | null;
    costoUnitario: number;
    insumo: { id: number; codigo: string; nombre: string; stockActual: number; costoPromedio: number; unidad: { codigo: string } };
  }[];
}

export interface Rol {
  id: number;
  nombre: string;
  descripcion: string | null;
  esSistema: boolean;
  usuarios: number;
  permisos: string[];
}

export interface Configuracion {
  nombreEmpresa: string;
  nit: string | null;
  direccion: string | null;
  telefono: string | null;
  email: string | null;
  ciudad: string | null;
  ivaHabilitado: boolean;
  ivaPorDefecto: number;
}
