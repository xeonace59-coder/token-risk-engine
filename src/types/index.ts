// Shared type definitions for the API

export type ScanType = "address" | "domain" | "tx";

export interface RiskScanRequest {
  target: string;
  scanType: ScanType;
  chain?: string;
}

export interface ContractControls {
  isVerified: boolean | null;
  isProxy: boolean | null;
  isUpgradeable: boolean | null;
  hasTimelock: boolean | null;
  ownerAddress: string | null;
  isOwnerRenounced: boolean | null;
  hasOwnerOnlyCriticalFunctions: boolean | null;
  canMint: boolean | null;
  canPause: boolean | null;
  canBlacklist: boolean | null;
  canModifySlippage: boolean | null;
}

export interface MarketSafety {
  liquidityUsd: number | null;
  volume24h: number | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  pairAgeDays: number | null;
  buyTaxPercent: number | null;
  sellTaxPercent: number | null;
  isHoneypot: boolean | null;
}

export interface HolderDistribution {
  holderCount: number | null;
  topHoldersPercent: number | null; // Cumulative percentage of top holders
  creatorHoldingPercent: number | null;
  ownerHoldingPercent: number | null;
}

export interface DeployerProfile {
  deployerAddress: string | null;
  deployerBalanceEth: number | null;
  deployerTxCount: number | null;
  isContractCreatedByContract: boolean | null;
}

export interface RiskEvidence {
  factor: string;
  severity: "low" | "medium" | "high" | "critical";
  message: string;
  provider: string;
}

export interface ProviderStatus {
  goplus: "ok" | "error" | "unavailable" | "skipped";
  dexscreener: "ok" | "error" | "unavailable" | "skipped";
  rpc: "ok" | "error" | "unavailable" | "skipped";
}

export interface RiskScanResponse {
  scanId: string;
  target: string;
  chain?: string;
  riskScore: number; // 0-100
  riskLevel: "low" | "medium" | "high" | "critical" | "inconclusive";
  confidence: "low" | "medium" | "high";
  dataCompleteness: "complete" | "partial" | "insufficient";
  disclaimer: string;
  details: string[];
  contractControls: ContractControls;
  marketSafety: MarketSafety;
  holderDistribution: HolderDistribution;
  deployerProfile: DeployerProfile;
  evidence: RiskEvidence[];
  providerStatus: ProviderStatus;
  warnings: string[];
  errors: string[];
  timestamp: string; // ISO 8601
  x402Payment?: {
    verified: true;
    asset: string;
    amount: string;
  };
}

export interface HealthResponse {
  status: "ok";
  timestamp: number;
}

export interface ErrorResponse {
  error: string;
  code?: string;
  details?: unknown;
}

// x402 payment context (provided by @x402/express)
export interface PaymentContext {
  verified: boolean;
  asset?: string;
  amount?: string;
}

// Provider Interfaces
export interface TokenSecurityData {
  isVerified: boolean | null;
  isProxy: boolean | null;
  isUpgradeable: boolean | null;
  hasTimelock: boolean | null;
  ownerAddress: string | null;
  isOwnerRenounced: boolean | null;
  hasOwnerOnlyCriticalFunctions: boolean | null;
  canMint: boolean | null;
  canPause: boolean | null;
  canBlacklist: boolean | null;
  canModifySlippage: boolean | null;
  buyTaxPercent: number | null;
  sellTaxPercent: number | null;
  isHoneypot: boolean | null;
  holderCount: number | null;
  topHoldersPercent: number | null;
  creatorHoldingPercent: number | null;
  ownerHoldingPercent: number | null;
}

export interface MarketData {
  liquidityUsd: number | null;
  volume24h: number | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  pairAgeDays: number | null;
}

export interface ChainData {
  hasCode: boolean;
  deployerAddress: string | null;
  deployerBalanceEth: number | null;
  deployerTxCount: number | null;
}

export interface TokenSecurityProvider {
  fetchTokenSecurity(chain: string, address: string): Promise<TokenSecurityData>;
}

export interface MarketDataProvider {
  fetchMarketData(chain: string, address: string): Promise<MarketData>;
}

export interface ChainDataProvider {
  fetchChainData(chain: string, address: string): Promise<ChainData>;
}
