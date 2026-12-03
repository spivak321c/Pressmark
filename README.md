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
   - Connects browser wallets (`Phantom`, `Solflare`, `Backpack`) via `window.solana` to audit live wallet holdings and sign message attestations (`signMessage`) verifying report authorship.
3. **Solana Actions / Blinks (`/actions.json`, `/api/actions/attest`)**:
   - Implements the Solana Actions v2.1 specification to construct an unsigned Solana Memo Program (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) transaction anchoring a Pressmark × CoinGecko data brief snapshot on-chain.
