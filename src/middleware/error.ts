import { Request, Response, NextFunction } from 'express';
import { ErrorResponse } from '../types/index.js';
import logger from '../utils/logger.js';
import { ZodError } from 'zod';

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

  // Handle Zod validation errors as 400 Bad Request
  if (err instanceof ZodError || err.name === 'ZodError') {
    const response: ErrorResponse = {
      error: 'Validation Error',
      code: 'VALIDATION_ERROR',
      details: (err as ZodError).issues || (err as ZodError).errors || err.message,
    };
    res.status(400).json(response);
    return;
  }

  const status = 'status' in err && typeof err.status === 'number' ? (err as any).status : 500;
  const code = 'code' in err && typeof err.code === 'string' ? (err as any).code : undefined;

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
