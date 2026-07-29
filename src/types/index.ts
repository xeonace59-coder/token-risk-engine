// Shared type definitions for the API

export type ScanType = "address" | "domain" | "tx";

export interface RiskScanRequest {
  target: string;
  scanType: ScanType;
}

export interface RiskScanResponse {
  scanId: string;
  target: string;
  riskScore: number; // 0-100
  riskLevel: "low" | "medium" | "high" | "critical";
  details: string[];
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
  // Additional x402 fields may include network, chain, etc.
}
