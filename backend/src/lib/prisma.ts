import { Prisma, PrismaClient } from '@prisma/client';

// Los Decimal de Prisma se serializan como número en las respuestas JSON
// (por defecto serían cadenas). Los montos manejados caben de sobra en un double.
(Prisma.Decimal.prototype as unknown as { toJSON: () => number }).toJSON = function (this: Prisma.Decimal) {
  return this.toNumber();
};

export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

export type Tx = Prisma.TransactionClient;
export type Db = PrismaClient | Tx;
