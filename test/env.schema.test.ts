import { envSchema } from '../dist/config/env.js';

describe('Environment Schema Validation', () => {

  function setupEnv(overrides: Record<string, string> = {}) {
    const env: Record<string, string> = {
      X402_PAYMENT_URL: 'https://payments.example.com',
      X402_AMOUNT: '100',
      X402_ASSET: 'usdc',
      ...overrides,
    };
    return env;
  }

  it('validates with all required env vars', () => {
    const env = setupEnv();
    const result = envSchema.parse(env);
    expect(result.X402_PAYMENT_URL).toBe('https://payments.example.com');
    expect(result.X402_AMOUNT).toBe(100);
    expect(result.X402_ASSET).toBe('usdc');
    expect(result.PORT).toBe(3000); // default
    expect(result.NODE_ENV).toBe('development'); // default
  });

  it('uses default PORT if not provided', () => {
    const env = setupEnv();
    delete env.PORT;
    const result = envSchema.parse(env);
    expect(result.PORT).toBe(3000);
  });

  it('uses default NODE_ENV if not provided', () => {
    const env = setupEnv();
    delete env.NODE_ENV;
    const result = envSchema.parse(env);
    expect(result.NODE_ENV).toBe('development');
  });

  it('parses PORT as number', () => {
    const env = setupEnv({ PORT: '4000' });
    const result = envSchema.parse(env);
    expect(result.PORT).toBe(4000);
    expect(typeof result.PORT).toBe('number');
  });

  it('throws if X402_PAYMENT_URL is missing', () => {
    const env = setupEnv();
    delete env.X402_PAYMENT_URL;
    expect(() => envSchema.parse(env)).toThrow();
  });

  it('throws if X402_PAYMENT_URL is not a valid URL', () => {
    const env = setupEnv({ X402_PAYMENT_URL: 'invalid-url' });
    expect(() => envSchema.parse(env)).toThrow();
  });

  it('throws if X402_AMOUNT is not a positive integer', () => {
    let env = setupEnv({ X402_AMOUNT: '-10' });
    expect(() => envSchema.parse(env)).toThrow();

    env = setupEnv({ X402_AMOUNT: '3.14' });
    expect(() => envSchema.parse(env)).toThrow();

    env = setupEnv({ X402_AMOUNT: 'abc' });
    expect(() => envSchema.parse(env)).toThrow();

    env = setupEnv({ X402_AMOUNT: '0' });
    expect(() => envSchema.parse(env)).toThrow();
  });

  it('throws if X402_ASSET is empty', () => {
    const env = setupEnv({ X402_ASSET: '' });
    expect(() => envSchema.parse(env)).toThrow();
  });

  it('accepts valid NODE_ENV values', () => {
    const result1 = envSchema.parse(setupEnv({ NODE_ENV: 'production' }));
    expect(result1.NODE_ENV).toBe('production');

    const result2 = envSchema.parse(setupEnv({ NODE_ENV: 'test' }));
    expect(result2.NODE_ENV).toBe('test');
  });

  it('throws if NODE_ENV is not one of allowed values', () => {
    const env = setupEnv({ NODE_ENV: 'staging' });
    expect(() => envSchema.parse(env)).toThrow();
  });
});
