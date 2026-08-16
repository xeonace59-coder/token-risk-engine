import { assessRisk } from '../src/services/risk-engine.js';
import {
  TokenSecurityProvider,
  MarketDataProvider,
  ChainDataProvider,
  TokenSecurityData,
  MarketData,
  ChainData,
  ScanType,
} from '../src/types/index.js';

// Define standard mock responses
const mockDefaultSecurity: TokenSecurityData = {
  isVerified: true,
  isProxy: false,
  isUpgradeable: false,
  hasTimelock: null,
  ownerAddress: '0x0000000000000000000000000000000000000000', // renounced
  isOwnerRenounced: true,
  hasOwnerOnlyCriticalFunctions: false,
  canMint: false,
  canPause: false,
  canBlacklist: false,
  canModifySlippage: false,
  buyTaxPercent: 0,
  sellTaxPercent: 0,
  isHoneypot: false,
  holderCount: 1500,
  topHoldersPercent: 30,
  creatorHoldingPercent: 0,
  ownerHoldingPercent: 0,
};

const mockDefaultMarket: MarketData = {
  liquidityUsd: 150000,
  volume24h: 35000,
  priceUsd: 1.5,
  marketCapUsd: 1500000,
  fdvUsd: 1500000,
  pairAgeDays: 45,
};

const mockDefaultRpc: ChainData = {
  hasCode: true,
  deployerAddress: null,
  deployerBalanceEth: null,
  deployerTxCount: null,
};

// Create a helper to construct mock providers
function createMockProviders(overrides: {
  security?: Partial<TokenSecurityData> | 'error';
  market?: Partial<MarketData> | 'error';
  rpc?: Partial<ChainData> | 'error';
}) {
  const securityProvider: TokenSecurityProvider = {
    fetchTokenSecurity: async () => {
      if (overrides.security === 'error') {
        throw new Error('GoPlus Provider Error');
      }
      return { ...mockDefaultSecurity, ...overrides.security };
    },
  };

  const marketProvider: MarketDataProvider = {
    fetchMarketData: async () => {
      if (overrides.market === 'error') {
        throw new Error('DexScreener Provider Error');
      }
      return { ...mockDefaultMarket, ...overrides.market };
    },
  };

  const rpcProvider: ChainDataProvider = {
    fetchChainData: async () => {
      if (overrides.rpc === 'error') {
        throw new Error('RPC Node Provider Error');
      }
      return { ...mockDefaultRpc, ...overrides.rpc };
    },
  };

  return {
    security: securityProvider,
    market: marketProvider,
    rpc: rpcProvider,
  };
}

describe('Risk Engine - Provider Backed Tests', () => {
  const targetAddress = '0x1234567890abcdef1234567890abcdef12345678';
  const scanType: ScanType = 'address';

  it('handles valid Ethereum requests and computes low risk for perfect token', async () => {
    const providers = createMockProviders({});
    const response = await assessRisk(targetAddress, scanType, 'ethereum', providers);

    expect(response.target).toBe(targetAddress);
    expect(response.chain).toBe('ethereum');
    expect(response.riskScore).toBe(0);
    expect(response.riskLevel).toBe('low');
    expect(response.dataCompleteness).toBe('complete');
    expect(response.providerStatus.goplus).toBe('ok');
    expect(response.providerStatus.dexscreener).toBe('ok');
    expect(response.details[0]).toBe('No significant risk factors identified on-chain or in market data.');
  });

  it('handles valid Base requests and successfully maps parameters', async () => {
    const providers = createMockProviders({});
    const response = await assessRisk(targetAddress, scanType, 'base', providers);

    expect(response.chain).toBe('base');
    expect(response.riskScore).toBe(0);
    expect(response.riskLevel).toBe('low');
  });

  it('rejects invalid EVM target addresses with inconclusive result', async () => {
    const providers = createMockProviders({});
    const response = await assessRisk('0xInvalid', scanType, 'ethereum', providers);

    expect(response.riskLevel).toBe('inconclusive');
    expect(response.dataCompleteness).toBe('insufficient');
    expect(response.errors).toContain('Invalid EVM contract address format.');
  });

  it('rejects unsupported chains with inconclusive result', async () => {
    const providers = createMockProviders({});
    const response = await assessRisk(targetAddress, scanType, 'solana', providers);

    expect(response.riskLevel).toBe('inconclusive');
    expect(response.dataCompleteness).toBe('insufficient');
    expect(response.errors[0]).toContain('Unsupported blockchain');
  });

  it('handles GoPlus provider errors gracefully and falls back to partial data completeness', async () => {
    const providers = createMockProviders({ security: 'error' });
    const response = await assessRisk(targetAddress, scanType, 'ethereum', providers);

    expect(response.providerStatus.goplus).toBe('error');
    expect(response.providerStatus.dexscreener).toBe('ok');
    expect(response.dataCompleteness).toBe('partial');
    expect(response.warnings[0]).toContain('GoPlus Security data unavailable');
  });

  it('handles DexScreener provider errors gracefully and falls back to partial data completeness', async () => {
    const providers = createMockProviders({ market: 'error' });
    const response = await assessRisk(targetAddress, scanType, 'ethereum', providers);

    expect(response.providerStatus.dexscreener).toBe('error');
    expect(response.providerStatus.goplus).toBe('ok');
    expect(response.dataCompleteness).toBe('partial');
    expect(response.warnings[0]).toContain('DexScreener market data unavailable');
  });

  it('returns inconclusive if both major data providers fail', async () => {
    const providers = createMockProviders({ security: 'error', market: 'error' });
    const response = await assessRisk(targetAddress, scanType, 'ethereum', providers);

    expect(response.riskLevel).toBe('inconclusive');
    expect(response.dataCompleteness).toBe('insufficient');
    expect(response.errors[0]).toContain('Insufficient data');
  });

  it('detects Honeypot security risk and flags it as critical', async () => {
    const providers = createMockProviders({ security: { isHoneypot: true } });
    const response = await assessRisk(targetAddress, scanType, 'ethereum', providers);

    expect(response.riskScore).toBeGreaterThanOrEqual(95);
    expect(response.riskLevel).toBe('critical');
    expect(response.evidence[0]).toMatchObject({
      factor: 'Honeypot Detected',
      severity: 'critical',
    });
  });

  it('detects high buy and sell taxes and impacts score', async () => {
    const providers = createMockProviders({
      security: { buyTaxPercent: 30, sellTaxPercent: 15 },
    });
    const response = await assessRisk(targetAddress, scanType, 'ethereum', providers);

    expect(response.riskScore).toBe(30); // 20 (buy tax > 25) + 10 (sell tax > 10)
    expect(response.riskLevel).toBe('medium');
    expect(response.evidence).toHaveLength(2);
  });

  it('detects low liquidity risk', async () => {
    const providers = createMockProviders({
      market: { liquidityUsd: 3500 }, // extremadamente baja
    });
    const response = await assessRisk(targetAddress, scanType, 'ethereum', providers);

    expect(response.riskScore).toBe(25);
    // Elevated conservatively from low to medium due to low liquidity (< $50,000 USD)
    expect(response.riskLevel).toBe('medium');
    expect(response.evidence[0].factor).toBe('Extremely Low Liquidity');
  });

  it('detects proxy and upgradeability risk', async () => {
    const providers = createMockProviders({
      security: { isProxy: true, isUpgradeable: true, hasTimelock: false },
    });
    const response = await assessRisk(targetAddress, scanType, 'ethereum', providers);

    expect(response.riskScore).toBe(25); // 15 (proxy) + 10 (upgradeable without timelock)
    expect(response.evidence).toHaveLength(2);
  });

  it('detects active owner privilege risk', async () => {
    const providers = createMockProviders({
      security: { isOwnerRenounced: false, hasOwnerOnlyCriticalFunctions: true },
    });
    const response = await assessRisk(targetAddress, scanType, 'ethereum', providers);

    expect(response.riskScore).toBe(5);
    expect(response.evidence[0].factor).toBe('Owner Privileges Active');
  });

  it('detects concentrated holder risk', async () => {
    const providers = createMockProviders({
      security: { topHoldersPercent: 85 },
    });
    const response = await assessRisk(targetAddress, scanType, 'ethereum', providers);

    expect(response.riskScore).toBe(15);
    expect(response.evidence[0].factor).toBe('High Holder Concentration');
  });

  it('supports stable, backward-compatible properties in response', async () => {
    const providers = createMockProviders({});
    const response = await assessRisk(targetAddress, scanType, 'ethereum', providers);

    expect(response).toHaveProperty('scanId');
    expect(response).toHaveProperty('target');
    expect(response).toHaveProperty('riskScore');
    expect(response).toHaveProperty('riskLevel');
    expect(response).toHaveProperty('details');
    expect(response).toHaveProperty('timestamp');
  });
});
