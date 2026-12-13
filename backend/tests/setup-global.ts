import 'dotenv/config';
import { execSync } from 'node:child_process';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { seedBase, ADMIN_EMAIL, ADMIN_PASSWORD } from '../prisma/seed-base';

/**
 * Prepara la base de pruebas (mizu_test) sin borrar datos:
 * aplica migraciones pendientes, carga los datos base (idempotente) y deja al
 * administrador con la contraseña inicial. Las pruebas crean sus propios datos
 * con códigos únicos, por lo que pueden ejecutarse repetidamente.
 */
export default async function () {
  const url = process.env.DATABASE_URL_TEST ?? 'postgresql://mizu:mizu@localhost:5434/mizu_test?schema=public';
  if (!/test/i.test(new URL(url).pathname) || url === process.env.DATABASE_URL) {
    throw new Error(`DATABASE_URL_TEST debe apuntar a una base de pruebas distinta (recibido: ${url})`);
  }
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: '1' },
    stdio: 'pipe',
  });
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  await seedBase(prisma);
  await prisma.usuario.update({
    where: { email: ADMIN_EMAIL },
    data: { passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10), debeCambiarPassword: true, activo: true },
  });
  await prisma.$disconnect();
}
