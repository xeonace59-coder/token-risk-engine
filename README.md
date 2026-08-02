# x402 Risk Scanning API

A minimal, production-shaped Node.js/Express service that implements the **x402 Payment Required** standard for a risk scanning endpoint.

## How Risk Scoring Works

The risk engine combines heuristic analysis with on-chain data to generate a risk score between 0 and 100, which maps to risk levels:

- **0-29**: Low risk
- **30-59**: Medium risk
- **60-79**: High risk
- **80-100**: Critical risk

### Risk Factors

#### Base Heuristic Factors (Always Applied)
These factors are applied to every address scan and form the baseline risk score:

- **Blacklist** (+50): Address found in known malicious entity blacklist
- **Recent Creation** (+10): Address created very recently (based on transaction history analysis)

#### On-Chain Contract Control Factors (When Available)
When contract data is available from the blockchain, these additional factors are applied:

- **Unverified Contract Source** (+10): Contract source code not verified on Etherscan
- **Proxy Pattern Usage** (+15): Contract uses proxy pattern (upgradeability risk)
- **Upgradeable Without Timelock** (+10): Contract is upgradeable but lacks a timelock mechanism
- **Owner-Only Functions + Owner Not Renounced** (+5): Contract has owner-only critical functions and the owner has not renounced ownership

### Data Sources

- **Heuristic Factors**: Based on address characteristics and transaction patterns (does not require external API calls)
- **Contract Control Data**: Fetched from Etherscan API (requires API key)
  - Contract verification status
  - Proxy pattern detection
  - Upgradeability status
  - Timelock presence
  - Ownership details

### Important Notes

1. **Conservative Language**: The system never states that a token is "safe" or "risk-free". A low risk score indicates lower risk relative to other tokens, not absence of risk.

2. **Data Freshness**: On-chain data is cached for performance (default 5 minutes). Cache TTL is configurable via `RISK_DATA_CACHE_TTL_SECONDS` environment variable.

3. **Rate Limiting**: External API calls are rate-limited (default 60 requests/minute) to prevent abuse of third-party services. Configuration via `RISK_DATA_RATE_LIMIT_PER_MIN`.

4. **Fallback Behavior**: When on-chain data cannot be retrieved (due to rate limits, API errors, or missing API key), the system falls back to heuristic-only scoring and logs a warning.

5. **Field Attribution**:
   - `riskScore` and `riskLevel`: Combination of heuristic and on-chain factors
   - `details`: Descriptions of all factors contributing to the score
   - `contractControls`, `marketSafety`, `holderDistribution`, `deployerProfile`: Directly from on-chain/market data providers (may be empty if data unavailable)
   - `timestamp`: When the assessment was performed
   - `scanId`: Unique identifier for this assessment

## Features

- **x402 Payment Protection**: Uses `@x402/express` to require payment before risk scans
- **Heuristic Risk Engine**: Real-world risk assessment based on common on-chain security patterns and heuristics.
- **Strict Schemas**: Zod validation for request/response types
- **Health Check**: Simple `/health` endpoint for monitoring
- **TypeScript**: Full type safety
- **Pino Logging**: Structured JSON logging
- **Tested**: Unit + integration tests with Jest

## Prerequisites

- Node.js 20+
- npm 10+

## Setup

1. **Clone and install dependencies**

```bash
npm install
```

2. **Configure environment**

Copy `.env.example` to `.env` and fill in:

```bash
cp .env.example .env
```

Required variables:
- `X402_PAYMENT_URL`: Payment endpoint URL (client will send payment proofs referencing this URL)
- `X402_AMOUNT`: Required payment amount (integer)
- `X402_ASSET`: Payment asset (e.g., `usdc`, `eth`)

Optional:
- `PORT`: Server port (default: 3000)
- `NODE_ENV`: `development` | `production` | `test`
- `LOG_LEVEL`: `trace` | `debug` | `info` | `warn` | `error` (default: `info`)

3. **Build**

```bash
npm run build
```

4. **Run**

Development (with ts-node):
```bash
npm run dev
```

Production:
```bash
npm start
```

The server will start on http://0.0.0.0:3000 by default.

## API

### Health Check

```http
GET /health
```

Response:
```json
{
  "status": "ok",
  "timestamp": 1722012345678
}
```

### Risk Scan

```http
POST /v1/risk-scan
Content-Type: application/json
Accept: application/json
Payment-Signature: <your-payment-proof>

{
  "target": "0x1234567890abcdef1234567890abcdef12345678",
  "scanType": "address"
}
```

**IMPORTANT**: This endpoint is protected by the x402 payment protocol (v2). Clients must include a valid payment proof in the `Payment-Signature` header. The legacy `X-Payment` header from v1 is deprecated and may be removed in a future release. See the [x402 spec](https://github.com/x402-foundation/x402) for details on generating payment proofs.

If no valid payment proof is provided, the server responds:

```http
HTTP/1.1 402 Payment Required
Payment-Required: <payTo-URL>
Pay-To: <payment-address>
Amount: <amount> <asset>
Accept: application/json
```

If the payment proof is valid:

```json
{
  "scanId": "scan_a1b2c3d4e5f6",
  "target": "0x1234567890abcdef1234567890abcdef12345678",
  "riskScore": 73,
  "riskLevel": "high",
  "details": [
    "Target '0x1234567890abc...' flagged in scan.",
    "High-risk patterns detected in target."
  ],
  "timestamp": "2025-07-26T15:42:10.123Z"
}
```

Response schema:
- `scanId`: string, deterministic ID based on target hash
- `target`: string, echoed from request
- `riskScore`: number, 0-100
- `riskLevel`: "low" | "medium" | "high" | "critical"
- `details`: string[] (2-4 items)
- `timestamp`: ISO 8601 string

## Testing

Run unit and integration tests:

```bash
npm test
```

Generate coverage:

```bash
npm test -- --coverage
```

**Note**: The integration tests use a mock x402 middleware to bypass payment requirements. In production-like tests, you would test the real x402 flow with a client that can generate payment proofs.

## Heuristic Risk Engine

The risk engine evaluates targets based on security heuristics (e.g., blacklists, liquidity, and transaction patterns). Unlike the previous mock version, this engine produces dynamic results based on analysis of the target's properties.

## Deployment

### Render / Railway

These platforms support Node.js apps directly:

1. Connect your repository
2. Set build command: `npm run build`
3. Set start command: `npm start`
4. Add environment variables in the dashboard
5. Deploy

### Docker (optional)

```bash
docker build -t x402-risk-api .
docker run -p 3000:3000 --env-file .env x402-risk-api
```

Sample `Dockerfile` included.

## Environment Variables Reference

| Variable          | Required | Description                           |
|-------------------|----------|---------------------------------------|
| `PORT`            | No       | Server port (default: 3000)           |
| `NODE_ENV`        | No       | `development` \| `production` \| `test` |
| `LOG_LEVEL`       | No       | Logging level (default: `info`)       |
| `X402_PAYMENT_URL`| Yes      | URL for payment processing            |
| `X402_AMOUNT`     | Yes      | Required amount (integer)             |
| `X402_ASSET`      | Yes      | Asset code (e.g., `usdc`, `eth`)      |

## Architecture

- `src/index.ts`: Entry point, validates env and starts server
- `src/server.ts`: Express app creation, middleware, routes, error handling
- `src/config/env.ts`: Zod-based env validation (fast fail at startup)
- `src/utils/logger.ts`: Pino logger setup
- `src/utils/async.ts`: Async wrapper for route handlers
- `src/middleware/error.ts`: Central error handler
- `src/middleware/x402.ts`: x402 middleware adapter
- `src/routes/health.ts`: Health check endpoint
- `src/routes/risk-scan.ts`: x402-protected risk scan endpoint
- `src/services/risk-engine.ts`: Deterministic mock risk engine
- `src/types/index.ts`: Shared TypeScript interfaces

## Next Steps

- Replace mock risk engine with actual risk analysis logic
- Add authentication/authorization
- Add request rate limiting
- Add metrics endpoint for monitoring
- Implement request logging/audit trail
- Add health checks for payment provider connectivity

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
