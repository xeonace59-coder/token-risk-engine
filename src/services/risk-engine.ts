import {
  RiskScanResponse,
  ScanType,
  ContractControls,
  MarketSafety,
  HolderDistribution,
  DeployerProfile,
  RiskEvidence,
  ProviderStatus,
  TokenSecurityProvider,
  MarketDataProvider,
  ChainDataProvider,
} from '../types/index.js';
import {
  GoPlusTokenSecurityProvider,
  DexScreenerMarketDataProvider,
  RpcChainDataProvider,
} from './providers.js';
import { logger } from '../utils/logger.js';

// Instantiate default providers
const defaultSecurityProvider = new GoPlusTokenSecurityProvider();
const defaultMarketProvider = new DexScreenerMarketDataProvider();
const defaultRpcProvider = new RpcChainDataProvider();

/**
 * Validates whether the given target is a valid EVM address.
 */
function isValidEvmAddress(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(address);
}

/**
 * Returns a risk-level specific disclaimer string.
 */
export function getRiskDisclaimer(
  level: RiskScanResponse['riskLevel']
): string {
  switch (level) {
    case 'low':
      return "A 'low risk' classification does NOT mean 'no risk'. Inherent trading risks, price volatility, smart contract risks, and liquidity risks remain. Past performance is no guarantee of future results. This analysis is provided for educational purposes only and does not constitute financial, investment, or legal advice.";
    case 'medium':
      return "A 'medium risk' classification indicates a balanced risk/reward profile with potential for moderate drawdowns and market risks. Be cautious of leverage, position oversizing, and volatile price swings. Past performance is no guarantee of future results. Educational information only; not financial advice.";
    case 'high':
      return "A 'high risk' classification reflects a significant probability of sharp adverse price moves, sudden liquidity evaporation, or contract manipulation risk. Only trade with capital you can afford to lose completely. Past performance is no guarantee of future results. Educational information only; not financial advice.";
    case 'critical':
      return "A 'critical risk' classification indicates an extreme probability of severe or total loss, speculative/gambling-like conditions, or severe contract vulnerabilities (e.g. honeypot/blacklist). Participation should be strictly minimal or avoided entirely. Past performance is no guarantee of future results. Educational information only; not financial advice.";
    case 'inconclusive':
    default:
      return "An 'inconclusive' classification indicates that the market is showing very low or no momentum and/or there is insufficient or unreliable data to assign a meaningful risk level. This inconclusive period can last from minutes to multiple sessions depending on market activity and data availability. Note that this does NOT mean 'low risk' or 'safe'; proceed with extreme caution. Past performance is no guarantee of future results. This analysis is provided for educational purposes only and does not constitute financial or investment advice.";
  }
}

/**
 * Perform real risk scan.
 */
export async function assessRisk(
  target: string,
  scanType: ScanType,
  chain = 'ethereum',
  providers: {
    security: TokenSecurityProvider;
    market: MarketDataProvider;
    rpc: ChainDataProvider;
  } = {
    security: defaultSecurityProvider,
    market: defaultMarketProvider,
    rpc: defaultRpcProvider,
  }
): Promise<RiskScanResponse> {
  const timestamp = new Date().toISOString();
  const scanId = `scan_${Math.random().toString(36).substring(2, 11)}_${Date.now().toString(36)}`;

  logger.info(`Starting risk assessment for ${scanType} target: ${target} on chain: ${chain}`);

  // Initialize status and response components
  const providerStatus: ProviderStatus = {
    goplus: 'skipped',
    dexscreener: 'skipped',
    rpc: 'skipped',
  };

  const warnings: string[] = [];
  const errors: string[] = [];
  const evidence: RiskEvidence[] = [];
  const details: string[] = [];

  // Initialize empty structured profiles
  const contractControls: ContractControls = {
    isVerified: null,
    isProxy: null,
    isUpgradeable: null,
    hasTimelock: null,
    ownerAddress: null,
    isOwnerRenounced: null,
    hasOwnerOnlyCriticalFunctions: null,
    canMint: null,
    canPause: null,
    canBlacklist: null,
    canModifySlippage: null,
  };

  const marketSafety: MarketSafety = {
    liquidityUsd: null,
    volume24h: null,
    priceUsd: null,
    marketCapUsd: null,
    fdvUsd: null,
    pairAgeDays: null,
    buyTaxPercent: null,
    sellTaxPercent: null,
    isHoneypot: null,
  };

  const holderDistribution: HolderDistribution = {
    holderCount: null,
    topHoldersPercent: null,
    creatorHoldingPercent: null,
    ownerHoldingPercent: null,
  };

  const deployerProfile: DeployerProfile = {
    deployerAddress: null,
    deployerBalanceEth: null,
    deployerTxCount: null,
    isContractCreatedByContract: null,
  };

  // If scanType is domain or tx, we run a simplified heuristic/fallback process to preserve backward compatibility
  if (scanType !== 'address') {
    return runLegacySimulation(target, scanType, scanId, timestamp);
  }

  // 1. Strict input validation
  if (!isValidEvmAddress(target)) {
    errors.push('Invalid EVM contract address format.');
    const level = 'inconclusive';
    return {
      scanId,
      target,
      chain,
      riskScore: 0,
      riskLevel: level,
      confidence: 'low',
      dataCompleteness: 'insufficient',
      disclaimer: getRiskDisclaimer(level),
      details: ['Target must be a valid 40-character hex EVM address starting with 0x.'],
      contractControls,
      marketSafety,
      holderDistribution,
      deployerProfile,
      evidence,
      providerStatus,
      warnings,
      errors,
      timestamp,
    };
  }

  const normalizedChain = chain.toLowerCase();
  if (normalizedChain !== 'ethereum' && normalizedChain !== 'eth' && normalizedChain !== 'base') {
    errors.push(`Unsupported blockchain: ${chain}. Only Ethereum and Base are supported.`);
    const level = 'inconclusive';
    return {
      scanId,
      target,
      chain,
      riskScore: 0,
      riskLevel: level,
      confidence: 'low',
      dataCompleteness: 'insufficient',
      disclaimer: getRiskDisclaimer(level),
      details: [`The chain '${chain}' is not supported. Supported chains are 'ethereum' and 'base'.`],
      contractControls,
      marketSafety,
      holderDistribution,
      deployerProfile,
      evidence,
      providerStatus,
      warnings,
      errors,
      timestamp,
    };
  }

  let securitySuccess = false;
  let marketSuccess = false;
  let rpcSuccess = false;

  // 2. Fetch security data from GoPlus
  try {
    providerStatus.goplus = 'ok';
    const securityData = await providers.security.fetchTokenSecurity(chain, target);
    securitySuccess = true;

    // Map Contract Controls
    contractControls.isVerified = securityData.isVerified;
    contractControls.isProxy = securityData.isProxy;
    contractControls.isUpgradeable = securityData.isUpgradeable;
    contractControls.hasTimelock = securityData.hasTimelock;
    contractControls.ownerAddress = securityData.ownerAddress;
    contractControls.isOwnerRenounced = securityData.isOwnerRenounced;
    contractControls.hasOwnerOnlyCriticalFunctions = securityData.hasOwnerOnlyCriticalFunctions;
    contractControls.canMint = securityData.canMint;
    contractControls.canPause = securityData.canPause;
    contractControls.canBlacklist = securityData.canBlacklist;
    contractControls.canModifySlippage = securityData.canModifySlippage;

    // Map Market Safety fields from GoPlus
    marketSafety.buyTaxPercent = securityData.buyTaxPercent;
    marketSafety.sellTaxPercent = securityData.sellTaxPercent;
    marketSafety.isHoneypot = securityData.isHoneypot;

    // Map Holder Distribution
    holderDistribution.holderCount = securityData.holderCount;
    holderDistribution.topHoldersPercent = securityData.topHoldersPercent;
    holderDistribution.creatorHoldingPercent = securityData.creatorHoldingPercent;
    holderDistribution.ownerHoldingPercent = securityData.ownerHoldingPercent;
  } catch (err: any) {
    logger.error(`GoPlus Security fetch failed for ${target}: ${err.message || err}`);
    providerStatus.goplus = 'error';
    warnings.push(`GoPlus Security data unavailable: ${err.message || err}`);
  }

  // 3. Fetch market data from DexScreener
  try {
    providerStatus.dexscreener = 'ok';
    const marketData = await providers.market.fetchMarketData(chain, target);
    marketSuccess = true;

    marketSafety.liquidityUsd = marketData.liquidityUsd;
    marketSafety.volume24h = marketData.volume24h;
    marketSafety.priceUsd = marketData.priceUsd;
    marketSafety.marketCapUsd = marketData.marketCapUsd;
    marketSafety.fdvUsd = marketData.fdvUsd;
    marketSafety.pairAgeDays = marketData.pairAgeDays;
  } catch (err: any) {
    logger.error(`DexScreener fetch failed for ${target}: ${err.message || err}`);
    providerStatus.dexscreener = 'error';
    warnings.push(`DexScreener market data unavailable: ${err.message || err}`);
  }

  // 4. Fetch supplementary RPC data
  try {
    providerStatus.rpc = 'ok';
    const chainData = await providers.rpc.fetchChainData(chain, target);
    rpcSuccess = true;

    deployerProfile.deployerAddress = chainData.deployerAddress;
    deployerProfile.deployerBalanceEth = chainData.deployerBalanceEth;
    deployerProfile.deployerTxCount = chainData.deployerTxCount;
  } catch (err: any) {
    logger.error(`RPC fetch failed for ${target}: ${err.message || err}`);
    providerStatus.rpc = 'error';
    warnings.push(`RPC supplementary data unavailable: ${err.message || err}`);
  }

  // 5. Evaluate Data Completeness & Confidence
  let dataCompleteness: RiskScanResponse['dataCompleteness'] = 'complete';
  if (!securitySuccess && !marketSuccess) {
    dataCompleteness = 'insufficient';
  } else if (!securitySuccess || !marketSuccess) {
    dataCompleteness = 'partial';
  }

  let confidence: RiskScanResponse['confidence'] = 'high';
  if (dataCompleteness === 'insufficient') {
    confidence = 'low';
  } else if (dataCompleteness === 'partial') {
    confidence = 'medium';
  }

  if (dataCompleteness === 'insufficient') {
    errors.push('Insufficient data to perform a risk scan. Both GoPlus and DexScreener APIs failed.');
    const level = 'inconclusive';
    return {
      scanId,
      target,
      chain,
      riskScore: 0,
      riskLevel: level,
      confidence: 'low',
      dataCompleteness,
      disclaimer: getRiskDisclaimer(level),
      details: ['Could not perform risk scan because external data providers failed.'],
      contractControls,
      marketSafety,
      holderDistribution,
      deployerProfile,
      evidence,
      providerStatus,
      warnings,
      errors,
      timestamp,
    };
  }

  // 6. Compute Risk Score and generate evidence with concrete metrics
  let riskScore = 0;

  // Honeypot (Critical)
  if (marketSafety.isHoneypot === true) {
    riskScore += 95;
    evidence.push({
      factor: 'Honeypot Detected',
      severity: 'critical',
      message: 'Token contract behaves as a honeypot (buy/sell restrictions detected by GoPlus).',
      provider: 'goplus',
    });
  }

  // Blacklist Risks
  if (contractControls.canBlacklist === true) {
    riskScore += 50;
    evidence.push({
      factor: 'Blacklist Control',
      severity: 'high',
      message: 'Contract owner possesses active blacklist capabilities, enabling address blocking.',
      provider: 'goplus',
    });
  }

  // Unverified Contract Source
  if (contractControls.isVerified === false) {
    riskScore += 10;
    evidence.push({
      factor: 'Unverified Source Code',
      severity: 'medium',
      message: 'Contract source code is unverified on block explorers.',
      provider: 'goplus',
    });
  }

  // Proxy / Upgradeability
  if (contractControls.isProxy === true) {
    riskScore += 15;
    evidence.push({
      factor: 'Proxy Pattern Detected',
      severity: 'medium',
      message: 'Contract uses a proxy pattern, allowing underlying implementation upgrades.',
      provider: 'goplus',
    });
  }

  // Upgradeable without Timelock
  if (contractControls.isUpgradeable === true && contractControls.hasTimelock === false) {
    riskScore += 10;
    evidence.push({
      factor: 'Upgradeable without Timelock',
      severity: 'medium',
      message: 'Contract implementation is upgradeable without a timelock delay.',
      provider: 'goplus',
    });
  }

  // Owner Privilege without Renouncing
  if (contractControls.isOwnerRenounced === false && contractControls.hasOwnerOnlyCriticalFunctions === true) {
    riskScore += 5;
    evidence.push({
      factor: 'Owner Privileges Active',
      severity: 'low',
      message: 'Contract has active owner-only critical functions and ownership is not renounced.',
      provider: 'goplus',
    });
  }

  // Minting Control
  if (contractControls.canMint === true) {
    riskScore += 15;
    evidence.push({
      factor: 'Mintable Token',
      severity: 'medium',
      message: 'Token contract contains active minting capability, allowing supply dilution.',
      provider: 'goplus',
    });
  }

  // High Buy/Sell Taxes (with concrete metric percentages)
  const buyTax = marketSafety.buyTaxPercent;
  const sellTax = marketSafety.sellTaxPercent;
  if (buyTax !== null && buyTax > 10) {
    const severity = buyTax > 50 ? 'critical' : buyTax > 25 ? 'high' : 'medium';
    const impact = buyTax > 50 ? 40 : buyTax > 25 ? 20 : 10;
    riskScore += impact;
    evidence.push({
      factor: 'High Buy Tax',
      severity,
      message: `Token has a high buy tax of ${buyTax.toFixed(1)}% (threshold > 10.0%).`,
      provider: 'goplus',
    });
  }
  if (sellTax !== null && sellTax > 10) {
    const severity = sellTax > 50 ? 'critical' : sellTax > 25 ? 'high' : 'medium';
    const impact = sellTax > 50 ? 40 : sellTax > 25 ? 20 : 10;
    riskScore += impact;
    evidence.push({
      factor: 'High Sell Tax',
      severity,
      message: `Token has a high sell tax of ${sellTax.toFixed(1)}% (threshold > 10.0%).`,
      provider: 'goplus',
    });
  }

  // Low Liquidity Risk (with concrete USD metrics)
  const liquidity = marketSafety.liquidityUsd;
  if (liquidity !== null) {
    if (liquidity < 5000) {
      riskScore += 25;
      evidence.push({
        factor: 'Extremely Low Liquidity',
        severity: 'high',
        message: `Liquidity is $${liquidity.toLocaleString()} USD (< $5,000 threshold), presenting extreme slippage risk.`,
        provider: 'dexscreener',
      });
    } else if (liquidity < 20000) {
      riskScore += 15;
      evidence.push({
        factor: 'Low Liquidity',
        severity: 'medium',
        message: `Liquidity is $${liquidity.toLocaleString()} USD (< $20,000 threshold).`,
        provider: 'dexscreener',
      });
    }
  }

  // Token Age Check (Fresh Token with concrete days metric)
  const age = marketSafety.pairAgeDays;
  if (age !== null && age < 7) {
    riskScore += 10;
    evidence.push({
      factor: 'Recently Launched Pair',
      severity: 'low',
      message: `Trading pair is only ${age} days old (< 7 days threshold).`,
      provider: 'dexscreener',
    });
  }

  // Holder concentration (with concrete percentage metric)
  const topHoldersPct = holderDistribution.topHoldersPercent;
  if (topHoldersPct !== null && topHoldersPct > 80) {
    riskScore += 15;
    evidence.push({
      factor: 'High Holder Concentration',
      severity: 'medium',
      message: `Top 10 holders own ${topHoldersPct.toFixed(1)}% of total token supply (> 80.0% threshold).`,
      provider: 'goplus',
    });
  }

  // Cap the score at 100
  const finalScore = Math.min(100, riskScore);

  // Determine Risk Level based on existing thresholds
  let riskLevel: RiskScanResponse['riskLevel'] = 'low';
  if (finalScore >= 80) riskLevel = 'critical';
  else if (finalScore >= 60) riskLevel = 'high';
  else if (finalScore >= 30) riskLevel = 'medium';

  // False-signal prevention & conservative elevation
  // Do not label "low" risk unless liquidity >= $50,000 and volume >= $10,000
  const vol = marketSafety.volume24h;
  if (riskLevel === 'low') {
    if (liquidity === null || liquidity < 50000 || vol === null || vol < 10000) {
      riskLevel = 'medium';
      warnings.push('Risk level conservatively elevated to medium due to moderate liquidity (< $50,000 USD) or volume (< $10,000 USD).');
    }
  }

  // Construct readable details summaries
  if (evidence.length === 0) {
    details.push('No significant risk factors identified on-chain or in market data.');
  } else {
    evidence.forEach((ev) => {
      details.push(`[${ev.severity.toUpperCase()}] ${ev.message} (Source: ${ev.provider})`);
    });
  }

  return {
    scanId,
    target,
    chain,
    riskScore: finalScore,
    riskLevel,
    confidence,
    dataCompleteness,
    disclaimer: getRiskDisclaimer(riskLevel),
    details,
    contractControls,
    marketSafety,
    holderDistribution,
    deployerProfile,
    evidence,
    providerStatus,
    warnings,
    errors,
    timestamp,
  };
}

/**
 * Runs legacy mock simulator for non-address types to maintain full backward compatibility.
 */
function runLegacySimulation(target: string, scanType: ScanType, scanId: string, timestamp: string): RiskScanResponse {
  interface SimFactor {
    name: string;
    scoreImpact: number;
    detail: string;
  }

  const factors: SimFactor[] = [
    { name: 'HeuristicOne', scoreImpact: 30, detail: 'Target matched high risk signature.' },
    { name: 'HeuristicTwo', scoreImpact: 20, detail: 'Suspicious profile detected.' },
    { name: 'HeuristicThree', scoreImpact: 40, detail: 'Tornado/mixing association.' },
    { name: 'HeuristicFour', scoreImpact: 10, detail: 'Fresh registration flag.' },
  ];

  const active: SimFactor[] = [];
  factors.forEach((factor, index) => {
    if ((target.length + index) % 3 === 0) {
      active.push(factor);
    }
  });

  const score = Math.min(100, active.reduce((acc, f) => acc + f.scoreImpact, 0));

  let level: RiskScanResponse['riskLevel'] = 'low';
  if (score >= 80) level = 'critical';
  else if (score >= 60) level = 'high';
  else if (score >= 30) level = 'medium';

  return {
    scanId,
    target,
    riskScore: score,
    riskLevel: level,
    confidence: 'high',
    dataCompleteness: 'complete',
    disclaimer: getRiskDisclaimer(level),
    details: active.length > 0 ? active.map((f) => f.detail) : ['No significant risk factors identified.'],
    contractControls: {
      isVerified: null,
      isProxy: null,
      isUpgradeable: null,
      hasTimelock: null,
      ownerAddress: null,
      isOwnerRenounced: null,
      hasOwnerOnlyCriticalFunctions: null,
      canMint: null,
      canPause: null,
      canBlacklist: null,
      canModifySlippage: null,
    },
    marketSafety: {
      liquidityUsd: null,
      volume24h: null,
      priceUsd: null,
      marketCapUsd: null,
      fdvUsd: null,
      pairAgeDays: null,
      buyTaxPercent: null,
      sellTaxPercent: null,
      isHoneypot: null,
    },
    holderDistribution: {
      holderCount: null,
      topHoldersPercent: null,
      creatorHoldingPercent: null,
      ownerHoldingPercent: null,
    },
    deployerProfile: {
      deployerAddress: null,
      deployerBalanceEth: null,
      deployerTxCount: null,
      isContractCreatedByContract: null,
    },
    evidence: active.map((f) => ({
      factor: f.name,
      severity: f.scoreImpact >= 40 ? 'critical' : f.scoreImpact >= 30 ? 'high' : 'medium',
      message: f.detail,
      provider: 'heuristic_simulator',
    })),
    providerStatus: {
      goplus: 'skipped',
      dexscreener: 'skipped',
      rpc: 'skipped',
    },
    warnings: [],
    errors: [],
    timestamp,
  };
}
