import type { RequestHandler } from 'express';
import { getEnv } from '../config/env.js';
const x402Module = require('@x402/express');

const env = getEnv();
const x402 = x402Module as any;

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
