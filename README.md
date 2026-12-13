# MIZU · Inventario y producción de agua embotellada

[![CI](https://github.com/Trvais/MIZU/actions/workflows/ci.yml/badge.svg)](https://github.com/Trvais/MIZU/actions/workflows/ci.yml)

Sistema web para controlar el inventario y la producción de una empresa de agua embotellada
con presentaciones configurables (botella 600 ml, 1.5 L, garrafón 20 L, etc.).

- **Frontend:** React 18 + Vite + TypeScript, React Router, React Query, Bootstrap 5, Font Awesome, Recharts.
- **Backend:** Node.js + Express 5 + TypeScript, Prisma ORM, validación con Zod, JWT (access + refresh) y bcrypt.
- **Base de datos:** PostgreSQL 16 en Docker.
- **Moneda:** pesos colombianos (COP), zona horaria `America/Bogota`, una sola bodega.

---

## 1. Requisitos (Windows)

| Herramienta | Versión | Descarga |
|---|---|---|
| Node.js | 20 o superior (probado con 24) | https://nodejs.org |
| Docker Desktop | reciente | https://www.docker.com/products/docker-desktop |

Docker Desktop debe estar **abierto** antes de iniciar MIZU.

## 2. Instalación (una sola vez)

Abra PowerShell o CMD en la carpeta del proyecto (`C:\Aplicativos\MIZU`) y ejecute:

```powershell
npm run setup
```

Este comando:
1. Crea `backend/.env` y `frontend/.env` a partir de los `.env.example` (con secretos JWT aleatorios).
2. Instala las dependencias de backend y frontend.
3. Levanta PostgreSQL en Docker (puerto **5434**).
4. Aplica las migraciones.
5. Carga los datos iniciales y **60 días de operación de ejemplo** (tarda cerca de un minuto).

## 3. Ejecutar

```powershell
npm run dev
```

o haga doble clic en **`iniciar.bat`** (también hace el `setup` la primera vez y abre el navegador).

- Aplicación: http://localhost:5180
- API: http://localhost:4000/api (salud: `/api/salud`)

### Usuario inicial

| Correo | Contraseña | Rol |
|---|---|---|
| `admin@mizu.local` | `Admin123*` | Administrador |

Al entrar, el sistema **obliga a cambiar la contraseña** (mín. 8 caracteres, mayúscula, minúscula y número).
Mientras no la cambie, la API rechaza cualquier otra operación.

Usuarios de ejemplo (contraseña `Mizu1234*`, también piden cambio al entrar):
`produccion@mizu.local` (Producción), `bodega@mizu.local` (Bodega), `ventas@mizu.local` (Ventas).
Elimínelos o desactívelos antes de usar el sistema en producción.

## 4. Scripts útiles (desde la raíz)

| Comando | Qué hace |
|---|---|
| `npm run setup` | Instalación completa (env, dependencias, BD, migraciones, datos) |
| `npm run dev` | Levanta BD + API (recarga automática) + frontend |
| `npm test` | Ejecuta las pruebas del backend (usa la base `mizu_test`, no toca sus datos) |
| `npm run build` | Compila backend (`backend/dist`) y frontend (`frontend/dist`) |
| `npm start` | Ejecuta la versión compilada (requiere `npm run build`) |
| `npm run typecheck` | Verifica tipos TypeScript de ambos proyectos |
| `npm run db:up` / `npm run db:down` | Inicia / detiene el contenedor de PostgreSQL |
| `npm run db:migrate` | Aplica migraciones pendientes |
| `npm run db:seed` | Carga datos base (+ ejemplo si no hay productos). `npm run -w backend db:seed -- --sin-demo` solo datos base |
| `npm run db:reset` | **Borra toda la base** y la recrea con datos de ejemplo (solo desarrollo) |
| `npm run -w backend db:studio` | Abre Prisma Studio para explorar la base |

### Integración continua

`.github/workflows/ci.yml` se ejecuta en cada push a `main`, en cada pull request y manualmente
(pestaña *Actions → CI → Run workflow*). Levanta PostgreSQL 16 como servicio y ejecuta:
verificación de tipos de backend y frontend, las pruebas del backend y el build de producción.

## 5. Módulos

| Módulo | Descripción |
|---|---|
| Login y sesión | Inicio/cierre de sesión, renovación automática de sesión, recuperar contraseña por enlace, cambio obligatorio de contraseña inicial, rutas protegidas |
| Usuarios | Crear, editar, activar/desactivar, restablecer contraseña, eliminar (solo sin movimientos) |
| Roles y permisos | Matriz de permisos por módulo y acción (ver, crear, editar, eliminar). Roles iniciales: Administrador, Producción, Bodega, Ventas |
| Productos | Producto terminado e insumos (preformas, tapas, etiquetas, garrafones, termoencogible...) con unidad, stock mínimo, costo, precio y tarifa de IVA |
| Presentaciones y catálogos | Presentaciones configurables, unidades de medida y categorías |
| Recetas | Lista de materiales por producto terminado, con costo estimado |
| Entradas | Compras a proveedores (factura, fecha, cantidades, costo) y ajustes positivos con motivo |
| Ventas y despachos | Salidas a clientes con cálculo de IVA configurable |
| Mermas y ajustes | Salidas por pérdida/daño o ajuste negativo, siempre con motivo |
| Producción | Órdenes por lote (`L-AAAAMMDD-NN`): planificada → en proceso → finalizada |
| Stock y kardex | Existencias en tiempo real, valorización, alertas de stock bajo, kardex por producto |
| Clientes / Proveedores | CRUD con datos de contacto e historial de compras / entradas |
| Dashboard | Producción por día/mes y presentación, ventas, entradas vs. salidas, top clientes, productos más vendidos, stock bajo, filtro por fechas |
| Auditoría | Quién hizo cada acción, cuándo, desde qué IP, con datos antes/después |
| Reportes | Exportación a Excel y PDF de stock, kardex, entradas, salidas, producción, clientes, proveedores y auditoría |
| Configuración | Datos de la empresa e IVA (habilitado/deshabilitado y tarifa por defecto) |

## 6. Reglas de negocio importantes

- **Movimientos transaccionales.** Cada documento (entrada, venta, merma, orden de producción) se registra
  en una sola transacción: si una línea falla, no se aplica nada.
- **Sin stock negativo.** Las filas de producto se bloquean (`SELECT … FOR UPDATE`) antes de mover
  inventario; si falta stock se responde con el detalle de lo disponible y lo requerido. Además, la base
  tiene restricciones `CHECK (stockActual >= 0)`. Hay una prueba automática con ventas simultáneas.
- **Costo promedio ponderado.** Las compras recalculan el costo promedio; la producción costea el lote con
  lo consumido y lo reparte entre las unidades realmente producidas.
- **Nada se borra.** Los documentos se **anulan** (con motivo) generando movimientos inversos, de modo
  que kardex y auditoría quedan completos. No se puede anular una compra cuya mercancía ya se consumió.
- **Producción en tres pasos.**
  - *Planificada:* calcula insumos según receta, no mueve inventario.
  - *Iniciar:* descuenta insumos (cantidades reales editables, para registrar mermas de proceso).
  - *Finalizar:* ingresa el producto terminado con la cantidad realmente producida.
  - *Cancelar:* desde cualquier estado revierte lo que se haya movido.
- **IVA configurable.** Se puede habilitar/deshabilitar y definir la tarifa por defecto (19 %). Cada producto
  terminado puede tener tarifa propia (0 %, 5 % o 19 %). Cada venta guarda subtotal, IVA y total por línea.
- **Permisos en ambos lados.** El menú y los botones se muestran según los permisos del rol, y el backend
  valida cada petición. "Eliminar" en documentos de inventario significa anular/cancelar.

## 7. Estructura

```
MIZU/
├─ docker-compose.yml        PostgreSQL 16 (puerto 5434) + base mizu_test para pruebas
├─ package.json              Workspaces y scripts generales
├─ iniciar.bat               Lanzador para Windows
├─ scripts/preparar-env.mjs  Crea los .env
├─ backend/
│  ├─ prisma/                schema.prisma, migraciones, seed (base + ejemplo)
│  ├─ src/
│  │  ├─ config/env.ts       Variables de entorno validadas con Zod
│  │  ├─ core/               inventario.service (núcleo transaccional), auditoría, consecutivos, CRUD genérico
│  │  ├─ middlewares/        autenticación, permisos, errores
│  │  ├─ modules/            auth, usuarios, roles, catalogos, productos, recetas, terceros,
│  │  │                      entradas, salidas, stock, produccion, dashboard, auditoria, configuracion
│  │  └─ reportes/           Excel (exceljs) y PDF (pdfmake)
│  └─ tests/                 Vitest + Supertest
└─ frontend/
   └─ src/
      ├─ api/                cliente axios (renovación de token), hooks React Query, tipos
      ├─ auth/               contexto de sesión, rutas protegidas, <Can>
      ├─ layouts/            barra lateral + navbar con menú desplegable de usuario
      ├─ components/         CRUD genérico, modales, filtros, exportar, avisos
      └─ pages/              una carpeta por área
```

### Modelo de datos (resumen)

`Usuario` → `Rol` ↔ `Permiso` (modulo + acción) · `RefreshToken` · `TokenRecuperacion` ·
`Configuracion` · `Unidad` · `Categoria` · `Presentacion` · `Producto` (tipo, stock, costo promedio, IVA) ·
`Receta`/`RecetaItem` · `Proveedor` · `Cliente` · `Entrada`/`EntradaDetalle` · `Salida`/`SalidaDetalle` ·
`OrdenProduccion`/`ConsumoProduccion` · `MovimientoInventario` (kardex con saldo y costo) · `Auditoria` ·
`Consecutivo` (numeración ENT-, VEN-, SAL-, lotes).

## 8. Variables de entorno

`backend/.env` (ver `backend/.env.example`):

| Variable | Descripción |
|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL |
| `DATABASE_URL_TEST` | Base para `npm test` (debe ser distinta y contener "test") |
| `PORT` | Puerto de la API (4000) |
| `CORS_ORIGIN`, `FRONTEND_URL` | URL del frontend |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Secretos de firma (generados por `setup`) |
| `JWT_ACCESS_EXPIRES`, `JWT_REFRESH_DAYS` | Vigencia: 15 min el access token, 7 días el refresh |
| `SMTP_*` | Opcional. Si `SMTP_HOST` está vacío, el enlace de recuperación se muestra en la consola del backend (y en pantalla en desarrollo) |

`frontend/.env`: `VITE_API_URL` (por defecto `/api`, vía proxy de Vite) y `VITE_PROXY_TARGET`.

## 9. Solución de problemas

- **"No se pudo conectar a PostgreSQL"**: abra Docker Desktop y ejecute `npm run db:up`.
- **Puerto 5434 ocupado**: cambie `POSTGRES_PORT` (variable de entorno) en `docker-compose.yml` y el puerto en `DATABASE_URL`/`DATABASE_URL_TEST`.
- **Puerto 5180 o 4000 ocupado**: cambie `server.port` en `frontend/vite.config.ts` o `PORT` en `backend/.env` (y `VITE_PROXY_TARGET`).
- **Volver a empezar con datos limpios**: `npm run db:reset` (borra todo).
- **Olvidé la contraseña del administrador y no hay SMTP**: use "¿Olvidó su contraseña?"; el enlace aparece en la consola del backend.
