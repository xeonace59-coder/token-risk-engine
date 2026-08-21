import { getEnv } from '../config/env.js';
import {
  TokenSecurityProvider,
  MarketDataProvider,
  ChainDataProvider,
  TokenSecurityData,
  MarketData,
  ChainData,
} from '../types/index.js';
import logger from '../utils/logger.js';

const env = getEnv();

/**
 * Generic fetch helper with timeout and bounded exponential backoff retry.
 */
export async function fetchWithRetry(
  url: string,
  options: RequestInit = {},
  retries: number = env.MAX_RETRIES,
  backoffMs: number = 200,
  timeoutMs: number = env.REQUEST_TIMEOUT_MS
): Promise<Response> {
  let attempt = 0;
  while (attempt <= retries) {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });

      clearTimeout(id);

      // If rate limited, wait longer before retry if attempts remain
      if (response.status === 429 && attempt < retries) {
        const delay = backoffMs * Math.pow(2, attempt) * (1 + Math.random() * 0.1);
        logger.warn(`Rate limit (429) hit for ${url}. Retrying in ${Math.round(delay)}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        attempt++;
        continue;
      }

      // If server error, retry
      if (response.status >= 500 && attempt < retries) {
        const delay = backoffMs * Math.pow(2, attempt) * (1 + Math.random() * 0.1);
        logger.warn(`Server error (${response.status}) for ${url}. Retrying in ${Math.round(delay)}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        attempt++;
        continue;
      }

      return response;
    } catch (err: any) {
      clearTimeout(id);
      if (attempt === retries) {
        throw err;
      }
      const delay = backoffMs * Math.pow(2, attempt) * (1 + Math.random() * 0.1);
      logger.warn(`Fetch error for ${url}: ${err.message || err}. Retrying in ${Math.round(delay)}ms...`);
      await new Promise((resolve) => setTimeout(resolve, delay));
      attempt++;
    }
  }

  throw new Error(`Fetch failed for ${url} after ${retries} retries`);
}

/**
 * GoPlus Token Security Provider implementation.
 */
export class GoPlusTokenSecurityProvider implements TokenSecurityProvider {
  private baseUrl: string;
  private apiKey: string;

  constructor(baseUrl = env.GOPLUS_BASE_URL, apiKey = env.GOPLUS_API_KEY) {
    this.baseUrl = baseUrl;
    this.apiKey = apiKey;
  }

  private getChainId(chain: string): string {
    const normalized = chain.toLowerCase();
    if (normalized === 'ethereum' || normalized === 'eth' || normalized === '1') {
      return '1';
    }
    if (normalized === 'base' || normalized === '8453') {
      return '8453';
    }
    throw new Error(`Unsupported chain: ${chain}`);
  }

  async fetchTokenSecurity(chain: string, address: string): Promise<TokenSecurityData> {
    const chainId = this.getChainId(chain);
    const targetAddress = address.toLowerCase();

    // Build URL
    let url = `${this.baseUrl}/api/v1/token_security/${chainId}?contract_addresses=${targetAddress}`;
    if (this.apiKey) {
      url += `&Authorization=${this.apiKey}`;
    }

    logger.info(`Fetching GoPlus Token Security for address ${targetAddress} on chain ${chainId}`);

    const response = await fetchWithRetry(url);
    if (!response.ok) {
      throw new Error(`GoPlus API returned HTTP error: ${response.status} ${response.statusText}`);
    }

    const payload = await response.json();
    if ((payload as any).code !== 1 || !(payload as any).result) {
      throw new Error(`GoPlus API returned error: ${(payload as any).message || 'Unknown error'}`);
    }

    const tokenData = (payload as any).result[targetAddress] || (payload as any).result[address];
    if (!tokenData) {
      throw new Error(`No security results found for target ${targetAddress}`);
    }

    // Helper to parse numeric values safely
    const parseFloatSafe = (val: any): number | null => {
      if (val === undefined || val === null || val === '') return null;
      const num = parseFloat(val);
      return isNaN(num) ? null : num;
    };

    const parseIntSafe = (val: any): number | null => {
      if (val === undefined || val === null || val === '') return null;
      const num = parseInt(val, 10);
      return isNaN(num) ? null : num;
    };

    const parseBoolSafe = (val: any): boolean | null => {
      if (val === undefined || val === null || val === '') return null;
      if (val === '1' || val === 1 || val === true || val === 'true') return true;
      if (val === '0' || val === 0 || val === false || val === 'false') return false;
      return null;
    };

    // Calculate top holders cumulative percent
    let topHoldersPercent: number | null = null;
    if (Array.isArray(tokenData.holders)) {
      const topPct = tokenData.holders
        .slice(0, 10) // top 10 holders
        .reduce((sum: number, h: any) => sum + (parseFloatSafe(h.percent) || 0), 0);
      topHoldersPercent = topPct > 0 ? parseFloat(topPct.toFixed(2)) : 0;
    }

    return {
      isVerified: parseBoolSafe(tokenData.is_open_source),
      isProxy: parseBoolSafe(tokenData.is_proxy),
      isUpgradeable: parseBoolSafe(tokenData.is_proxy), // typically upgradeable if proxy
      hasTimelock: parseBoolSafe(tokenData.is_upgradeable) === false ? null : null, // placeholders or fallback
      ownerAddress: tokenData.owner_address || null,
      isOwnerRenounced: tokenData.owner_address === '0x0000000000000000000000000000000000000000' || !tokenData.owner_address,
      hasOwnerOnlyCriticalFunctions: parseBoolSafe(tokenData.owner_change_balance) || parseBoolSafe(tokenData.slippage_modifiable) || parseBoolSafe(tokenData.transfer_pausable),
      canMint: parseBoolSafe(tokenData.is_mintable),
      canPause: parseBoolSafe(tokenData.transfer_pausable),
      canBlacklist: parseBoolSafe(tokenData.is_blacklisted),
      canModifySlippage: parseBoolSafe(tokenData.slippage_modifiable),
      buyTaxPercent: parseFloatSafe(tokenData.buy_tax) !== null ? parseFloatSafe(tokenData.buy_tax)! * 100 : null, // GoPlus taxes are usually in decimal e.g. 0.05 for 5%
      sellTaxPercent: parseFloatSafe(tokenData.sell_tax) !== null ? parseFloatSafe(tokenData.sell_tax)! * 100 : null,
      isHoneypot: parseBoolSafe(tokenData.is_honeypot) || parseBoolSafe(tokenData.cannot_buy) || parseBoolSafe(tokenData.cannot_sell_all),
      holderCount: parseIntSafe(tokenData.holder_count),
      topHoldersPercent,
      creatorHoldingPercent: parseFloatSafe(tokenData.creator_percent),
      ownerHoldingPercent: parseFloatSafe(tokenData.owner_percent),
    };
  }
}

/**
 * DexScreener Market Data Provider implementation.
 */
export class DexScreenerMarketDataProvider implements MarketDataProvider {
  private baseUrl: string;

  constructor(baseUrl = env.DEXSCREENER_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  async fetchMarketData(chain: string, address: string): Promise<MarketData> {
    const targetAddress = address.toLowerCase();
    const url = `${this.baseUrl}/dex/tokens/${targetAddress}`;

    logger.info(`Fetching DexScreener market data for token ${targetAddress}`);

    const response = await fetchWithRetry(url);
    if (!response.ok) {
      throw new Error(`DexScreener API returned HTTP error: ${response.status} ${response.statusText}`);
    }

    const payload = await response.json();
    if (!(payload as any).pairs || !Array.isArray((payload as any).pairs) || (payload as any).pairs.length === 0) {
      return {
        liquidityUsd: null,
        volume24h: null,
        priceUsd: null,
        marketCapUsd: null,
        fdvUsd: null,
        pairAgeDays: null,
      };
    }

    // Filter pairs by matching the target chain if necessary
    // E.g., for Ethereum look for "ethereum", for Base look for "base"
    const chainNormalized = chain.toLowerCase() === 'eth' ? 'ethereum' : chain.toLowerCase();
    const filteredPairs = (payload as any).pairs.filter(
      (p: any) => p.chainId === chainNormalized || p.chainId === chain.toLowerCase()
    );

    const pairsToUse = filteredPairs.length > 0 ? filteredPairs : (payload as any).pairs;

    // Find the pair with highest liquidity
    let bestPair = pairsToUse[0];
    let maxLiquidity = 0;

    for (const pair of pairsToUse) {
      const liq = pair.liquidity?.usd ? parseFloat(pair.liquidity.usd) : 0;
      if (liq > maxLiquidity) {
        maxLiquidity = liq;
        bestPair = pair;
      }
    }

    const liquidityUsd = bestPair.liquidity?.usd ? parseFloat(bestPair.liquidity.usd) : null;
    const volume24h = bestPair.volume?.h24 ? parseFloat(bestPair.volume.h24) : null;
    const priceUsd = bestPair.priceUsd ? parseFloat(bestPair.priceUsd) : null;
    const fdvUsd = bestPair.fdv ? parseFloat(bestPair.fdv) : null;
    const marketCapUsd = bestPair.marketCap ? parseFloat(bestPair.marketCap) : null;

    let pairAgeDays: number | null = null;
    if (bestPair.pairCreatedAt) {
      const ageMs = Date.now() - bestPair.pairCreatedAt;
      pairAgeDays = Math.max(0, parseFloat((ageMs / (1000 * 60 * 60 * 24)).toFixed(2)));
    }

    return {
      liquidityUsd,
      volume24h,
      priceUsd,
      marketCapUsd,
      fdvUsd,
      pairAgeDays,
    };
  }
}

/**
 * Standard JSON-RPC Chain Data Provider implementation using fetch.
 */
export class RpcChainDataProvider implements ChainDataProvider {
  private ethereumRpcUrl: string;
  private baseRpcUrl: string;

  constructor(ethereumRpcUrl = env.ETHEREUM_RPC_URL, baseRpcUrl = env.BASE_RPC_URL) {
    this.ethereumRpcUrl = ethereumRpcUrl;
    this.baseRpcUrl = baseRpcUrl;
  }

  private getRpcUrl(chain: string): string {
    const normalized = chain.toLowerCase();
    if (normalized === 'ethereum' || normalized === 'eth' || normalized === '1') {
      return this.ethereumRpcUrl;
    }
    if (normalized === 'base' || normalized === '8453') {
      return this.baseRpcUrl;
    }
    return '';
  }

  private async makeRpcRequest(rpcUrl: string, method: string, params: any[]): Promise<any> {
    const response = await fetchWithRetry(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method,
        params,
        id: Math.floor(Math.random() * 1000000),
      }),
    });

    if (!response.ok) {
      throw new Error(`RPC node returned status ${response.status}`);
    }

    const payload = await response.json();
    if ((payload as any).error) {
      throw new Error(`RPC error: ${(payload as any).error.message || JSON.stringify((payload as any).error)}`);
    }

    return (payload as any).result;
  }

  async fetchChainData(chain: string, address: string): Promise<ChainData> {
    const rpcUrl = this.getRpcUrl(chain);
    if (!rpcUrl) {
      logger.debug(`No RPC URL configured for chain: ${chain}. Skipping supplementary on-chain checks.`);
      return {
        hasCode: true, // assume true if we can't check
        deployerAddress: null,
        deployerBalanceEth: null,
        deployerTxCount: null,
      };
    }

    try {
      logger.info(`Fetching RPC chain data for address ${address} on chain ${chain}`);

      // Check if address has code (is a contract)
      const code = await this.makeRpcRequest(rpcUrl, 'eth_getCode', [address, 'latest']);
      const hasCode = code && code !== '0x' && code !== '0x0';

      // Standard RPC cannot easily fetch the creator address/deployer profile without scraping transactions.
      // However, we can return dummy or mock-friendly structures or skip gracefully.
      return {
        hasCode,
        deployerAddress: null,
        deployerBalanceEth: null,
        deployerTxCount: null,
      };
    } catch (err: any) {
      logger.error(`RPC Chain Data fetch error: ${err.message || err}`);
      // Fallback
      return {
        hasCode: true,
        deployerAddress: null,
        deployerBalanceEth: null,
        deployerTxCount: null,
      };
    }
  }
}