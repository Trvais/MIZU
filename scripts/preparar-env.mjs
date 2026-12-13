// Crea los archivos .env a partir de .env.example si todavía no existen.
// Genera secretos JWT aleatorios para el backend.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

const raiz = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

for (const carpeta of ['backend', 'frontend']) {
  const ejemplo = join(raiz, carpeta, '.env.example');
  const destino = join(raiz, carpeta, '.env');
  if (existsSync(destino)) {
    console.log(`[env] ${carpeta}/.env ya existe, no se modifica.`);
    continue;
  }
  let contenido = readFileSync(ejemplo, 'utf8');
  contenido = contenido
    .replace(/^JWT_ACCESS_SECRET=.*$/m, `JWT_ACCESS_SECRET=${randomBytes(32).toString('hex')}`)
    .replace(/^JWT_REFRESH_SECRET=.*$/m, `JWT_REFRESH_SECRET=${randomBytes(32).toString('hex')}`);
  writeFileSync(destino, contenido);
  console.log(`[env] Creado ${carpeta}/.env`);
}
