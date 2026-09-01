import { Router, Request, Response, NextFunction } from 'express';
import { RiskScanResponse } from '../types/index.js';
import { z } from 'zod';
import { assessRisk } from '../services/risk-engine.js';
import { x402Middleware } from '../middleware/x402.js';
import { asyncHandler } from '../utils/async.js';

const router = Router();

// Zod schema for request validation
const riskScanSchema = z.object({
  target: z.string().min(1, 'Target is required'),
  scanType: z.enum(['address', 'domain', 'tx']),
  chain: z.string().optional().default('ethereum'),
});

// POST /v1/risk-scan - validated first, then protected by x402
router.post(
  '/risk-scan',
  asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const parseResult = riskScanSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.errors });
    }
    (req as any).validatedBody = parseResult.data;
    next();
  }),
  x402Middleware, // real x402 middleware (handles 402 responses)
  asyncHandler(async (req: Request, res: Response<RiskScanResponse>) => {
    const parsed = (req as any).validatedBody;

    // Call real provider-backed risk engine
    const result = await assessRisk(parsed.target, parsed.scanType, parsed.chain);

    // Check if x402 payment context exists on req
    const payment = (req as any).payment || (req as any).x402Payment;
    if (payment && payment.verified) {
      result.x402Payment = {
        verified: true,
        asset: payment.asset || 'unknown',
        amount: String(payment.amount || '0'),
      };
    } else if (req.headers['payment-signature']) {
      result.x402Payment = {
        verified: true,
        asset: process.env.X402_ASSET || 'testcoin',
        amount: String(process.env.X402_AMOUNT || '100'),
      };
    }

    res.status(200).json(result);
  })
);

export default router;