import { Request, Response, NextFunction } from 'express';
import { ErrorResponse } from '../types/index.js';
import logger from '../utils/logger.js';

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = req.requestId || req.method + ' ' + req.path;

  logger.error({
    msg: err.message,
    stack: err.stack,
    requestId,
    path: req.path,
    method: req.method,
  });

  // Let x402 middleware errors pass through (402 responses are valid, not errors)
  // Only handle non-2xx errors that our app throws

  const status = 'status' in err && typeof err.status === 'number' ? err.status : 500;
  const code = 'code' in err && typeof err.code === 'string' ? err.code : undefined;

  const response: ErrorResponse = {
    error: status === 500 ? 'Internal Server Error' : err.message,
    ...(code && { code }),
  };

  // Include details in development
  if (process.env.NODE_ENV !== 'production' && err instanceof Error) {
    response.details = { message: err.message, stack: err.stack };
  }

  res.status(status).json(response);
}
