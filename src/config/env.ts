import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  // Server
  PORT: z.string().transform(Number).pipe(z.number().positive()).default('3000'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.string().optional(),

  // x402 Configuration
  X402_PAYMENT_URL: z.string().url('Must be a valid URL'),
  X402_AMOUNT: z.string().transform(Number).pipe(z.number().positive()).refine(val => Number.isInteger(val), {
    message: 'Must be an integer',
  }),
  X402_ASSET: z.string().min(1, 'Asset cannot be empty'),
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

