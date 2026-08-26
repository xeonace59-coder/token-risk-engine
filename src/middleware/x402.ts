import type { RequestHandler } from 'express';
// @ts-expect-error Module resolution setting
import { paymentMiddlewareFromConfig } from '@x402/express';

const payToAddress = process.env.X402_PAY_TO || '0x6d05cb3a50279600bf5dccbcf9c8342c57b9c325';
const network = process.env.X402_NETWORK || 'eip155:196';
const price = process.env.X402_PRICE || '$5.00';

const routes = {
  '/v1/risk-scan': {
    accepts: [
      {
        scheme: 'exact',
        network,
        payTo: payToAddress,
        price,
      },
    ],
    description: 'NEXARA Token Risk Scan Service (x402 payment required)',
  },
};

export const x402Middleware: RequestHandler = paymentMiddlewareFromConfig(routes as any);
