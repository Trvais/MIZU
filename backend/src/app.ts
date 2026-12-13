import express, { Router } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { autenticar, exigirPasswordVigente } from './middlewares/auth';
import { manejarErrores, rutaNoEncontrada } from './middlewares/errores';
import { authRouter } from './modules/auth/auth.routes';
import { usuariosRouter } from './modules/usuarios/usuarios.routes';
import { rolesRouter } from './modules/roles/roles.routes';
import { configuracionRouter } from './modules/configuracion/configuracion.routes';
import { catalogosRouter } from './modules/catalogos/catalogos.routes';
import { productosRouter } from './modules/productos/productos.routes';
import { recetasRouter } from './modules/recetas/recetas.routes';
import { clientesRouter, proveedoresRouter } from './modules/terceros/terceros.routes';
import { entradasRouter } from './modules/entradas/entradas.routes';
import { salidasRouter } from './modules/salidas/salidas.routes';
import { stockRouter } from './modules/stock/stock.routes';
import { produccionRouter } from './modules/produccion/produccion.routes';
import { dashboardRouter } from './modules/dashboard/dashboard.routes';
import { auditoriaRouter } from './modules/auditoria/auditoria.routes';
import { reportesRouter } from './reportes/reportes.routes';

export function crearApp() {
  const app = express();
  app.set('trust proxy', 'loopback');
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()), credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  if (env.NODE_ENV === 'development') app.use(morgan('dev'));

  app.get('/api/salud', (_req, res) => {
    res.json({ estado: 'ok', servicio: 'MIZU API', fecha: new Date().toISOString() });
  });

  app.use('/api/auth', authRouter);

  // A partir de aquí todo exige sesión válida y contraseña vigente
  const api = Router();
  api.use(autenticar, exigirPasswordVigente);
  api.use('/usuarios', usuariosRouter);
  api.use('/roles', rolesRouter);
  api.use('/configuracion', configuracionRouter);
  api.use('/catalogos', catalogosRouter);
  api.use('/productos', productosRouter);
  api.use('/recetas', recetasRouter);
  api.use('/clientes', clientesRouter);
  api.use('/proveedores', proveedoresRouter);
  api.use('/entradas', entradasRouter);
  api.use('/salidas', salidasRouter);
  api.use('/stock', stockRouter);
  api.use('/produccion', produccionRouter);
  api.use('/dashboard', dashboardRouter);
  api.use('/auditoria', auditoriaRouter);
  api.use('/reportes', reportesRouter);
  app.use('/api', api);

  app.use(rutaNoEncontrada);
  app.use(manejarErrores);
  return app;
}
