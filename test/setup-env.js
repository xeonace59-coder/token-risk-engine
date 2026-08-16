// Test environment setup - runs before any test files
process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.PORT = process.env.PORT || '3001';
process.env.X402_PAYMENT_URL = process.env.X402_PAYMENT_URL || 'https://payments.example.com';
process.env.X402_AMOUNT = process.env.X402_AMOUNT || '100';
process.env.X402_ASSET = process.env.X402_ASSET || 'usdc';
