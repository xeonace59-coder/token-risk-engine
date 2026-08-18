# x402 Risk Scanning API & Agent

A production-grade, payment-protected Node.js/Express service and Model Context Protocol (MCP) agent that implements the **x402 Payment Required** standard for advanced token risk scanning.

Optimized and packaged for seamless deployment across:
1. **OKX.ai (Onchain OS)**
2. **402x Payment Gateway**
3. **Coinbase Agent Marketplace**

## Feature Architecture

Our risk scanning agent combines advanced security heuristics with real-time on-chain data to compute a deterministic risk score between `0` and `100`.

### Real-Time Providers
1. **GoPlus Token Security Provider**: Real-time evaluation of:
   - Honeypot/sellability indicators
   - Buy and sell taxes
   - Contract verification status
   - Proxy and upgradeability indicators
   - Owner/Admin privileges & renunciation status
   - Active blacklists, mint capability, transfer pauses, and trading-control parameters
   - Creator and top-holder concentration patterns
2. **DexScreener Market Data Provider**: Parses on-chain trading pool records to obtain:
   - Liquidity depth (USD value)
   - 24h trading volume
   - Current market price
   - Market cap / FDV
   - Trading pair launch age (days)
3. **Supplementary RPC Provider**:
   - Chain ID and target address validation
   - Lightweight JSON-RPC checks (such as contract code existence)

---

## Technical Specifications

### Input Schema
All requests must submit a JSON payload containing:
- `target`: `string` (The EVM contract address, starting with `0x`)
- `scanType`: `string` (Must be `"address"`. Legacies `"domain"` and `"tx"` fall back to simulations)
- `chain`: `string` (Optional. Supported values: `"ethereum"`, `"base"`. Defaults to `"ethereum"`)

### Output Schema (`RiskScanResponse`)
The service returns a normalized, stable, backward-compatible JSON schema:

```json
{
  "scanId": "string",
  "target": "0x...",
  "chain": "ethereum|base",
  "riskScore": 0,
  "riskLevel": "low|medium|high|critical|inconclusive",
  "dataCompleteness": "complete|partial|insufficient",
  "details": ["string"],
  "contractControls": {
    "isVerified": "boolean|null",
    "isProxy": "boolean|null",
    "isUpgradeable": "boolean|null",
    "hasTimelock": "boolean|null",
    "ownerAddress": "string|null",
    "isOwnerRenounced": "boolean|null",
    "hasOwnerOnlyCriticalFunctions": "boolean|null",
    "canMint": "boolean|null",
    "canPause": "boolean|null",
    "canBlacklist": "boolean|null",
    "canModifySlippage": "boolean|null"
  },
  "marketSafety": {
    "liquidityUsd": "number|null",
    "volume24h": "number|null",
    "priceUsd": "number|null",
    "marketCapUsd": "number|null",
    "fdvUsd": "number|null",
    "pairAgeDays": "number|null",
    "buyTaxPercent": "number|null",
    "sellTaxPercent": "number|null",
    "isHoneypot": "boolean|null"
  },
  "holderDistribution": {
    "holderCount": "number|null",
    "topHoldersPercent": "number|null",
    "creatorHoldingPercent": "number|null",
    "ownerHoldingPercent": "number|null"
  },
  "deployerProfile": {
    "deployerAddress": "string|null",
    "deployerBalanceEth": "number|null",
    "deployerTxCount": "number|null",
    "isContractCreatedByContract": "boolean|null"
  },
  "evidence": [
    {
      "factor": "string",
      "severity": "low|medium|high|critical",
      "message": "string",
      "provider": "string"
    }
  ],
  "providerStatus": {
    "goplus": "ok|error|unavailable|skipped",
    "dexscreener": "ok|error|unavailable|skipped",
    "rpc": "ok|error|unavailable|skipped"
  },
  "warnings": ["string"],
  "errors": ["string"],
  "timestamp": "ISO-8601"
}
```

---

## Environment Variables Reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `3000` | Server listening port |
| `NODE_ENV` | No | `development` | Environment mode (`development`, `production`, `test`) |
| `LOG_LEVEL` | No | `info` | JSON log verbosity level (`trace`, `debug`, `info`, `warn`, `error`) |
| `X402_PAYMENT_URL`| Yes | - | Payout billing invoice/processing URL |
| `X402_AMOUNT` | Yes | - | Cost per scanning transaction (integer value) |
| `X402_ASSET` | Yes | - | Required payout token asset name (e.g. `usdc`, `eth`) |
| `GOPLUS_API_KEY` | No | `""` | Optional authorization token for GoPlus Premium API |
| `GOPLUS_BASE_URL` | No | `https://api.gopluslabs.io` | Custom GoPlus Token Security endpoint |
| `DEXSCREENER_BASE_URL`| No | `https://api.dexscreener.com`| Custom DexScreener API endpoint |
| `ETHEREUM_RPC_URL`| No | `""` | RPC Node endpoint for Ethereum Mainnet supplementary queries |
| `BASE_RPC_URL` | No | `""` | RPC Node endpoint for Base Mainnet supplementary queries |
| `REQUEST_TIMEOUT_MS`| No | `5000` | HTTP Request timeout duration for external providers |
| `MAX_RETRIES` | No | `3` | Maximum bounded exponential retry count for third-party requests |

---

---

## Render Deployment

To deploy this service on Render (or similar Web Service platform):

- **Root Directory**: Blank / repository root (`.`)
- **Build Command**: `npm install && npm run build` (or `npm install` — `postinstall` automatically executes `npm run build`)
- **Start Command**: `node dist/index.js` (or `npm start`)
- **Environment Variables**: Ensure `X402_PAYMENT_URL`, `X402_AMOUNT`, and `X402_ASSET` are configured in your Render Dashboard.

*Note: `dist/` is gitignored and compiled automatically at build time during deployment.*

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env
   ```

3. **Compile the build**
   ```bash
   npm run build
   ```

4. **Start the HTTP API Server**
   ```bash
   npm start
   ```

5. **Start as a Model Context Protocol (MCP) Server**
   ```bash
   npm run mcp
   ```

---

## Testing

Our test suite uses strict deterministic mock providers and fixtures for safe, reproducible execution in local and CI pipelines.

```bash
# Run unit and integration test suites
npm test

# Run tests with coverage reporting
npm test -- --coverage
```

To perform manual integration checks against live GoPlus and DexScreener endpoints, pass an opt-in variable:
```bash
RUN_INTEGRATION_TESTS=true npm test
```

---

## Platform Deployment & Integration Files

We isolate all platform integration files in the `/marketplace-integration` folder to protect the core engine's platform independence:

1. **OKX.ai Integration**: Expose standard REST endpoints protected by x402 payment, serving an autogenerated OpenAPI spec at `/openapi.json`. See `/marketplace-integration/OKX_AI_INTEGRATION.md`.
2. **402x Payment Gateway**: Full `@x402/express` middleware support to filter unpaid requests from running scans. See `/marketplace-integration/X402_INTEGRATION.md`.
3. **Coinbase Agent Marketplace**: Standard non-custodial HTTP API or standard MCP (Model Context Protocol) tool provider (`npm run mcp`). See `/marketplace-integration/COINBASE_AGENT_INTEGRATION.md`.

---

## Disclaimer

This agent provides analytical information about token contract characteristics and on-chain risk factors.
It does **not** constitute financial, investment, legal, or tax advice.

- The outputs are based on heuristic rules and available on-chain/market data and may be incomplete, outdated, or incorrect.
- A low risk score indicates lower assessed risk relative to other tokens in this system; it does **not** mean a token is "safe" or "risk-free".
- Nothing produced by this agent should be interpreted as a recommendation to buy, sell, or hold any token or other asset.
- You are solely responsible for evaluating the merits and risks of any transaction or investment. Always do your own research and, where appropriate, consult a qualified professional.
- By using this agent, you agree that the authors and operators are not liable for any losses or decisions made based on its outputs.

## License

MIT
