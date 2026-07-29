import { Router, Request, Response } from 'express';
import { RiskScanRequest, RiskScanResponse } from '../types/index.js';
import { z } from 'zod';
import { assessRisk } from '../services/risk-engine.js';
import { PaymentContext } from '../types/index.js';
import { x402Middleware } from '../middleware/x402.js';
import { asyncHandler } from '../utils/async.js';

const router = Router();

// Zod schema for request validation
const riskScanSchema = z.object({
  target: z.string().min(1, 'Target is required'),
  scanType: z.enum(['address', 'domain', 'tx']),
});

// POST /v1/risk-scan - protected by x402
router.post(
  '/risk-scan',
  x402Middleware, // real x402 middleware (handles 402 responses)
  asyncHandler(async (req: Request<{}, RiskScanResponse, RiskScanRequest>, res: Response<RiskScanResponse>) => {
    // Validate request body
    const parsed = riskScanSchema.parse(req.body);

    // Call deterministic risk engine
    const result = assessRisk(parsed.target, parsed.scanType);

    // If x402 payment was verified, we can include that info (optional metadata)
    // The middleware may attach payment info to req (check @x402/express docs)
    // For now, we'll just return the standard response; x402 metadata can be added if available
    res.status(200).json(result);
  })
);

export default router;
