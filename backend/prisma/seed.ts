import { PrismaClient } from '@prisma/client';
import { seedBase, ADMIN_EMAIL, ADMIN_PASSWORD } from './seed-base';
import { seedDemo } from './seed-demo';

const prisma = new PrismaClient();
const sinDemo = process.argv.includes('--sin-demo') || process.env.SEED_DEMO === 'false';

async function main() {
  console.log('Sembrando datos base (permisos, roles, administrador, catálogos)...');
  await seedBase(prisma);
  if (!sinDemo) {
    console.log('Generando datos de ejemplo (puede tardar un minuto)...');
    await seedDemo(prisma);
  }
  console.log(`\nListo. Usuario inicial: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD} (se pedirá cambiar la contraseña)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
