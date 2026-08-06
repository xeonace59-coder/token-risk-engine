# 402x Platform Integration and Payment Guide

This document describes how our On-Chain Token Risk Scanning Agent implements the **x402 Payment Required** standard (v2) to protect its risk scanning API from unpaid usage.

## Overview

We use the `@x402/express` middleware to protect the `/v1/risk-scan` endpoint. Every valid risk scanning request requires a valid payment proof signature.

---

## Required Environment Configuration

The following variables configure the x402 payment requirements at application startup:

- `X402_PAYMENT_URL`: The payment processing URL endpoint. This is where clients resolve invoices.
- `X402_AMOUNT`: Required token payment amount (integer, e.g. `100`).
- `X402_ASSET`: Payment token asset name (e.g. `usdc`, `eth`).

---

## The x402 Protocol Flow

When a client makes a POST request to `/v1/risk-scan`:

### 1. Request with No or Invalid Payment Proof
If the request is missing a `Payment-Signature` header, or if the signature cannot be validated by the `@x402/express` middleware, the server will block execution and respond with:

- **Status Code**: `402 Payment Required`
- **Headers**:
  - `Payment-Required`: `<X402_PAYMENT_URL>`
  - `Pay-To`: `<payment-address>`
  - `Amount`: `<X402_AMOUNT> <X402_ASSET>`
  - `Accept`: `application/json`

### 2. Request with Valid Payment Proof
If the client submits a valid payment proof in the `Payment-Signature` header:
- The `@x402/express` middleware verifies the proof.
- It attaches the verified payment context (asset, amount, transaction hash) to the Express Request object (`req.payment`).
- The request handler executes, calls the provider-backed Risk Engine, and appends a confirmation of payment details inside the response's `x402Payment` field:
  ```json
  {
    "scanId": "scan_...",
    "target": "0x...",
    "riskScore": 15,
    "x402Payment": {
      "verified": true,
      "asset": "usdc",
      "amount": "100"
    }
  }
  ```

---

## Free Endpoints

To support discovery, health, and developer diagnostics, the following endpoints are intentionally exempted from payment protection:
- `GET /health` (System monitoring and status check)
- `GET /openapi.json` (OpenAPI schema access)

---

## Local Testing Procedure

### Testing Unpaid Requests
You can test the 402 rejection using standard curl or Postman:

```bash
curl -X POST http://localhost:3000/v1/risk-scan \
  -H "Content-Type: application/json" \
  -d '{"target": "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2", "scanType": "address"}'
```

**Expected Response**:
- Status: `402 Payment Required`
- Headers contain `Payment-Required` and `Amount`.

---

## Provider Costs & API Rate Limits

When exposing this service in production, you should expect the following third-party provider limits:

1. **GoPlus Token Security API**:
   - Public Free Tier: 30 requests per minute per IP.
   - For high volume, configure `GOPLUS_API_KEY` to increase capacity.
2. **DexScreener API**:
   - Free access with no API key requirement.
   - Rate limit: 300 requests per minute.
3. **RPC Nodes (Etherscan, Alchemy, Infura)**:
   - Configurable via `ETHEREUM_RPC_URL` and `BASE_RPC_URL`.
   - Ensure you use a plan matching your expected daily scan volume.
