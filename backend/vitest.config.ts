import 'dotenv/config';
import { defineConfig } from 'vitest/config';

const urlPruebas = process.env.DATABASE_URL_TEST ?? 'postgresql://mizu:mizu@localhost:5434/mizu_test?schema=public';

export default defineConfig({
  test: {
    globalSetup: './tests/setup-global.ts',
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: urlPruebas,
      DATABASE_URL_TEST: urlPruebas,
      JWT_ACCESS_SECRET: 'secreto-de-acceso-para-pruebas-123',
      JWT_REFRESH_SECRET: 'secreto-de-refresco-para-pruebas-123',
      SMTP_HOST: '',
    },
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 120000,
  },
});
