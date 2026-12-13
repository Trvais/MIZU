import { env } from './config/env';
import { crearApp } from './app';
import { prisma } from './lib/prisma';

async function iniciar() {
  try {
    await prisma.$connect();
  } catch (e) {
    console.error('No se pudo conectar a PostgreSQL. ¿Está corriendo Docker? (npm run db:up)');
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
  const app = crearApp();
  const servidor = app.listen(env.PORT, () => {
    console.log(`MIZU API escuchando en http://localhost:${env.PORT}/api`);
  });

  const cerrar = async () => {
    servidor.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', cerrar);
  process.on('SIGTERM', cerrar);
}

iniciar();
