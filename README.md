# Pressmark

**Institution-grade Solana market intelligence, on-chain issuer verification, and live embeddable data stories powered by CoinGecko API.**

Built for **Long Tail: A CoinGecko API Hackathon on Solana (Analytics, Data & Media Track)** and aligned with **Solana Request for Startups (RFC-18: Institution-Grade Reporting OS for Solana Issuers)**.

---

## Setup

```bash
npm install
cp .env.example .env   # Optional: add your COINGECKO_API_KEY (Analyst/Pro)
npm run dev            # Starts Express + Vite on http://localhost:3000
```

Run pure quantitative logic unit tests:

```bash
npm test
```

Build for production:

```bash
npm run build
npm start
```

The production server listens on `process.env.PORT` (defaulting to `3000` locally), so it is compatible with Google Cloud Run. For Vercel, `npm run build` first bundles the local Express API dependency graph into `api/_pressmark-app.js`; the catch-all serverless function imports this generated bundle so no loose TypeScript source paths need to be resolved at runtime.

---

## How CoinGecko API is used

Pressmark uses CoinGecko REST & GeckoTerminal Solana endpoints via a cached Express proxy (`src/server/dataService.ts`) so API keys remain strictly server-side and rate limits are protected:

- **`/coins/markets`**: Live spot price, market cap, FDV, 24h/7d change, and 7-day sparklines across Solana Ecosystem Leaders, Tokenized Equities/RWA (xStocks, Ondo USDY, PYUSD), and DePIN networks.
- **`/coins/{id}/market_chart`**: Multi-timeframe historical price & volume series (`24H`, `7D`, `30D`) used to render interactive broadsheet charts and compute NYSE off-hours price discovery splits for tokenized equities.
- **`/simple/price` & `/search`**: Real-time SOL valuation for treasury audits and ticker discovery.
- **GeckoTerminal Solana On-Chain API** (`/networks/solana/trending_pools`, `/tokens/multi/{mints}`, `/tokens/{mint}/pools`, `/pools/{pool}/ohlcv`): Discovers long-tail Solana pools, DEX venue volume shares (Raydium, Orca, Meteora), pool liquidity reserves, and 24h buy/sell order flow.

When `COINGECKO_API_KEY` is configured in `.env` (or supplied per-session in Data Provenance), requests automatically route through `pro-api.coingecko.com`. Without a key, Pressmark falls back seamlessly to public CoinGecko + GeckoTerminal endpoints.

---

## How Solana is used

1. **Live Solana Mainnet-Beta JSON-RPC Verification (`src/server/dataService.ts`)**:
   - Calls `getAccountInfo` (`jsonParsed`) on any SPL mint address to verify exact decimals, total supply, **Mint Authority**, and **Freeze Authority** status (distinguishing compliance-managed RWA issuers from immutable SPL tokens).
   - Calls `getTokenLargestAccounts` to compute real-time **Top-10 and Top-1 holder concentration** shares.
   - Calls `getBalance` + `getTokenAccountsByOwner` (covering both SPL Token and Token-2022 programs) for the **Treasury Audit** view.
2. **Solana Wallet Connection & Cryptographic Brief Attestation**:
   - Connects browser wallets (`Solflare`, `Phantom`, `Backpack`) through their injected providers (`window.solflare`, `window.phantom.solana`, `window.backpack.solana`, and flagged `window.solana` providers) to audit holdings and sign message attestations.
3. **Solana Actions / Blinks (`/actions.json`, `/api/actions/attest`)**:
   - Implements the Solana Actions v2.1 specification to construct an unsigned Solana Memo Program (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) transaction anchoring a Pressmark × CoinGecko data brief snapshot on-chain.


## Deployment checks

After deploying, open `/api/health` on the same domain as the frontend. It must return JSON with `ok: true`. If it returns an HTML page or a hosting-provider 404, the frontend is not reaching the Pressmark Node API.

- **Google Cloud Run:** deploy the Node server with `npm start`. Cloud Run supplies `PORT`; Pressmark listens on it automatically. Set `COINGECKO_API_KEY` and `SOLANA_RPC_URL` as server-side environment variables when needed.
- **Vercel:** the repository includes a catch-all Node function for `/api/*` and a rewrite for `/actions.json`. Its local server modules are bundled with esbuild before Vercel packages the function. Set the same environment variables in the Vercel project and redeploy after changing them.

The frontend now reports a clear API-routing error when a host returns HTML/text instead of JSON, rather than exposing a raw JSON parse exception.
