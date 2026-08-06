# Coinbase Agent Marketplace Integration Guide

This document describes how to submit and integrate the On-Chain Token Risk Scanning Agent into the **Coinbase Agent Marketplace**.

## Overview

The Coinbase Agent Marketplace accommodates specialized blockchain agents. Our On-Chain Token Risk Scanning Agent is perfectly suited because it:
- **Exposes critical risk intelligence** for Ethereum and Base tokens.
- **Is strictly non-custodial and read-only**: The agent does not execute trades, manage funds, request private keys, or sign transactions.
- **Integrates natively** via OpenAPI 3.0 or the Model Context Protocol (MCP).

---

## Agent Profile

- **Title**: `On-Chain Token Risk Scan Agent`
- **Developer**: `xeonace59-coder`
- **Capabilities**:
  - Full Honeypot and Sellability analysis.
  - Buy/Sell Tax calculations.
  - Proxy & Contract upgradeability pattern detection.
  - Mint, pause, and blacklist administrative rights evaluation.
  - Liquidity depth and trading volume tracking.
  - Cumulative top holder concentration checking.
- **Environment**: Node.js v20+ / TypeScript
- **Supported Chains**:
  - `Ethereum Mainnet` (using Chain ID `1`)
  - `Base Mainnet` (using Chain ID `8453`)

---

## Integration Channels

### 1. Model Context Protocol (MCP) Adapter

Coinbase Agent Marketplace and LLMs can interact with our agent as an MCP Tool Provider over stdin/stdout:
- **Build Command**: `npm run build`
- **Start Command**: `npm run mcp`
- **Exposed MCP Tool**: `scan_token_risk`

#### Input Schema
```json
{
  "type": "object",
  "properties": {
    "target": {
      "type": "string",
      "description": "EVM Token Contract Address to evaluate (starting with 0x)."
    },
    "chain": {
      "type": "string",
      "description": "Target blockchain. Options: 'ethereum', 'base'. Defaults to 'ethereum'."
    }
  },
  "required": ["target"]
}
```

---

### 2. Standard HTTP OpenAPI 3.0 Service

For standard web hooks or assistant-plugin models, import our fully documented OpenAPI definition:
- **OpenAPI Endpoint**: `https://<your-deployed-domain>/openapi.json`
- **Base Endpoint**: `https://<your-deployed-domain>/v1/risk-scan`

---

## Security and Compliance Safeguards

To prevent potential platform security flags, our agent implements strict compliance boundaries:
1. **No Wallet Signing**: No private-key imports, wallet-secret variables, or signing mechanisms are supported.
2. **Deterministic & Explainable Scoring**: Every risk score (0-100) is deterministically compiled with clear evidence and source references mapped directly to either GoPlus or DexScreener under the `evidence` field.
3. **No Custodial Capabilities**: The agent cannot interact with any trading routers (e.g. Uniswap Router) or move funds.
4. **Input Sanitization**: Addresses are strictly validated against `/^0x[a-fA-F0-9]{40}$/`. Invalid addresses immediately terminate with an `inconclusive` result and a detailed validation error message.

---

## Steps for Marketplace Submission

1. **Host the Agent Service**: Deploy the web app onto a hosting provider (e.g. Render).
2. **Set Environment Variables**: Set the required `X402_PAYMENT_URL`, `X402_AMOUNT`, and `X402_ASSET` for payment protection, and optional RPC URLs in your deployment dashboard.
3. **Submit the OpenAPI Spec**: Provide `https://<your-deployed-domain>/openapi.json` to the Coinbase Agent submission portal.
4. **Submit MCP Details**: For MCP-compatible assistant clients, configure the agent command line:
   ```json
   {
     "name": "scan_token_risk",
     "command": "node",
     "args": ["dist/mcp-server.js"],
     "env": {
       "GOPLUS_BASE_URL": "https://api.gopluslabs.io",
       "DEXSCREENER_BASE_URL": "https://api.dexscreener.com"
     }
   }
   ```
