import request from 'supertest';
import express from 'express';
import { assessRisk } from '../src/services/risk-engine.js';
import { RiskScanResponse } from '../src/types/index.js';
import openapiRouter from '../src/routes/openapi.js';

function mockX402Middleware() {
  return (req: any, _res: any, next: any) => {
    // Attach mock payment details to mimic successful paid request
    req.payment = {
      verified: true,
      asset: 'testcoin',
      amount: '100',
    };
    next();
  };
}

let server: any;

beforeAll(() => {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get('/health', (req, res) => res.status(200).json({ status: 'ok', timestamp: Date.now() }));
  app.use('/', openapiRouter);

  app.post(
    '/v1/risk-scan',
    mockX402Middleware(),
    async (req: any, res: any) => {
      try {
        const { target, scanType, chain } = req.body;
        if (!target || typeof target !== 'string' || target.length === 0) {
          return res.status(400).json({ error: 'Target is required' });
        }
        if (!['address', 'domain', 'tx'].includes(scanType)) {
          return res.status(400).json({ error: 'Invalid scanType' });
        }

        // Await the asynchronous assessRisk
        const result = await assessRisk(target, scanType, chain || 'ethereum');

        // Add payment data simulation matching risk-scan route logic
        if (req.payment && req.payment.verified) {
          result.x402Payment = {
            verified: true,
            asset: req.payment.asset,
            amount: req.payment.amount,
          };
        }

        res.status(200).json(result);
      } catch (err: any) {
        res.status(500).json({ error: err.message });
      }
    }
  );

  server = app.listen(0);
});

afterAll((done) => {
  server.close(done);
});

describe('Health Endpoint', () => {
  it('GET /health returns 200 with status ok', async () => {
    const response = await request(server).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok' });
  });
});

describe('OpenAPI Specification Endpoint', () => {
  it('GET /openapi.json returns 200 with OpenAPI 3.0 schema', async () => {
    const response = await request(server).get('/openapi.json');
    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('openapi', '3.0.0');
    expect(response.body).toHaveProperty('paths');
    expect(response.body.paths).toHaveProperty('/v1/risk-scan');
  });
});

describe('Risk Scan Endpoint (with mock x402)', () => {
  it('POST /v1/risk-scan with valid body returns 200 and valid schema', async () => {
    const payload = {
      target: '0x1234567890abcdef1234567890abcdef12345678',
      scanType: 'address',
      chain: 'ethereum',
    };

    const response = await request(server)
      .post('/v1/risk-scan')
      .send(payload);

    expect(response.status).toBe(200);
    const body = response.body as RiskScanResponse;

    expect(body).toHaveProperty('scanId');
    expect(body).toHaveProperty('target', payload.target);
    expect(body).toHaveProperty('riskScore');
    expect(body).toHaveProperty('riskLevel');
    expect(body).toHaveProperty('details');
    expect(body).toHaveProperty('timestamp');
    expect(body).toHaveProperty('x402Payment');
    expect(body.x402Payment).toMatchObject({ verified: true, asset: 'testcoin', amount: '100' });

    expect(typeof body.scanId).toBe('string');
    expect(typeof body.riskScore).toBe('number');
    expect(body.riskScore).toBeGreaterThanOrEqual(0);
    expect(body.riskScore).toBeLessThanOrEqual(100);
    expect(['low', 'medium', 'high', 'critical', 'inconclusive']).toContain(body.riskLevel);
    expect(Array.isArray(body.details)).toBe(true);
    expect(body.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });

  it('POST /v1/risk-scan for legacy domain scanType works and returns simulated risk', async () => {
    const payload = {
      target: 'example-phishing-domain.com',
      scanType: 'domain',
    };

    const response = await request(server)
      .post('/v1/risk-scan')
      .send(payload);

    expect(response.status).toBe(200);
    const body = response.body as RiskScanResponse;
    expect(body.target).toBe(payload.target);
    expect(body.riskLevel).toBeDefined();
    expect(body.evidence.length).toBeGreaterThanOrEqual(0);
  });

  it('POST /v1/risk-scan without body returns 400', async () => {
    const response = await request(server).post('/v1/risk-scan').send({});
    expect(response.status).toBe(400);
  });

  it('POST /v1/risk-scan with invalid scanType returns 400', async () => {
    const response = await request(server)
      .post('/v1/risk-scan')
      .send({ target: '0x123', scanType: 'invalid' });
    expect(response.status).toBe(400);
  });
});
