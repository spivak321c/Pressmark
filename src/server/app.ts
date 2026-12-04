import 'dotenv/config';
import express, { type ErrorRequestHandler } from 'express';
import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import type { DeskCategory } from '../types/market';
import {
  auditSolanaWallet,
  getDeskAssets,
  getStoryDossier,
  lookupSolanaOrCoin,
} from './dataService';
import { CURATED_TREASURY_ADDRESSES } from './registry';

const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const RPC_URL = process.env.SOLANA_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com';

export function createApiApp() {
  const app = express();

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasServerCgKey: Boolean(process.env.COINGECKO_API_KEY?.trim()),
      rpcConfigured: Boolean(process.env.SOLANA_RPC_URL?.trim()),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/desk', async (req, res) => {
    const rawCat = String(req.query.category || 'ecosystem');
    const category: DeskCategory = ['ecosystem', 'rwa', 'depin', 'trending'].includes(rawCat)
      ? (rawCat as DeskCategory)
      : 'ecosystem';
    const userKey = req.header('x-cg-user-key') || undefined;

    try {
      const data = await getDeskAssets(category, userKey);
      res.json(data);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to load CoinGecko market desk',
      });
    }
  });

  app.get('/api/story', async (req, res) => {
    const coinId = req.query.coinId ? String(req.query.coinId) : null;
    const mint = req.query.mint ? String(req.query.mint) : null;
    const days = Number(req.query.days || 7);
    const userKey = req.header('x-cg-user-key') || undefined;

    if (!coinId && !mint) {
      res.status(400).json({ error: 'Provide coinId or mint parameter' });
      return;
    }

    try {
      const dossier = await getStoryDossier({ coinId, mint, days, userKey });
      res.json(dossier);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to build asset story dossier',
      });
    }
  });

  app.get('/api/lookup', async (req, res) => {
    const q = String(req.query.q || '');
    const userKey = req.header('x-cg-user-key') || undefined;
    try {
      const results = await lookupSolanaOrCoin(q, userKey);
      res.json({ results });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Lookup failed',
      });
    }
  });

  app.get('/api/wallet/samples', (_req, res) => {
    res.json({ samples: CURATED_TREASURY_ADDRESSES });
  });

  app.get('/api/wallet', async (req, res) => {
    const address = String(req.query.address || '').trim();
    if (!address) {
      res.status(400).json({ error: 'Solana wallet address is required' });
      return;
    }
    const userKey = req.header('x-cg-user-key') || undefined;
    try {
      const audit = await auditSolanaWallet(address, userKey);
      res.json(audit);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid Solana address or RPC timeout',
      });
    }
  });

  // Official Solana Actions / Blinks discovery manifest
  app.get(['/actions.json', '/api/actions.json'], (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json({
      rules: [
        { pathPattern: '/api/actions/**', apiPath: '/api/actions/**' },
      ],
    });
  });

  // Solana Actions CORS preflight
  app.options('/api/actions/attest', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept-Encoding');
    res.setHeader('X-Action-Version', '2.1.3');
    res.setHeader('X-Blockchain-Ids', 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp');
    res.status(204).end();
  });

  // Solana Action GET: Metadata for Blink-enabled On-Chain Report Attestation
  app.get('/api/actions/attest', (req, res) => {
    const symbol = String(req.query.symbol || 'SOL').slice(0, 16);
    const mint = String(req.query.mint || 'So11111111111111111111111111111111111111112').slice(0, 48);
    const price = String(req.query.price || 'Live').slice(0, 24);

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Action-Version', '2.1.3');
    res.setHeader('X-Blockchain-Ids', 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp');
    res.json({
      type: 'action',
      icon: 'https://assets.coingecko.com/coins/images/4128/large/solana.png',
      title: `Attest ${symbol} Research Brief on Solana`,
      description: `Anchor a verifiable Pressmark × CoinGecko data brief for ${symbol} (${price}) onto Solana Mainnet via Memo Program.`,
      label: `Attest ${symbol} Brief`,
      links: {
        actions: [
          {
            label: `Anchor ${symbol} Proof on Solana`,
            href: `/api/actions/attest?symbol=${encodeURIComponent(symbol)}&mint=${encodeURIComponent(mint)}&price=${encodeURIComponent(price)}`,
          },
        ],
      },
    });
  });

  // Solana Action POST: Construct real unsigned Memo transaction for user wallet signing
  app.post('/api/actions/attest', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Action-Version', '2.1.3');
    res.setHeader('X-Blockchain-Ids', 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp');

    try {
      const accountStr = String(req.body?.account || '');
      const payer = new PublicKey(accountStr);
      const symbol = String(req.query.symbol || 'SOL').slice(0, 16);
      const mint = String(req.query.mint || '').slice(0, 48);
      const price = String(req.query.price || '').slice(0, 24);

      const memoPayload = JSON.stringify({
        app: 'Pressmark',
        src: 'CoinGeckoAPI',
        symbol,
        mint,
        spot: price,
        ts: new Date().toISOString(),
      });

      const connection = new Connection(RPC_URL, 'confirmed');
      const { blockhash } = await connection.getLatestBlockhash('confirmed');

      const tx = new Transaction({
        feePayer: payer,
        recentBlockhash: blockhash,
      });

      tx.add(
        new TransactionInstruction({
          keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
          programId: MEMO_PROGRAM_ID,
          data: Buffer.from(memoPayload, 'utf8'),
        })
      );

      const serialized = await tx.serialize({
        requireAllSignatures: false,
        verifySignatures: false,
      });

      res.json({
        transaction: Buffer.from(serialized).toString('base64'),
        message: `Pressmark × CoinGecko attestation for ${symbol} (${price}) ready to sign.`,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid Solana account for action',
      });
    }
  });


  // Never let an unknown /api route fall through to the Vite/SPA HTML response.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Pressmark API endpoint not found.' });
  });

  const apiErrorHandler: ErrorRequestHandler = (error, req, res, next) => {
    console.error(`[Pressmark API] ${req.method} ${req.originalUrl}`, error);

    if (res.headersSent) {
      next(error);
      return;
    }

    res.status(500).json({
      error: 'Pressmark API request failed unexpectedly.',
      requestId: req.header('x-vercel-id') || undefined,
    });
  };
  app.use(apiErrorHandler);

  return app;
}
