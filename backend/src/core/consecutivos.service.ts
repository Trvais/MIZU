import { Tx } from '../lib/prisma';

/** Incrementa y devuelve el siguiente valor de un consecutivo (atómico) */
export async function siguiente(tx: Tx, clave: string): Promise<number> {
  const filas = await tx.$queryRaw<{ valor: number }[]>`
    INSERT INTO "consecutivos" ("clave", "valor") VALUES (${clave}, 1)
    ON CONFLICT ("clave") DO UPDATE SET "valor" = "consecutivos"."valor" + 1
    RETURNING "valor"`;
  return Number(filas[0].valor);
}

/** Número de documento con prefijo, ej. ENT-000015 */
export async function numeroDocumento(tx: Tx, prefijo: string): Promise<string> {
  const n = await siguiente(tx, prefijo);
  return `${prefijo}-${String(n).padStart(6, '0')}`;
}

/** Número de lote de producción, ej. L-20261213-03 */
export async function numeroLote(tx: Tx, fecha: string): Promise<string> {
  const compacta = fecha.replace(/-/g, '');
  const n = await siguiente(tx, `LOTE-${compacta}`);
  return `L-${compacta}-${String(n).padStart(2, '0')}`;
}
