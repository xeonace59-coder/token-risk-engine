import express, { Application, Request, Response } from 'express';
import { errorHandler } from './middleware/error.js';
import { x402Middleware } from './middleware/x402.js'; // pre-configured
import healthRouter from './routes/health.js';
import riskScanRouter from './routes/risk-scan.js';
import logger from './utils/logger.js';
import { getEnv } from './config/env.js';

const env = getEnv();

function createApp(): Application {
  const app = express();

  // Standard middleware
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Request ID middleware (for tracing)
  app.use((req, _res, next) => {
    // In production use something like express-request-id
    // For now, just attach a simple one
    req.requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    next();
  });

  // Logger middleware
  app.use((req, _res, next) => {
    logger.info({
      msg: `${req.method} ${req.path}`,
      method: req.method,
      path: req.path,
      query: req.query,
    });
    next();
  });

  // Routes
  app.use('/health', healthRouter);
  app.use('/v1', riskScanRouter);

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
