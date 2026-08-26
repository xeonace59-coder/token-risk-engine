import type { RequestHandler } from 'express';
// @ts-expect-error Module resolution setting
import { paymentMiddlewareFromConfig } from '@x402/express';
// @ts-expect-error Module resolution setting
import { ExactEvmScheme } from '@x402/evm/exact/server';

const payToAddress = process.env.X402_PAY_TO || '0x6d05cb3a50279600bf5dccbcf9c8342c57b9c325';
const network = process.env.X402_NETWORK || 'eip155:84532';
const price = process.env.X402_PRICE || '5';

const routes = {
  'POST /risk-scan': {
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

const scheme = new ExactEvmScheme();

export const x402Middleware: RequestHandler = paymentMiddlewareFromConfig(
  routes as any,
  undefined,
  [{ network, server: scheme }]
);
