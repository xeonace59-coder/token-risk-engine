import type { RequestHandler } from 'express';
import { getEnv } from '../config/env.js';
// @ts-expect-error Module resolution setting
import * as x402Module from '@x402/express';

const env = getEnv();
const x402 = x402Module as any;

const routes = {
  '/v1/risk-scan': {
    accepts: [
      {
        scheme: 'exact',
        network: env.X402_NETWORK,
        payTo: env.X402_PAYMENT_URL,
        price: String(env.X402_AMOUNT),
      },
    ],
    description: 'Risk scan service (x402 payment required)',
  },
};

let x402Middleware: RequestHandler;
if (typeof x402.paymentMiddlewareFromConfig === 'function') {
  x402Middleware = x402.paymentMiddlewareFromConfig(routes);
} else if (typeof x402.paymentMiddleware === 'function') {
  x402Middleware = x402.paymentMiddleware(routes);
} else if (typeof x402 === 'function') {
  x402Middleware = x402(routes);
} else {
  throw new Error('Could not find x402 middleware function in @x402/express');
}

export { x402Middleware };
