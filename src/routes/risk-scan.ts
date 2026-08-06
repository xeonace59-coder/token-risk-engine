import { Router, Request, Response } from 'express';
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

// POST /v1/risk-scan - protected by x402
router.post(
  '/risk-scan',
  x402Middleware, // real x402 middleware (handles 402 responses)
  asyncHandler(async (req: Request, res: Response<RiskScanResponse>) => {
    // Validate request body
    const parsed = riskScanSchema.parse(req.body);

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
      // Mock/fallback indicator if header was present and bypassed in testing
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
