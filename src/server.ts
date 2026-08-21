import express, { Application, Request, Response } from 'express';
import { errorHandler } from './middleware/error.js';
import riskScanRouter from './routes/risk-scan.js';
import openapiRouter from './routes/openapi.js';
import logger from './utils/logger.js';
import { getEnv } from './config/env.js';

const env = getEnv();

function createApp(): Application {
  const app = express();

  // Fast-path /health endpoint placed at the top before any middleware
  app.get('/health', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    res.status(200).send(JSON.stringify({ status: 'ok', timestamp: Date.now() }));
  });

  // Standard middleware
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Request ID middleware (for tracing)
  app.use((req, _res, next) => {
    req.requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    next();
  });

  // Logger middleware (skip /health)
  app.use((req, _res, next) => {
    if (req.path !== '/health') {
      logger.info({
        msg: `${req.method} ${req.path}`,
        method: req.method,
        path: req.path,
        query: req.query,
      });
    }
    next();
  });

  // Routes
  app.use('/v1', riskScanRouter);
  app.use('/', openapiRouter);

  // 404 handler
  app.use('*', (req: Request, res: Response) => {
    res.status(404).json({
      error: 'Not Found',
      code: 'ROUTE_NOT_FOUND',
      details: { path: req.path },
    });
  });

  // Error handler (must be last)
  app.use(errorHandler);

  return app;
}

export function startServer(): void {
  const app = createApp();

  const port = env.PORT;
  const host = process.env.HOST || '0.0.0.0';

  const server = app.listen(port, host, () => {
    logger.info(`🚀 Server listening on http://${host}:${port}`);
    logger.info(`Environment: ${env.NODE_ENV}`);
  });

  // Graceful shutdown
  const shutdown = (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    server.close(() => {
      logger.info('Server closed');
      process.exit(0);
    });

    // Force exit after 10 seconds
    setTimeout(() => {
      logger.error('Could not close connections in time, forcefully shutting down');
      process.exit(1);
    }, 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Handle uncaught exceptions
  process.on('uncaughtException', (err) => {
    logger.error({ msg: 'Uncaught Exception', error: err });
    shutdown('uncaughtException');
  });

  process.on('unhandledRejection', (reason: any) => {
    logger.error({ msg: 'Unhandled Rejection', reason });
    shutdown('unhandledRejection');
  });
}

export { createApp };
