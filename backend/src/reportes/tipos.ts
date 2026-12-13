export type FormatoColumna = 'texto' | 'numero' | 'dinero' | 'fecha' | 'fechaHora';

export interface Columna {
  titulo: string;
  clave: string;
  formato?: FormatoColumna;
  ancho?: number;
}

export interface Reporte {
  titulo: string;
  subtitulo?: string;
  columnas: Columna[];
  filas: Record<string, unknown>[];
  /** Fila de totales opcional (mismas claves que las columnas) */
  totales?: Record<string, unknown>;
  empresa?: string;
}
