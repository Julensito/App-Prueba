import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import './db.js';
import { csrfGuard, adminConfigState } from './auth.js';
import { teamRouter } from './routes/team.js';
import { adminRouter } from './routes/admin.js';
import { HttpError } from './util.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', /^\d+$/.test(config.trustProxy) ? Number(config.trustProxy) : config.trustProxy);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'img-src': ["'self'", 'data:', 'blob:'],
          'media-src': ["'self'", 'blob:'],
          'upgrade-insecure-requests': config.isProd ? [] : null,
        },
      },
      crossOriginEmbedderPolicy: false,
      hsts: config.isProd,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));

  // HTTPS obligatorio en producción (la cámara solo funciona en contextos seguros)
  if (config.isProd) {
    app.use((req, res, next) => {
      if (req.secure || req.hostname === 'localhost') return next();
      res.redirect(301, `https://${req.get('host')}${req.originalUrl}`);
    });
  }

  app.get('/healthz', (_req, res) => res.json({ ok: true }));

  app.use('/api', csrfGuard);
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/admin', adminRouter);
  app.use('/api', teamRouter);
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Ruta no encontrada.')));

  // frontend compilado
  if (fs.existsSync(config.clientDist)) {
    app.use(express.static(config.clientDist, { index: false, maxAge: '1h' }));
    app.get(/.*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(config.clientDist, 'index.html'));
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err instanceof multer.MulterError) {
      const msg =
        err.code === 'LIMIT_FILE_SIZE'
          ? `El archivo supera el tamaño máximo permitido (${config.maxUploadMb} MB).`
          : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE'
            ? 'Puedes adjuntar como máximo 3 archivos.'
            : 'Error al recibir el archivo.';
      return res.status(413).json({ error: msg });
    }
    if ((err as { type?: string })?.type === 'entity.too.large') return res.status(413).json({ error: 'Petición demasiado grande.' });
    if ((err as { type?: string })?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Petición mal formada.' });
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor.' });
  });
  return app;
}

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`OPERACIÓN RECUPERAR LA LUZ escuchando en http://localhost:${config.port}`);
  console.log(`Datos en: ${config.dataDir}`);
  const st = adminConfigState();
  if (st !== 'ok')
    console.warn(
      st === 'weak'
        ? '⚠️  ADMIN_PASSWORD tiene menos de 10 caracteres: el acceso de administrador está desactivado.'
        : '⚠️  ADMIN_PASSWORD / ADMIN_PASSWORD_HASH no definidos: el acceso de administrador está desactivado.',
    );
});
// por encima del timeout típico de los balanceadores (60 s) para evitar cortes de conexión
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
