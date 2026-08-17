import type { RequestHandler } from 'express';
import { getEnv } from '../config/env.js';

const env = getEnv();

// Import the @x402/express module (CommonJS require with narrow ESLint suppression)
// eslint-disable-next-line @typescript-eslint/no-require-imports
const x402 = require('@x402/express');

// The package exports named functions.
// Use `paymentMiddlewareFromConfig` to create middleware with our config.
let x402Middleware: RequestHandler;
if (typeof x402.paymentMiddlewareFromConfig === 'function') {
  x402Middleware = x402.paymentMiddlewareFromConfig({
    payTo: env.X402_PAYMENT_URL,
    amount: env.X402_AMOUNT,
    asset: env.X402_ASSET,
    description: 'Risk scan service (x402 payment required)',
  });
} else if (typeof x402.paymentMiddleware === 'function') {
  // Fallback: maybe it's the default export
  x402Middleware = x402.paymentMiddleware({
    payTo: env.X402_PAYMENT_URL,
    amount: env.X402_AMOUNT,
    asset: env.X402_ASSET,
    description: 'Risk scan service (x402 payment required)',
  });
} else if (typeof x402 === 'function') {
  // If the module itself is a factory function
  x402Middleware = x402({
    payTo: env.X402_PAYMENT_URL,
    amount: env.X402_AMOUNT,
    asset: env.X402_ASSET,
    description: 'Risk scan service (x402 payment required)',
  });
} else {
  throw new Error('Could not find x402 middleware function in @x402/express');
}

export { x402Middleware };
