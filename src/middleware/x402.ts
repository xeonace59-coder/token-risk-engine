import type { RequestHandler } from 'express';
// @ts-expect-error Module resolution setting
import { paymentMiddleware, x402ResourceServer } from '@okxweb3/x402-express';
// @ts-expect-error Module resolution setting
import { ExactEvmScheme } from '@okxweb3/x402-evm/exact/server';
import { OKXFacilitatorClient } from '@okxweb3/x402-core';

const NETWORK = process.env.X402_NETWORK || 'eip155:196';
const PAY_TO = process.env.X402_PAY_TO || '0x6d05cb3a50279600bf5dccbcf9c8342c57b9c325';
const PRICE = process.env.X402_PRICE || '$1.00';

const facilitatorClient = new OKXFacilitatorClient({
  apiKey: process.env.OKX_API_KEY || 'dummy_api_key',
  secretKey: process.env.OKX_SECRET_KEY || 'dummy_secret_key',
  passphrase: process.env.OKX_PASSPHRASE || 'dummy_passphrase',
});

const resourceServer = new x402ResourceServer(facilitatorClient);
resourceServer.register(NETWORK, new ExactEvmScheme());

export const x402Middleware: RequestHandler = paymentMiddleware(
  {
    'POST /risk-scan': {
      accepts: [
        {
          scheme: 'exact',
          network: NETWORK,
          payTo: PAY_TO,
          price: PRICE,
        },
      ],
      description: 'NEXARA Token Risk Scan Service (x402 payment required)',
      mimeType: 'application/json',
    },
  },
  resourceServer
);
