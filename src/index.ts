import { startServer } from './server.js';
import logger from './utils/logger.js';
import { getEnv } from './config/env.js';

// Perform env validation at startup (will throw if invalid)
try {
  getEnv();
} catch (_err) {
  console.error('❌ Failed to start: invalid environment configuration');
  process.exit(1);
}

logger.info('Starting x402 Risk API...');

startServer();
