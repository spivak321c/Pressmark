import { PublicKey } from '@solana/web3.js';
import type {
  DeskAsset,
  DeskCategory,
  DeskResponse,
  PricePoint,
  SolanaMintAudit,
  SolanaPoolInfo,
  StoryDossier,
  WalletAuditResponse,
  WalletHolding,
} from '../types/market';
import { calculateTopHoldersShare } from '../utils/insights';
import {
  CURATED_REGISTRY,
  KNOWN_STABLECOIN_MINTS,
  findRegistryByCoinOrMint,
  type RegistryAsset,
} from './registry';

const DEFAULT_RPC_URL =
  process.env.SOLANA_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com';
const PUBLIC_CG_BASE = 'https://api.coingecko.com/api/v3';
const PRO_CG_BASE = 'https://pro-api.coingecko.com/api/v3';
const GT_BASE = 'https://api.geckoterminal.com/api/v2';

const SOL_MINT = 'So11111111111111111111111111111111111111112';

interface CacheEntry<T> {
  data: T;
  freshUntil: number;
  staleUntil: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

async function withCache<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const existing = cache.get(key) as CacheEntry<T> | undefined;
  if (existing && now < existing.freshUntil) {
    return existing.data;
  }

  const running = inflight.get(key) as Promise<T> | undefined;
  if (running) {
    return running;
  }

  const promise = (async () => {
    try {
      const data = await fetcher();
      cache.set(key, {
        data,
        freshUntil: Date.now() + ttlMs,
        staleUntil: Date.now() + ttlMs * 10,
      });
      return data;
    } catch (err) {
      if (existing && Date.now() < existing.staleUntil) {
        return existing.data;
      }
      throw err;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, promise);
  return promise;
}

function getEffectiveCgKey(overrideKey?: string): string | null {
  const cleanedOverride = overrideKey?.trim();
  if (cleanedOverride) return cleanedOverride;
  const envKey = process.env.COINGECKO_API_KEY?.trim();
  return envKey || null;
}

async function fetchJson<T>(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 9000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        ...headers,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}: ${text.slice(0, 180)}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCoinGecko<T>(
  path: string,
  userKey?: string
): Promise<{ data: T; mode: 'coingecko-pro' | 'coingecko-public' }> {
  const key = getEffectiveCgKey(userKey);
  if (key) {
    try {
      const data = await fetchJson<T>(`${PRO_CG_BASE}${path}`, {
        'x-cg-pro-api-key': key,
      });
      return { data, mode: 'coingecko-pro' };
    } catch {
      // Fallback to public v3 if demo/invalid key fails
    }
  }
  const data = await fetchJson<T>(`${PUBLIC_CG_BASE}${path}`);
  return { data, mode: 'coingecko-public' };
}

async function fetchSolanaRpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(DEFAULT_RPC_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) {
    throw new Error(`Solana RPC HTTP ${res.status}`);
  }
  const json = (await res.json()) as { result?: T; error?: { message?: string } };
  if (json.error) {
    throw new Error(json.error.message || 'Solana RPC error');
  }
  return json.result as T;
}

interface CgMarketItem {
  id: string;
  symbol: string;
  name: string;
  image?: string;
  current_price: number | null;
  market_cap: number | null;
  fully_diluted_valuation: number | null;
  total_volume: number | null;
  price_change_percentage_24h: number | null;
  price_change_percentage_7d_in_currency?: number | null;
  sparkline_in_7d?: { price?: number[] };
}

interface GtTokenResponse {
  data?: {
    id: string;
    attributes?: {
      address?: string;
      name?: string;
      symbol?: string;
      image_url?: string | null;
      price_usd?: string | null;
      fdv_usd?: string | null;
      market_cap_usd?: string | null;
      total_reserve_in_usd?: string | null;
      volume_usd?: { h24?: string | null };
      gt_score?: number | null;
      holders?: { count?: number | null };
      description?: string | null;
    };
  };
}

interface GtMultiTokensResponse {
  data?: Array<{
    id: string;
    attributes?: {
      address?: string;
      name?: string;
      symbol?: string;
      image_url?: string | null;
      price_usd?: string | null;
      fdv_usd?: string | null;
      market_cap_usd?: string | null;
      total_reserve_in_usd?: string | null;
      volume_usd?: { h24?: string | null };
    };
  }>;
}

interface GtPoolsResponse {
  data?: Array<{
    id: string;
    attributes?: {
      address?: string;
      name?: string;
      base_token_price_usd?: string | null;
      fdv_usd?: string | null;
      market_cap_usd?: string | null;
      reserve_in_usd?: string | null;
      pool_created_at?: string | null;
      price_change_percentage?: { h24?: string | null };
      volume_usd?: { h24?: string | null };
      transactions?: {
        h24?: { buys?: number; sells?: number };
      };
    };
    relationships?: {
      base_token?: { data?: { id?: string } };
      dex?: { data?: { id?: string } };
    };
  }>;
  included?: Array<{
    id: string;
    type: string;
    attributes?: {
      name?: string;
      symbol?: string;
      address?: string;
      image_url?: string | null;
    };
  }>;
}

function toNum(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function getDeskAssets(
  category: DeskCategory,
  userKey?: string
): Promise<DeskResponse> {
  const keyTag = getEffectiveCgKey(userKey) ? 'pro' : 'pub';
  return withCache(`desk:${category}:${keyTag}`, 90_000, async () => {
    if (category === 'trending') {
      const gt = await fetchJson<GtPoolsResponse>(
        `${GT_BASE}/networks/solana/trending_pools?include=base_token,dex&page=1`
      );
      const includedMap = new Map<string, { name?: string; symbol?: string; address?: string; image_url?: string | null }>();
      for (const inc of gt.included || []) {
        includedMap.set(inc.id, inc.attributes || {});
      }

      const seenMints = new Set<string>();
      const assets: DeskAsset[] = [];

      for (const pool of gt.data || []) {
        const attrs = pool.attributes || {};
        const baseRelId = pool.relationships?.base_token?.data?.id || '';
        const dexRelId = pool.relationships?.dex?.data?.id || '';
        const baseInfo = includedMap.get(baseRelId);
        const dexInfo = includedMap.get(dexRelId);
        const mint = baseInfo?.address || baseRelId.replace(/^solana_/, '');
        if (!mint || seenMints.has(mint)) continue;
        seenMints.add(mint);

        const known = findRegistryByCoinOrMint(null, mint);
        const createdMs = attrs.pool_created_at ? Date.parse(attrs.pool_created_at) : NaN;
        const poolAgeHours = Number.isFinite(createdMs)
          ? Math.max(0, (Date.now() - createdMs) / 3_600_000)
          : null;

        assets.push({
          id: mint,
          symbol: (baseInfo?.symbol || attrs.name?.split('/')[0] || 'TOKEN').trim(),
          name: baseInfo?.name || attrs.name || 'Solana Token',
          mint,
          coinId: known?.coinId ?? null,
          category: 'trending',
          isRwa: known?.isRwa,
          issuerLabel: known?.issuerLabel,
          imageUrl: baseInfo?.image_url ?? null,
          priceUsd: toNum(attrs.base_token_price_usd) ?? 0,
          priceChange24h: toNum(attrs.price_change_percentage?.h24),
          marketCapUsd: toNum(attrs.market_cap_usd),
          fdvUsd: toNum(attrs.fdv_usd),
          volume24hUsd: toNum(attrs.volume_usd?.h24),
          poolLiquidityUsd: toNum(attrs.reserve_in_usd),
          topPoolAddress: attrs.address ?? null,
          topDexName: dexInfo?.name || dexRelId || 'Solana DEX',
          poolAgeHours,
          txns24h: attrs.transactions?.h24
            ? {
                buys: attrs.transactions.h24.buys ?? 0,
                sells: attrs.transactions.h24.sells ?? 0,
              }
            : null,
        });
      }

      return {
        category,
        updatedAt: new Date().toISOString(),
        dataSource: 'geckoterminal',
        assets: assets.slice(0, 14),
      };
    }

    const items: RegistryAsset[] = CURATED_REGISTRY.filter((r) => r.category === category);
    const ids = items.map((i) => i.coinId).join(',');
    const mints = items.map((i) => i.mint).join(',');

    let cgList: CgMarketItem[] = [];
    let dataSource: DeskResponse['dataSource'] = 'coingecko-public';
    let notice: string | undefined;

    try {
      const cgRes = await fetchCoinGecko<CgMarketItem[]>(
        `/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids)}&order=market_cap_desc&sparkline=true&price_change_percentage=24h,7d`,
        userKey
      );
      cgList = cgRes.data;
      dataSource = cgRes.mode;
    } catch {
      notice = 'CoinGecko market endpoint busy; enriched from GeckoTerminal Solana on-chain pools.';
    }

    let gtMap = new Map<string, { reserve: number | null; vol24h: number | null; price: number | null; fdv: number | null; image: string | null }>();
    try {
      const gtRes = await fetchJson<GtMultiTokensResponse>(
        `${GT_BASE}/networks/solana/tokens/multi/${mints}`
      );
      for (const tok of gtRes.data || []) {
        const a = tok.attributes || {};
        const addr = a.address || tok.id.replace(/^solana_/, '');
        gtMap.set(addr, {
          reserve: toNum(a.total_reserve_in_usd),
          vol24h: toNum(a.volume_usd?.h24),
          price: toNum(a.price_usd),
          fdv: toNum(a.fdv_usd),
          image: a.image_url ?? null,
        });
      }
      if (!cgList.length) dataSource = 'geckoterminal';
    } catch {
      // Proceed with CoinGecko market data if GeckoTerminal is transiently busy
    }

    const cgById = new Map(cgList.map((c) => [c.id, c]));
    const assets: DeskAsset[] = items.map((reg) => {
      const cg = cgById.get(reg.coinId);
      const gt = gtMap.get(reg.mint);
      return {
        id: reg.id,
        symbol: reg.symbol,
        name: cg?.name || reg.name,
        mint: reg.mint,
        coinId: reg.coinId,
        category,
        isRwa: reg.isRwa,
        issuerLabel: reg.issuerLabel,
        imageUrl: cg?.image || gt?.image || null,
        priceUsd: cg?.current_price ?? gt?.price ?? 0,
        priceChange24h: cg?.price_change_percentage_24h ?? null,
        priceChange7d: cg?.price_change_percentage_7d_in_currency ?? null,
        marketCapUsd: cg?.market_cap ?? null,
        fdvUsd: cg?.fully_diluted_valuation ?? gt?.fdv ?? null,
        volume24hUsd: cg?.total_volume ?? gt?.vol24h ?? null,
        poolLiquidityUsd: gt?.reserve ?? null,
        sparkline7d: cg?.sparkline_in_7d?.price ?? undefined,
      };
    });

    return {
      category,
      updatedAt: new Date().toISOString(),
      dataSource,
      assets,
      notice,
    };
  });
}

async function fetchSolanaMintAudit(mint: string): Promise<SolanaMintAudit | null> {
  if (!mint) return null;
  try {
    new PublicKey(mint);
  } catch {
    return null;
  }

  return withCache(`rpc:mint:${mint}`, 120_000, async () => {
    try {
      const [acctRes, largestRes] = await Promise.all([
        fetchSolanaRpc<{
          context?: { slot?: number };
          value?: {
            data?: {
              parsed?: {
                type?: string;
                info?: {
                  decimals?: number;
                  supply?: string;
                  mintAuthority?: string | null;
                  freezeAuthority?: string | null;
                };
              };
            };
          };
        }>('getAccountInfo', [mint, { encoding: 'jsonParsed' }]),
        fetchSolanaRpc<{
          value?: Array<{ address: string; uiAmount: number | null; uiAmountString?: string }>;
        }>('getTokenLargestAccounts', [mint]).catch(() => ({ value: [] })),
      ]);

      const info = acctRes?.value?.data?.parsed?.info;
      if (!info) {
        return null;
      }

      const decimals = info.decimals ?? 6;
      const rawSupply = Number(info.supply || '0');
      const supplyUi = rawSupply / Math.pow(10, decimals);

      const accounts = (largestRes?.value || []).map((a) => ({
        address: a.address,
        uiAmount: a.uiAmount ?? Number(a.uiAmountString || 0),
      }));

      // Wrapped SOL accounts only reflect wrapped balance, not native SOL circulating supply
      const effectiveSupply = mint === SOL_MINT ? 0 : supplyUi;
      const { topHolders, top10SharePercent, top1SharePercent } =
        calculateTopHoldersShare(accounts, effectiveSupply);

      return {
        mint,
        slot: acctRes?.context?.slot ?? null,
        decimals,
        supplyUi,
        mintAuthority: info.mintAuthority ?? null,
        freezeAuthority: info.freezeAuthority ?? null,
        program: acctRes?.value?.data?.parsed?.type || 'spl-token',
        topHolders,
        top10SharePercent,
        top1SharePercent,
        rpcVerified: true,
      };
    } catch {
      return null;
    }
  });
}

export async function getStoryDossier(params: {
  coinId?: string | null;
  mint?: string | null;
  days?: number;
  userKey?: string;
}): Promise<StoryDossier> {
  const days = [1, 7, 30].includes(Number(params.days)) ? Number(params.days) : 7;
  const reg = findRegistryByCoinOrMint(params.coinId, params.mint);
  const resolvedCoinId = params.coinId || reg?.coinId || null;
  const resolvedMint = params.mint || reg?.mint || null;
  const keyTag = getEffectiveCgKey(params.userKey) ? 'pro' : 'pub';

  return withCache(
    `story:${resolvedCoinId || ''}:${resolvedMint || ''}:${days}:${keyTag}`,
    90_000,
    async () => {
      let asset: DeskAsset = {
        id: resolvedCoinId || resolvedMint || 'solana',
        symbol: reg?.symbol || 'TOKEN',
        name: reg?.name || 'Solana Asset',
        mint: resolvedMint,
        coinId: resolvedCoinId,
        category: reg?.category || 'ecosystem',
        isRwa: reg?.isRwa,
        issuerLabel: reg?.issuerLabel,
        priceUsd: 0,
        priceChange24h: null,
        marketCapUsd: null,
        fdvUsd: null,
        volume24hUsd: null,
        poolLiquidityUsd: null,
      };

      let dataSource: StoryDossier['dataSource'] = 'coingecko-public';
      let chartSource = 'CoinGecko API';
      let priceHistory: PricePoint[] = [];
      let pools: SolanaPoolInfo[] = [];
      let gtScore: number | null = null;
      let holdersCount: number | null = null;
      let coingeckoDescription: string | null = null;

      // 1. Fetch Solana pools + token metadata from GeckoTerminal when mint is known
      if (resolvedMint) {
        const [poolsRes, infoRes] = await Promise.allSettled([
          fetchJson<GtPoolsResponse>(
            `${GT_BASE}/networks/solana/tokens/${resolvedMint}/pools?include=dex&page=1`
          ),
          fetchJson<GtTokenResponse>(
            `${GT_BASE}/networks/solana/tokens/${resolvedMint}`
          ),
        ]);

        if (poolsRes.status === 'fulfilled') {
          const dexMap = new Map<string, string>();
          for (const inc of poolsRes.value.included || []) {
            if (inc.type === 'dex' && inc.attributes?.name) {
              dexMap.set(inc.id, inc.attributes.name);
            }
          }
          const rawPools = (poolsRes.value.data || []).map((p) => {
            const a = p.attributes || {};
            const dexId = p.relationships?.dex?.data?.id || '';
            return {
              address: a.address || p.id.replace(/^solana_/, ''),
              name: a.name || 'Solana Pool',
              dexName: dexMap.get(dexId) || dexId || 'Solana DEX',
              dexId,
              reserveUsd: toNum(a.reserve_in_usd) ?? 0,
              volume24hUsd: toNum(a.volume_usd?.h24) ?? 0,
              priceChange24h: toNum(a.price_change_percentage?.h24),
              buys24h: a.transactions?.h24?.buys ?? 0,
              sells24h: a.transactions?.h24?.sells ?? 0,
              poolCreatedAt: a.pool_created_at ?? null,
            };
          });
          // Filter out single-sided illiquid outlier pools with inflated reserve ticks & sort by 24h volume
          pools = rawPools
            .filter(
              (p) =>
                !(p.reserveUsd > 100_000_000 && p.volume24hUsd < p.reserveUsd * 0.02)
            )
            .sort((a, b) => b.volume24hUsd - a.volume24hUsd)
            .slice(0, 8);
          if (!pools.length) {
            pools = rawPools.slice(0, 8);
          }
        }

        if (infoRes.status === 'fulfilled' && infoRes.value.data?.attributes) {
          const ta = infoRes.value.data.attributes;
          asset = {
            ...asset,
            symbol: ta.symbol || asset.symbol,
            name: ta.name || asset.name,
            imageUrl: ta.image_url || asset.imageUrl,
            priceUsd: toNum(ta.price_usd) ?? asset.priceUsd,
            marketCapUsd: toNum(ta.market_cap_usd) ?? asset.marketCapUsd,
            fdvUsd: toNum(ta.fdv_usd) ?? asset.fdvUsd,
            volume24hUsd: toNum(ta.volume_usd?.h24) ?? asset.volume24hUsd,
            poolLiquidityUsd: toNum(ta.total_reserve_in_usd) ?? asset.poolLiquidityUsd,
          };
          gtScore = ta.gt_score ?? null;
          holdersCount = ta.holders?.count ?? null;
        }
      }

      // 2. Fetch CoinGecko market data + historical chart if coinId is present
      if (resolvedCoinId) {
        const [mktRes, chartRes] = await Promise.allSettled([
          fetchCoinGecko<CgMarketItem[]>(
            `/coins/markets?vs_currency=usd&ids=${encodeURIComponent(resolvedCoinId)}&price_change_percentage=24h,7d`,
            params.userKey
          ),
          fetchCoinGecko<{
            prices?: [number, number][];
            total_volumes?: [number, number][];
          }>(
            `/coins/${encodeURIComponent(resolvedCoinId)}/market_chart?vs_currency=usd&days=${days}`,
            params.userKey
          ),
        ]);

        if (mktRes.status === 'fulfilled' && mktRes.value.data[0]) {
          const c = mktRes.value.data[0];
          dataSource = mktRes.value.mode;
          asset = {
            ...asset,
            symbol: c.symbol.toUpperCase(),
            name: c.name,
            imageUrl: c.image || asset.imageUrl,
            priceUsd: c.current_price ?? asset.priceUsd,
            priceChange24h: c.price_change_percentage_24h ?? asset.priceChange24h,
            priceChange7d: c.price_change_percentage_7d_in_currency ?? asset.priceChange7d,
            marketCapUsd: c.market_cap ?? asset.marketCapUsd,
            fdvUsd: c.fully_diluted_valuation ?? asset.fdvUsd,
            volume24hUsd: c.total_volume ?? asset.volume24hUsd,
          };
        }

        if (chartRes.status === 'fulfilled' && chartRes.value.data.prices?.length) {
          dataSource = chartRes.value.mode;
          chartSource = `CoinGecko /coins/${resolvedCoinId}/market_chart`;
          const vols = new Map(chartRes.value.data.total_volumes || []);
          priceHistory = chartRes.value.data.prices.map(([ts, price]) => ({
            timestamp: ts,
            price,
            volume: vols.get(ts),
          }));
        }
      }

      // 3. If no CoinGecko market_chart (e.g. arbitrary long-tail SPL mint or CG throttled), fetch pool OHLCV from GeckoTerminal
      if (!priceHistory.length && pools.length) {
        const timeframe = days <= 1 ? 'hour' : days <= 7 ? 'hour' : 'day';
        const limit = days <= 1 ? 24 : days <= 7 ? 168 : 30;
        for (const candidatePool of pools.slice(0, 2)) {
          try {
            const ohlcv = await fetchJson<{
              data?: { attributes?: { ohlcv_list?: [number, number, number, number, number, number][] } };
            }>(
              `${GT_BASE}/networks/solana/pools/${candidatePool.address}/ohlcv/${timeframe}?limit=${limit}`
            );
            const rows = ohlcv.data?.attributes?.ohlcv_list || [];
            if (rows.length) {
              priceHistory = [...rows]
                .sort((a, b) => a[0] - b[0])
                .map(([sec, , , , close, vol]) => ({
                  timestamp: sec * 1000,
                  price: close,
                  volume: vol,
                }));
              chartSource = `GeckoTerminal /pools/${candidatePool.address.slice(0, 6)}…/ohlcv`;
              if (dataSource === 'coingecko-public' && !resolvedCoinId) {
                dataSource = 'geckoterminal';
              }
              break;
            }
          } catch {
            // Try next candidate pool
          }
        }
      }

      if (asset.priceChange24h === null && pools[0]?.priceChange24h !== null && pools[0]?.priceChange24h !== undefined) {
        asset.priceChange24h = pools[0].priceChange24h;
      }

      // 3b. If upstream throttled spot/chart, reuse fresh cached desk asset metrics & 7d sparkline
      if (asset.priceUsd === 0 || !priceHistory.length) {
        for (const cat of ['ecosystem', 'rwa', 'depin', 'trending'] as const) {
          const cachedDesk =
            (cache.get(`desk:${cat}:pro`)?.data as DeskResponse | undefined) ||
            (cache.get(`desk:${cat}:pub`)?.data as DeskResponse | undefined);
          const match = cachedDesk?.assets.find(
            (a) =>
              (resolvedCoinId && a.coinId === resolvedCoinId) ||
              (resolvedMint && a.mint === resolvedMint)
          );
          if (match) {
            if (asset.priceUsd === 0 && match.priceUsd > 0) {
              asset.priceUsd = match.priceUsd;
              asset.priceChange24h = asset.priceChange24h ?? match.priceChange24h;
              asset.marketCapUsd = asset.marketCapUsd ?? match.marketCapUsd;
              asset.fdvUsd = asset.fdvUsd ?? match.fdvUsd;
              asset.volume24hUsd = asset.volume24hUsd ?? match.volume24hUsd;
              asset.poolLiquidityUsd = asset.poolLiquidityUsd ?? match.poolLiquidityUsd;
              asset.imageUrl = asset.imageUrl ?? match.imageUrl;
            }
            if (!priceHistory.length && match.sparkline7d?.length) {
              const now = Date.now();
              const len = match.sparkline7d.length;
              const stepMs = (7 * 24 * 3600 * 1000) / Math.max(1, len - 1);
              priceHistory = match.sparkline7d.map((p, idx) => ({
                timestamp: now - (len - 1 - idx) * stepMs,
                price: p,
              }));
              chartSource = 'CoinGecko 7d Sparkline';
            }
            break;
          }
        }
      }

      // 4. Fetch live Solana Mainnet RPC mint & holder audit
      const solanaAudit = resolvedMint ? await fetchSolanaMintAudit(resolvedMint) : null;

      if (asset.priceUsd === 0 && !pools.length && !priceHistory.length) {
        throw new Error('Market data endpoints are temporarily rate-limited. Please retry in a few seconds.');
      }

      return {
        asset,
        days,
        updatedAt: new Date().toISOString(),
        dataSource,
        chartSource,
        priceHistory,
        pools,
        solanaAudit,
        coingeckoDescription,
        gtScore,
        holdersCount,
      };
    }
  );
}

export async function lookupSolanaOrCoin(
  query: string,
  userKey?: string
): Promise<{ coinId: string | null; mint: string | null; symbol: string; name: string }[]> {
  const q = query.trim();
  if (!q) return [];

  // Check if q is a valid Solana PublicKey
  let isSolanaPubkey = false;
  try {
    new PublicKey(q);
    isSolanaPubkey = q.length >= 32 && q.length <= 44;
  } catch {
    isSolanaPubkey = false;
  }

  if (isSolanaPubkey) {
    const known = findRegistryByCoinOrMint(null, q);
    if (known) {
      return [
        {
          coinId: known.coinId,
          mint: known.mint,
          symbol: known.symbol,
          name: known.name,
        },
      ];
    }
    try {
      const gt = await fetchJson<GtTokenResponse>(`${GT_BASE}/networks/solana/tokens/${q}`);
      const attrs = gt.data?.attributes;
      if (attrs) {
        return [
          {
            coinId: null,
            mint: attrs.address || q,
            symbol: attrs.symbol || 'SPL',
            name: attrs.name || 'Solana Token',
          },
        ];
      }
    } catch {
      // Still allow inspecting the mint directly via Solana RPC
    }
    return [{ coinId: null, mint: q, symbol: 'SPL', name: `Solana Mint ${q.slice(0, 6)}…` }];
  }

  // Filter curated registry first for instant matches
  const lower = q.toLowerCase();
  const localMatches = CURATED_REGISTRY.filter(
    (r) =>
      r.symbol.toLowerCase().includes(lower) ||
      r.name.toLowerCase().includes(lower) ||
      r.coinId.toLowerCase().includes(lower)
  ).map((r) => ({
    coinId: r.coinId,
    mint: r.mint,
    symbol: r.symbol,
    name: r.name,
  }));

  try {
    const gtSearch = await fetchJson<GtPoolsResponse>(
      `${GT_BASE}/search/pools?query=${encodeURIComponent(q)}&network=solana&include=base_token`
    );
    const baseMap = new Map<string, { symbol?: string; name?: string; address?: string }>();
    for (const inc of gtSearch.included || []) {
      if (inc.type === 'token' && inc.attributes) {
        baseMap.set(inc.id, inc.attributes);
      }
    }
    const gtMatches: { coinId: string | null; mint: string | null; symbol: string; name: string }[] = [];
    const seen = new Set(localMatches.map((m) => m.mint));
    for (const p of gtSearch.data || []) {
      const baseId = p.relationships?.base_token?.data?.id || '';
      const info = baseMap.get(baseId);
      const mint = info?.address || baseId.replace(/^solana_/, '');
      if (!mint || seen.has(mint)) continue;
      seen.add(mint);
      const reg = findRegistryByCoinOrMint(null, mint);
      gtMatches.push({
        coinId: reg?.coinId ?? null,
        mint,
        symbol: info?.symbol || p.attributes?.name?.split('/')[0]?.trim() || 'SPL',
        name: info?.name || p.attributes?.name || 'Solana Token',
      });
    }
    if (localMatches.length || gtMatches.length) {
      return [...localMatches, ...gtMatches].slice(0, 8);
    }
  } catch {
    // Fall back to CoinGecko search
  }

  try {
    const cg = await fetchCoinGecko<{
      coins?: Array<{ id: string; symbol: string; name: string }>;
    }>(`/search?query=${encodeURIComponent(q)}`, userKey);
    return (cg.data.coins || []).slice(0, 8).map((c) => {
      const reg = findRegistryByCoinOrMint(c.id, null);
      return {
        coinId: c.id,
        mint: reg?.mint ?? null,
        symbol: c.symbol.toUpperCase(),
        name: c.name,
      };
    });
  } catch {
    return localMatches;
  }
}

export async function auditSolanaWallet(
  address: string,
  userKey?: string
): Promise<WalletAuditResponse> {
  const pubkey = new PublicKey(address.trim());
  const normalizedAddr = pubkey.toBase58();

  return withCache(`wallet:${normalizedAddr}`, 45_000, async () => {
    const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
    const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

    const [balRes, splRes, tok22Res] = await Promise.all([
      fetchSolanaRpc<{ context?: { slot?: number }; value?: number }>('getBalance', [
        normalizedAddr,
      ]),
      fetchSolanaRpc<{
        value?: Array<{
          account?: {
            data?: {
              parsed?: {
                info?: {
                  mint?: string;
                  tokenAmount?: { uiAmount?: number | null };
                };
              };
            };
          };
        }>;
      }>('getTokenAccountsByOwner', [
        normalizedAddr,
        { programId: TOKEN_PROGRAM },
        { encoding: 'jsonParsed' },
      ]),
      fetchSolanaRpc<{
        value?: Array<{
          account?: {
            data?: {
              parsed?: {
                info?: {
                  mint?: string;
                  tokenAmount?: { uiAmount?: number | null };
                };
              };
            };
          };
        }>;
      }>('getTokenAccountsByOwner', [
        normalizedAddr,
        { programId: TOKEN_2022_PROGRAM },
        { encoding: 'jsonParsed' },
      ]).catch(() => ({ value: [] })),
    ]);

    const solBalance = (balRes?.value ?? 0) / 1_000_000_000;
    const mintAmounts = new Map<string, number>();

    for (const entry of [...(splRes?.value || []), ...(tok22Res?.value || [])]) {
      const info = entry.account?.data?.parsed?.info;
      const mint = info?.mint;
      const amt = info?.tokenAmount?.uiAmount ?? 0;
      if (mint && amt > 0) {
        mintAmounts.set(mint, (mintAmounts.get(mint) ?? 0) + amt);
      }
    }

    const sortedMints = [...mintAmounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 28)
      .map(([m]) => m);

    let solPriceUsd = 0;
    let solChange24h: number | null = null;

    try {
      const cgSol = await withCache('cg:sol-spot', 90_000, () =>
        fetchCoinGecko<{
          solana?: { usd?: number; usd_24h_change?: number };
        }>('/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true', userKey)
      );
      solPriceUsd = cgSol.data.solana?.usd ?? 0;
      solChange24h = cgSol.data.solana?.usd_24h_change ?? null;
    } catch {
      // Check cached ecosystem desk for SOL price if /simple/price is throttled
      const ecoCache = cache.get('desk:ecosystem:pub') || cache.get('desk:ecosystem:pro');
      const ecoData = ecoCache?.data as DeskResponse | undefined;
      const solAsset = ecoData?.assets.find((a) => a.coinId === 'solana');
      if (solAsset && solAsset.priceUsd > 0) {
        solPriceUsd = solAsset.priceUsd;
        solChange24h = solAsset.priceChange24h;
      }
    }

    const gtTokenMap = new Map<
      string,
      { symbol: string; name: string; priceUsd: number | null }
    >();
    const queryMints = [SOL_MINT, ...sortedMints].slice(0, 20);

    try {
      const gt = await fetchJson<GtMultiTokensResponse>(
        `${GT_BASE}/networks/solana/tokens/multi/${queryMints.join(',')}`
      );
      for (const item of gt.data || []) {
        const a = item.attributes || {};
        const m = a.address || item.id.replace(/^solana_/, '');
        const p = toNum(a.price_usd);
        if (m === SOL_MINT && !solPriceUsd && p) {
          solPriceUsd = p;
        }
        gtTokenMap.set(m, {
          symbol: a.symbol || 'SPL',
          name: a.name || 'Solana Token',
          priceUsd: p,
        });
      }
    } catch {
      // Fallback: fetch SOL pool price directly if multi-mint call was throttled
      if (!solPriceUsd) {
        try {
          const solTok = await fetchJson<GtTokenResponse>(
            `${GT_BASE}/networks/solana/tokens/${SOL_MINT}`
          );
          solPriceUsd = toNum(solTok.data?.attributes?.price_usd) ?? 0;
        } catch {
          // Proceed with available prices
        }
      }
    }

    const holdings: WalletHolding[] = [];

    if (solBalance > 0) {
      holdings.push({
        mint: SOL_MINT,
        symbol: 'SOL',
        name: 'Solana (Native)',
        amount: solBalance,
        priceUsd: solPriceUsd || null,
        valueUsd: solBalance * solPriceUsd,
        priceChange24h: solChange24h,
        isNative: true,
        isStablecoin: false,
      });
    }

    for (const mint of sortedMints) {
      const amount = mintAmounts.get(mint) ?? 0;
      const gt = gtTokenMap.get(mint);
      const reg = findRegistryByCoinOrMint(null, mint);
      const symbol = reg?.symbol || gt?.symbol || `${mint.slice(0, 4)}…`;
      const isStablecoin =
        KNOWN_STABLECOIN_MINTS.has(mint) ||
        ['USDC', 'USDT', 'PYUSD', 'USDY', 'USDS', 'USDG'].includes(symbol.toUpperCase());
      const priceUsd = gt?.priceUsd ?? (isStablecoin ? 1.0 : null);
      const valueUsd = priceUsd ? amount * priceUsd : 0;

      holdings.push({
        mint,
        symbol,
        name: reg?.name || gt?.name || `SPL ${mint.slice(0, 6)}…`,
        amount,
        priceUsd,
        valueUsd,
        priceChange24h: null,
        isNative: false,
        isStablecoin,
      });
    }

    holdings.sort((a, b) => b.valueUsd - a.valueUsd || b.amount - a.amount);

    const totalValueUsd = holdings.reduce((s, h) => s + h.valueUsd, 0);
    const nativeUsd = holdings.filter((h) => h.isNative).reduce((s, h) => s + h.valueUsd, 0);
    const stableUsd = holdings.filter((h) => h.isStablecoin).reduce((s, h) => s + h.valueUsd, 0);
    const longTailUsd = Math.max(0, totalValueUsd - nativeUsd - stableUsd);

    return {
      address: normalizedAddr,
      updatedAt: new Date().toISOString(),
      slot: balRes?.context?.slot ?? null,
      totalValueUsd,
      solBalance,
      solPriceUsd,
      holdings,
      nativeSharePercent: totalValueUsd > 0 ? (nativeUsd / totalValueUsd) * 100 : 0,
      stablecoinSharePercent: totalValueUsd > 0 ? (stableUsd / totalValueUsd) * 100 : 0,
      longTailSharePercent: totalValueUsd > 0 ? (longTailUsd / totalValueUsd) * 100 : 0,
      authorityFlagCount: holdings.filter((h) => h.mintAuthorityActive).length,
      dataSource: 'Solana Mainnet RPC + CoinGecko / GeckoTerminal',
    };
  });
}
