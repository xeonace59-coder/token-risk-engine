import { Router, Request, Response } from 'express';

const router = Router();

const openApiSpec = {
  openapi: '3.0.0',
  info: {
    title: 'x402 Token Risk Scanning API',
    description: 'A production-grade, payment-protected on-chain token risk scanning engine designed for OKX.ai, 402x, and Coinbase Agent Marketplace.',
    version: '1.0.0',
  },
  servers: [
    {
      url: 'http://localhost:3000',
      description: 'Local development server',
    },
    {
      url: 'https://onchain-risk-agent.onrender.com',
      description: 'Render production server',
    },
  ],
  paths: {
    '/health': {
      get: {
        summary: 'Health Check',
        description: 'Check the health status of the risk scanning service.',
        responses: {
          '200': {
            description: 'Service is healthy',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'ok' },
                    timestamp: { type: 'integer', example: 1722012345678 },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/v1/risk-scan': {
      post: {
        summary: 'Analyze Token Risk',
        description: 'Evaluates an EVM address, transaction, or domain against advanced security heuristics and on-chain intelligence databases. Requires an x402 payment proof signature.',
        parameters: [
          {
            name: 'Payment-Signature',
            in: 'header',
            required: true,
            description: 'The x402 payment proof signature verifying transaction payment.',
            schema: {
              type: 'string',
            },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['target', 'scanType'],
                properties: {
                  target: {
                    type: 'string',
                    description: 'The target EVM contract address (or transaction hash, or domain name).',
                    example: '0x1234567890abcdef1234567890abcdef12345678',
                  },
                  scanType: {
                    type: 'string',
                    enum: ['address', 'domain', 'tx'],
                    description: 'The type of target being scanned.',
                    example: 'address',
                  },
                  chain: {
                    type: 'string',
                    description: 'Blockchain chain of the target contract. Only Ethereum and Base mainnets are currently supported.',
                    enum: ['ethereum', 'base'],
                    default: 'ethereum',
                    example: 'ethereum',
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Risk assessment completed successfully',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/RiskScanResponse',
                },
              },
            },
          },
          '402': {
            description: 'Payment Required. Return payment request header conforming to x402 specifications.',
            headers: {
              'Payment-Required': {
                schema: { type: 'string' },
                description: 'Payment invoice URL endpoint',
              },
              'Pay-To': {
                schema: { type: 'string' },
                description: 'The payout target address',
              },
              'Amount': {
                schema: { type: 'string' },
                description: 'The cost and currency format (e.g. "100 usdc")',
              },
            },
          },
          '400': {
            description: 'Bad Request. Invalid address, malformed body, or unsupported chain.',
          },
          '500': {
            description: 'Internal Server Error',
          },
        },
      },
    },
    '/openapi.json': {
      get: {
        summary: 'OpenAPI Specification JSON',
        description: 'Returns the OpenAPI 3.0 specification for this API.',
        responses: {
          '200': {
            description: 'OpenAPI specification document',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                },
              },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      RiskScanResponse: {
        type: 'object',
        properties: {
          scanId: { type: 'string', example: 'scan_8h9c83j9_lw736f' },
          target: { type: 'string', example: '0x1234567890abcdef1234567890abcdef12345678' },
          chain: { type: 'string', example: 'ethereum' },
          riskScore: { type: 'integer', minimum: 0, maximum: 100, example: 15 },
          riskLevel: { type: 'string', enum: ['low', 'medium', 'high', 'critical', 'inconclusive'], example: 'low' },
          confidence: { type: 'string', enum: ['low', 'medium', 'high'], example: 'high' },
          dataCompleteness: { type: 'string', enum: ['complete', 'partial', 'insufficient'], example: 'complete' },
          disclaimer: {
            type: 'string',
            example: "A 'low risk' classification does NOT mean 'no risk'. Inherent trading risks, price volatility, smart contract risks, and liquidity risks remain. This analysis is educational information only and does not constitute financial, investment, or legal advice.",
          },
          details: {
            type: 'array',
            items: { type: 'string' },
            example: ['[LOW] Contract possesses active owner-only critical functions and ownership is not renounced. (Source: goplus)'],
          },
          contractControls: {
            type: 'object',
            properties: {
              isVerified: { type: 'boolean', nullable: true, example: true },
              isProxy: { type: 'boolean', nullable: true, example: false },
              isUpgradeable: { type: 'boolean', nullable: true, example: false },
              hasTimelock: { type: 'boolean', nullable: true, example: null },
              ownerAddress: { type: 'string', nullable: true, example: '0xf92b...' },
              isOwnerRenounced: { type: 'boolean', nullable: true, example: false },
              hasOwnerOnlyCriticalFunctions: { type: 'boolean', nullable: true, example: true },
              canMint: { type: 'boolean', nullable: true, example: false },
              canPause: { type: 'boolean', nullable: true, example: false },
              canBlacklist: { type: 'boolean', nullable: true, example: false },
              canModifySlippage: { type: 'boolean', nullable: true, example: false },
            },
          },
          marketSafety: {
            type: 'object',
            properties: {
              liquidityUsd: { type: 'number', nullable: true, example: 524000.5 },
              volume24h: { type: 'number', nullable: true, example: 98120 },
              priceUsd: { type: 'number', nullable: true, example: 1.25 },
              marketCapUsd: { type: 'number', nullable: true, example: 12500000 },
              fdvUsd: { type: 'number', nullable: true, example: 12500000 },
              pairAgeDays: { type: 'number', nullable: true, example: 124 },
              buyTaxPercent: { type: 'number', nullable: true, example: 0 },
              sellTaxPercent: { type: 'number', nullable: true, example: 0 },
              isHoneypot: { type: 'boolean', nullable: true, example: false },
            },
          },
          holderDistribution: {
            type: 'object',
            properties: {
              holderCount: { type: 'integer', nullable: true, example: 1450 },
              topHoldersPercent: { type: 'number', nullable: true, example: 45.2 },
              creatorHoldingPercent: { type: 'number', nullable: true, example: 2.1 },
              ownerHoldingPercent: { type: 'number', nullable: true, example: 0 },
            },
          },
          deployerProfile: {
            type: 'object',
            properties: {
              deployerAddress: { type: 'string', nullable: true, example: null },
              deployerBalanceEth: { type: 'number', nullable: true, example: null },
              deployerTxCount: { type: 'integer', nullable: true, example: null },
              isContractCreatedByContract: { type: 'boolean', nullable: true, example: null },
            },
          },
          evidence: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                factor: { type: 'string', example: 'Owner Privileges Active' },
                severity: { type: 'string', enum: ['low', 'medium', 'high', 'critical'], example: 'low' },
                message: { type: 'string', example: 'Contract possesses active owner-only critical functions and ownership is not renounced.' },
                provider: { type: 'string', example: 'goplus' },
              },
            },
          },
          providerStatus: {
            type: 'object',
            properties: {
              goplus: { type: 'string', enum: ['ok', 'error', 'unavailable', 'skipped'], example: 'ok' },
              dexscreener: { type: 'string', enum: ['ok', 'error', 'unavailable', 'skipped'], example: 'ok' },
              rpc: { type: 'string', enum: ['ok', 'error', 'unavailable', 'skipped'], example: 'skipped' },
            },
          },
          warnings: {
            type: 'array',
            items: { type: 'string' },
            example: [],
          },
          errors: {
            type: 'array',
            items: { type: 'string' },
            example: [],
          },
          timestamp: { type: 'string', format: 'date-time', example: '2025-07-26T15:42:10.123Z' },
        },
      },
    },
  },
};

router.get('/openapi.json', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  res.status(200).json(openApiSpec);
});

export default router;
export { openApiSpec };
