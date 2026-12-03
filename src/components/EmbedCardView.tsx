import React, { useEffect, useState } from 'react';
import type { StoryDossier } from '../types/market';
import {
  computeHolderConcentration,
  computeLiquidityProfile,
  formatCompactUsd,
  formatPercent,
  formatPrice,
  formatSolanaAddress,
} from '../utils/insights';
import { EditorialChart } from './EditorialChart';

interface EmbedCardViewProps {
  coinId: string | null;
  mint: string | null;
  days: number;
  customTitle: string | null;
}

export const EmbedCardView: React.FC<EmbedCardViewProps> = ({
  coinId,
  mint,
  days,
  customTitle,
}) => {
  const [dossier, setDossier] = useState<StoryDossier | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (coinId) qs.set('coinId', coinId);
    if (mint) qs.set('mint', mint);
    qs.set('days', String(days));

    fetch(`/api/story?${qs.toString()}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Failed to load live chart');
        return d as StoryDossier;
      })
      .then(setDossier)
      .catch((e) => setError(e instanceof Error ? e.message : 'Load error'));
  }, [coinId, mint, days]);

  if (error) {
    return (
      <div className="min-h-screen bg-[#FBF9F5] p-6 flex items-center justify-center">
        <p className="text-sm text-[#9A3412]">{error}</p>
      </div>
    );
  }

  if (!dossier) {
    return (
      <div className="min-h-screen bg-[#FBF9F5] p-5">
        <div className="h-[390px] w-full rounded-lg border border-[#E2DDD2] bg-white animate-pulse" />
      </div>
    );
  }

  const isUp = (dossier.asset.priceChange24h ?? 0) >= 0;
  const liq = computeLiquidityProfile(dossier.pools, dossier.asset.marketCapUsd);
  const holders = computeHolderConcentration(
    dossier.solanaAudit,
    Boolean(dossier.asset.isRwa)
  );

  return (
    <main className="min-h-screen bg-[#FBF9F5] p-4 flex items-center justify-center">
      <article className="w-full max-w-3xl rounded-lg border border-[#E2DDD2] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFECE4] pb-3">
          <div>
            <div className="text-[11px] font-medium text-[#736F66]">
              {dossier.asset.name} · {dossier.asset.symbol.toUpperCase()} · Live Embed
            </div>
            <h1 className="mt-0.5 font-serif text-xl font-semibold text-[#141413]">
              {customTitle || `${dossier.asset.name} (${dossier.asset.symbol}) Market Brief`}
            </h1>
          </div>

          <div className="text-right font-mono tabular-nums">
            <div className="text-xl font-semibold text-[#141413]">
              {formatPrice(dossier.asset.priceUsd)}
            </div>
            <div
              className={`text-xs font-semibold ${
                isUp ? 'text-[#14532D]' : 'text-[#9A3412]'
              }`}
            >
              {formatPercent(dossier.asset.priceChange24h)} (24h)
            </div>
          </div>
        </div>

        <EditorialChart
          points={dossier.priceHistory}
          isPositive={isUp}
          isRwa={Boolean(dossier.asset.isRwa)}
          height={210}
          chartSource={dossier.chartSource}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE4] pt-3 text-xs text-[#4A4842]">
          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
            <span>MCap {formatCompactUsd(dossier.asset.marketCapUsd)}</span>
            <span>·</span>
            <span>Solana Pools {formatCompactUsd(liq.totalReserveUsd)}</span>
            <span>·</span>
            <span>{holders.governanceLabel}</span>
          </div>
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="text-[11px] text-[#736F66] underline hover:text-[#141413]"
          >
            Data by CoinGecko API · Pressmark ({formatSolanaAddress(dossier.asset.mint)})
          </a>
        </div>
      </article>
    </main>
  );
};
