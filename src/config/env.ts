import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  // Server
  PORT: z.string().transform(Number).pipe(z.number().positive()).default('3000'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.string().optional(),

  // x402 Configuration
  X402_PAYMENT_URL: z.string().url('Must be a valid URL').optional().default('https://token-risk-engine.onrender.com'),
  X402_AMOUNT: z.string().transform(Number).pipe(z.number().positive()).optional().default('5'),
  X402_ASSET: z.string().min(1, 'Asset cannot be empty').optional().default('USD'),
  X402_NETWORK: z.string().default('eip155:196'),
  X402_PAY_TO: z.string().optional().default('0x6d05cb3a50279600bf5dccbcf9c8342c57b9c325'),

  // Provider APIs Configuration
  GOPLUS_API_KEY: z.string().optional().default(''),
  GOPLUS_BASE_URL: z.string().url('Must be a valid URL').default('https://api.gopluslabs.io'),
  DEXSCREENER_BASE_URL: z.string().url('Must be a valid URL').default('https://api.dexscreener.com'),
  ETHEREUM_RPC_URL: z.string().url('Must be a valid URL').or(z.literal('')).optional().default(''),
  BASE_RPC_URL: z.string().url('Must be a valid URL').or(z.literal('')).optional().default(''),
  REQUEST_TIMEOUT_MS: z.string().transform(Number).pipe(z.number().positive()).default('5000'),
  MAX_RETRIES: z.string().transform(Number).pipe(z.number().nonnegative()).default('3'),
});

type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (cachedEnv) {
    return cachedEnv;
  }

  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error('❌ Invalid environment configuration:');
    result.error.issues.forEach(issue => {
      const path = issue.path.join('.');
      console.error(`  - ${path}: ${issue.message}`);
    });
    throw new Error('Invalid environment configuration. Application startup aborted.');
  }

  cachedEnv = result.data;
  return cachedEnv;
}

export { envSchema };
