import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  ShieldCheck,
} from 'lucide-react';
import type { StoryDossier } from '../types/market';
import {
  buildEmbedUrl,
  buildIframeSnippet,
  computeHolderConcentration,
  computeLiquidityProfile,
  computeOrderFlowSignal,
  computeSessionBreakdown,
  formatCompactUsd,
  formatPercent,
  formatPrice,
  formatSolanaAddress,
  generateEditorialHeadline,
  generateInvestorMemo,
  generateXThread,
} from '../utils/insights';
import { exportStoryCardPng } from '../utils/exportPng';
import { EditorialChart } from './EditorialChart';

interface StoryStudioProps {
  dossier: StoryDossier | null;
  loading: boolean;
  error: string | null;
  days: number;
  onChangeDays: (days: number) => void;
  walletAddress: string | null;
  onSignAttestation: (dossier: StoryDossier, headline: string) => Promise<string | null>;
  publishSectionRef: React.RefObject<HTMLDivElement | null>;
}

type StudioSubView = 'chart' | 'venues' | 'audit';
type MediaFormat = 'thread' | 'memo' | 'embed' | 'blink';

export const StoryStudio: React.FC<StoryStudioProps> = ({
  dossier,
  loading,
  error,
  days,
  onChangeDays,
  walletAddress,
  onSignAttestation,
  publishSectionRef,
}) => {
  const [subView, setSubView] = useState<StudioSubView>('chart');
  const [mediaFormat, setMediaFormat] = useState<MediaFormat>('thread');
  const [customHeadline, setCustomHeadline] = useState('');
  const [customNote, setCustomNote] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [attestSignature, setAttestSignature] = useState<string | null>(null);
  const [attestError, setAttestError] = useState<string | null>(null);
  const [attesting, setAttesting] = useState(false);

  const computed = useMemo(() => {
    if (!dossier) return null;
    const liquidity = computeLiquidityProfile(dossier.pools, dossier.asset.marketCapUsd);
    const holders = computeHolderConcentration(
      dossier.solanaAudit,
      Boolean(dossier.asset.isRwa)
    );
    const flow = computeOrderFlowSignal(dossier.pools);
    const session = computeSessionBreakdown(dossier.priceHistory);
    const autoHeadline = generateEditorialHeadline(
      dossier.asset,
      liquidity,
      holders,
      flow,
      session
    );
    return { liquidity, holders, flow, session, autoHeadline };
  }, [dossier]);

  // Reset custom headline when switching to a different asset
  const assetIdentity = dossier ? `${dossier.asset.id}:${dossier.asset.mint}` : '';
  useEffect(() => {
    if (computed) {
      setCustomHeadline(computed.autoHeadline);
      setCustomNote('');
      setAttestSignature(null);
      setAttestError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetIdentity]);

  const activeHeadline = customHeadline || computed?.autoHeadline || '';

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  if (error) {
    return (
      <section className="rounded-lg border border-[#E2DDD2] bg-white p-8 text-center">
        <p className="text-sm text-[#9A3412]">{error}</p>
      </section>
    );
  }

  if (loading && !dossier) {
    return (
      <section
        aria-label="Loading asset dossier"
        className="rounded-lg border border-[#E2DDD2] bg-white p-6 space-y-4"
      >
        <div className="h-8 w-2/3 rounded bg-[#F3EFE6] animate-pulse" />
        <div className="h-64 w-full rounded bg-[#F3EFE6] animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="h-20 rounded bg-[#F3EFE6] animate-pulse" />
          <div className="h-20 rounded bg-[#F3EFE6] animate-pulse" />
          <div className="h-20 rounded bg-[#F3EFE6] animate-pulse" />
        </div>
      </section>
    );
  }

  if (!dossier || !computed) {
    return null;
  }

  const { asset, pools, solanaAudit } = dossier;
  const { liquidity, holders, flow, session, autoHeadline } = computed;
  const isUp = (asset.priceChange24h ?? 0) >= 0;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://pressmark.app';
  const embedUrl = buildEmbedUrl(origin, {
    coinId: asset.coinId,
    mint: asset.mint,
    days,
    title: activeHeadline,
  });
  const iframeSnippet = buildIframeSnippet(origin, {
    coinId: asset.coinId,
    mint: asset.mint,
    days,
    title: activeHeadline,
  });

  const blinkUrl = `${origin}/api/actions/attest?symbol=${encodeURIComponent(
    asset.symbol
  )}&mint=${encodeURIComponent(asset.mint || '')}&price=${encodeURIComponent(
    formatPrice(asset.priceUsd)
  )}`;

  const xThreadText = generateXThread(dossier, activeHeadline, customNote);
  const memoMarkdown = generateInvestorMemo(dossier, activeHeadline, customNote);

  const handleDownloadMemo = () => {
    const blob = new Blob([memoMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pressmark-${asset.symbol.toLowerCase()}-memo.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(dossier, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pressmark-${asset.symbol.toLowerCase()}-audit.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAttest = async () => {
    setAttesting(true);
    setAttestError(null);
    try {
      const sig = await onSignAttestation(dossier, activeHeadline);
      if (sig) setAttestSignature(sig);
    } catch (err) {
      setAttestError(
        err instanceof Error ? err.message : 'Unable to sign attestation'
      );
    } finally {
      setAttesting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left 7 cols: Broadsheet Story Card & On-Chain Verification */}
      <section
        aria-label="Live Editorial Story Canvas"
        className="xl:col-span-7 rounded-lg border border-[#E2DDD2] bg-white p-6"
      >
        {/* Top Metadata Line (Zero-pill discipline: unboxed text with · separators) */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2DDD2] pb-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#736F66]">
            <span className="font-semibold text-[#141413]">{asset.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{asset.symbol.toUpperCase()}</span>
            {asset.mint && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={`https://solscan.io/token/${asset.mint}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono underline hover:text-[#141413]"
                >
                  Mint {formatSolanaAddress(asset.mint)}
                </a>
              </>
            )}
            {asset.issuerLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>Issuer: {asset.issuerLabel}</span>
              </>
            )}
          </div>

          <div className="flex items-baseline gap-3 font-mono tabular-nums">
            <span className="text-xl font-semibold text-[#141413]">
              {formatPrice(asset.priceUsd)}
            </span>
            <span
              className={`text-xs font-semibold ${
                isUp ? 'text-[#14532D]' : 'text-[#9A3412]'
              }`}
            >
              {formatPercent(asset.priceChange24h)} (24h)
            </span>
          </div>
        </div>

        {/* Editable Broadsheet Headline */}
        <div className="mt-5">
          <div className="flex items-center justify-between gap-2 mb-1">
            <label
              htmlFor="story-headline-input"
              className="text-xs font-medium text-[#736F66]"
            >
              Editorial Headline (Editable)
            </label>
            {customHeadline !== autoHeadline && (
              <button
                type="button"
                onClick={() => setCustomHeadline(autoHeadline)}
                className="text-xs font-medium text-[#14532D] underline"
              >
                Reset Computed Insight
              </button>
            )}
          </div>
          <textarea
            id="story-headline-input"
            rows={2}
            value={activeHeadline}
            onChange={(e) => setCustomHeadline(e.target.value)}
            className="w-full min-h-[4.25rem] resize-y rounded-md border border-transparent hover:border-[#E2DDD2] focus:border-[#14532D] bg-transparent px-1 py-1 font-serif text-xl sm:text-2xl font-semibold text-[#141413] leading-snug headline-balance transition-colors"
          />
        </div>

        {/* Sub-view navigation + Timeframe */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE4] pb-3">
          <div className="inline-flex max-w-full overflow-x-auto items-center gap-1 rounded-md bg-[#F3EFE6] p-1 border border-[#E2DDD2]">
            {(
              [
                { id: 'chart', label: 'Price Story' },
                { id: 'venues', label: `DEX Venues (${pools.length})` },
                { id: 'audit', label: 'Solana Mint Audit' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`px-2.5 sm:px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  subView === tab.id
                    ? 'bg-white text-[#141413] font-semibold border border-[#E2DDD2]'
                    : 'text-[#4A4842] hover:text-[#141413]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {subView === 'chart' && (
            <div className="inline-flex items-center gap-1 rounded-md bg-[#F3EFE6] p-1 border border-[#E2DDD2]">
              {[1, 7, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onChangeDays(d)}
                  className={`px-2.5 py-1 text-xs font-mono font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    days === d
                      ? 'bg-white text-[#141413] font-semibold border border-[#E2DDD2]'
                      : 'text-[#4A4842] hover:text-[#141413]'
                  }`}
                >
                  {d === 1 ? '24H' : `${d}D`}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Main Interactive Visual Surface */}
        <div className="mt-4">
          {subView === 'chart' && (
            <EditorialChart
              points={dossier.priceHistory}
              isPositive={isUp}
              isRwa={Boolean(asset.isRwa)}
              chartSource={dossier.chartSource}
            />
          )}

          {subView === 'venues' && (
            <div className="overflow-x-auto border border-[#E2DDD2] rounded-md">
              {pools.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#736F66]">
                  No active Solana DEX liquidity pools returned for this asset.
                </div>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E2DDD2] bg-[#FBF9F5] text-[11px] font-semibold uppercase tracking-wider text-[#736F66]">
                      <th className="py-2.5 px-3">Solana Pool</th>
                      <th className="py-2.5 px-3">DEX</th>
                      <th className="py-2.5 px-3 text-right">Reserve USD</th>
                      <th className="py-2.5 px-3 text-right">24h Volume</th>
                      <th className="py-2.5 px-3 text-right">Buys / Sells</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4] text-xs">
                    {pools.map((p) => (
                      <tr key={p.address} className="hover:bg-[#FBF9F5]">
                        <td className="py-2.5 px-3 font-medium text-[#141413]">
                          <a
                            href={`https://www.geckoterminal.com/solana/pools/${p.address}`}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:underline"
                          >
                            {p.name}
                          </a>
                        </td>
                        <td className="py-2.5 px-3 text-[#4A4842]">{p.dexName}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#141413]">
                          {formatCompactUsd(p.reserveUsd)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#141413]">
                          {formatCompactUsd(p.volume24hUsd)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#4A4842]">
                          <span className="text-[#14532D]">{p.buys24h}</span> /{' '}
                          <span className="text-[#9A3412]">{p.sells24h}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {subView === 'audit' && (
            <div className="space-y-4 rounded-md border border-[#E2DDD2] bg-[#FBF9F5] p-4">
              {!solanaAudit || !solanaAudit.rpcVerified ? (
                <p className="text-sm text-[#736F66]">
                  Live Solana Mainnet SPL mint verification is available when a Solana mint address is attached.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-b border-[#E2DDD2] pb-3">
                    <div>
                      <div className="text-[#736F66]">RPC Slot</div>
                      <div className="mt-0.5 font-mono tabular-nums font-semibold text-[#141413]">
                        {solanaAudit.slot?.toLocaleString() ?? 'Live'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#736F66]">Total Supply</div>
                      <div className="mt-0.5 font-mono tabular-nums font-semibold text-[#141413]">
                        {solanaAudit.supplyUi.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#736F66]">Mint Authority</div>
                      <div
                        className={`mt-0.5 font-mono font-semibold ${
                          solanaAudit.mintAuthority && !asset.isRwa
                            ? 'text-[#9A3412]'
                            : 'text-[#14532D]'
                        }`}
                      >
                        {solanaAudit.mintAuthority
                          ? formatSolanaAddress(solanaAudit.mintAuthority)
                          : 'Revoked'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#736F66]">Freeze Authority</div>
                      <div className="mt-0.5 font-mono font-semibold text-[#141413]">
                        {solanaAudit.freezeAuthority
                          ? formatSolanaAddress(solanaAudit.freezeAuthority)
                          : 'Disabled'}
                      </div>
                    </div>
                  </div>

                  {solanaAudit.topHolders.length > 0 ? (
                    <div>
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="font-semibold text-[#141413]">
                          Top SPL Token Accounts (Solana Mainnet RPC)
                        </span>
                        <span className="font-mono tabular-nums text-[#4A4842]">
                          Top 10 Share:{' '}
                          {solanaAudit.top10SharePercent !== null
                            ? `${solanaAudit.top10SharePercent.toFixed(2)}%`
                            : '—'}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {solanaAudit.topHolders.slice(0, 6).map((h, i) => (
                          <div
                            key={h.address}
                            className="flex items-center gap-3 text-xs font-mono tabular-nums"
                          >
                            <span className="w-5 text-[#736F66]">#{i + 1}</span>
                            <a
                              href={`https://solscan.io/account/${h.address}`}
                              target="_blank"
                              rel="noreferrer"
                              className="w-28 text-[#141413] underline hover:text-[#14532D]"
                            >
                              {formatSolanaAddress(h.address)}
                            </a>
                            <div className="flex-1 h-2 rounded-sm bg-[#E6E0D3] overflow-hidden">
                              <div
                                className="h-full bg-[#14532D]"
                                style={{ width: `${Math.min(100, h.sharePercent)}%` }}
                              />
                            </div>
                            <span className="w-16 text-right text-[#141413]">
                              {h.sharePercent.toFixed(2)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[#736F66]">
                      {solanaAudit.mint === 'So11111111111111111111111111111111111111112'
                        ? 'Native SOL wrapping accounts reflect wrapped WSOL escrow rather than total native SOL supply.'
                        : 'Top holder account balances are temporarily unavailable from Solana public RPC.'}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* 3-Column Quantitative Insight Breakdown */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-[#E2DDD2] pt-4">
          <div>
            <div className="text-xs font-semibold text-[#736F66]">
              On-Chain Liquidity
            </div>
            <div className="mt-1 font-mono tabular-nums text-base font-semibold text-[#141413]">
              {formatCompactUsd(liquidity.totalReserveUsd)}
            </div>
            <p className="mt-1 text-xs text-[#4A4842] leading-snug">
              {liquidity.verdict} · {liquidity.topDexName} (
              {liquidity.topDexSharePercent.toFixed(0)}% of DEX volume)
            </p>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#736F66]">
              Issuer & Supply Audit
            </div>
            <div
              className={`mt-1 text-base font-semibold ${
                holders.riskTone === 'caution'
                  ? 'text-[#9A3412]'
                  : holders.riskTone === 'verified'
                    ? 'text-[#14532D]'
                    : 'text-[#141413]'
              }`}
            >
              {holders.governanceLabel}
            </div>
            <p className="mt-1 text-xs text-[#4A4842] leading-snug">
              {holders.summary}
            </p>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#736F66]">
              {session && asset.isRwa ? 'Off-Hours Discovery' : '24h DEX Order Flow'}
            </div>
            <div className="mt-1 font-mono tabular-nums text-base font-semibold text-[#141413]">
              {session && asset.isRwa
                ? `${session.offHoursMoveSharePercent.toFixed(1)}% Outside NYSE`
                : flow.regime}
            </div>
            <p className="mt-1 text-xs text-[#4A4842] leading-snug">
              {session && asset.isRwa
                ? `${session.offHoursAvgStepPercent.toFixed(3)}% avg step off-hours vs ${session.marketHoursAvgStepPercent.toFixed(3)}% open`
                : flow.totalTxns > 0
                  ? `${flow.buys24h.toLocaleString()} buys vs ${flow.sells24h.toLocaleString()} sells (${flow.buyRatioPercent?.toFixed(0)}% buy ratio)`
                  : `24h Global Volume: ${formatCompactUsd(asset.volume24hUsd)}`}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE4] pt-3 text-[11px] text-[#736F66]">
          <span>
            Data by{' '}
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-[#141413]"
            >
              CoinGecko API
            </a>{' '}
            · Verified via Solana Mainnet RPC
          </span>
          <span className="font-mono">
            MCap {formatCompactUsd(asset.marketCapUsd)} · FDV {formatCompactUsd(asset.fdvUsd)}
          </span>
        </div>
      </section>

      {/* Right 5 cols: Media & Institutional Publishing Studio */}
      <aside
        ref={publishSectionRef}
        aria-label="Publish and Export Data Story"
        className="xl:col-span-5 rounded-lg border border-[#E2DDD2] bg-white p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E2DDD2] pb-4">
          <div>
            <p className="text-xs font-medium text-[#736F66]">
              Media & RFC-18 Issuer Reporting
            </p>
            <h2 className="mt-0.5 font-serif text-xl font-semibold text-[#141413]">
              Publishable Output
            </h2>
          </div>

          <button
            type="button"
            onClick={() => exportStoryCardPng(dossier, activeHeadline, customNote)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#141413] px-3 py-1.5 text-xs font-semibold text-[#FBF9F5] hover:bg-[#2B2926] transition-colors whitespace-nowrap shrink-0"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Export PNG Card
          </button>
        </div>

        {/* Optional Analyst Commentary Input */}
        <div>
          <label
            htmlFor="analyst-note-input"
            className="block text-xs font-semibold text-[#141413] mb-1"
          >
            Analyst Note (Embedded in Memo, Thread & PNG)
          </label>
          <textarea
            id="analyst-note-input"
            rows={2}
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="Add context on liquidity shifts, RWA mints, or governance catalysts…"
            className="w-full rounded-md border border-[#D4CEC0] bg-[#FBF9F5] px-3 py-2 text-xs text-[#141413] placeholder:text-[#736F66]"
          />
        </div>

        {/* Output Format Switcher */}
        <div
          role="tablist"
          aria-label="Output format"
          className="grid grid-cols-4 gap-1 rounded-md bg-[#F3EFE6] p-1 border border-[#E2DDD2]"
        >
          {(
            [
              { id: 'thread', label: 'X Thread' },
              { id: 'memo', label: 'Memo' },
              { id: 'embed', label: 'Live Embed' },
              { id: 'blink', label: 'Solana Blink' },
            ] as const
          ).map((fmt) => (
            <button
              key={fmt.id}
              type="button"
              role="tab"
              aria-selected={mediaFormat === fmt.id}
              onClick={() => setMediaFormat(fmt.id)}
              className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                mediaFormat === fmt.id
                  ? 'bg-white text-[#141413] font-semibold border border-[#E2DDD2]'
                  : 'text-[#4A4842] hover:text-[#141413]'
              }`}
            >
              {fmt.label}
            </button>
          ))}
        </div>

        {mediaFormat === 'thread' && (
          <div className="space-y-3">
            <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-md border border-[#E2DDD2] bg-[#FBF9F5] p-3.5 font-sans text-xs text-[#141413] leading-relaxed">
              {xThreadText}
            </pre>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => copyText('thread', xThreadText)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534] transition-colors whitespace-nowrap"
              >
                {copiedId === 'thread' ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Copied Thread
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy X Thread
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D4CEC0] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#F3EFE6] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" /> Audit JSON
              </button>
            </div>
          </div>
        )}

        {mediaFormat === 'memo' && (
          <div className="space-y-3">
            <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-md border border-[#E2DDD2] bg-[#FBF9F5] p-3.5 font-mono text-[11px] text-[#141413] leading-relaxed">
              {memoMarkdown}
            </pre>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => copyText('memo', memoMarkdown)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534] transition-colors whitespace-nowrap"
              >
                {copiedId === 'memo' ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Copied Markdown
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy Markdown Memo
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadMemo}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D4CEC0] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#F3EFE6] whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5" /> Download .md
              </button>
            </div>
          </div>
        )}

        {mediaFormat === 'embed' && (
          <div className="space-y-3">
            <p className="text-xs text-[#4A4842] leading-relaxed">
              Drop this live iframe into Substack, Ghost, Mirror, or Notion. Readers
              always see current CoinGecko spot prices and Solana mint status after
              you publish.
            </p>
            <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-[#E2DDD2] bg-[#FBF9F5] p-3 font-mono text-[11px] text-[#141413]">
              {iframeSnippet}
            </pre>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => copyText('embed', iframeSnippet)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534] transition-colors whitespace-nowrap"
              >
                {copiedId === 'embed' ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Copied Iframe
                  </>
                ) : (
                  <>
                    <Code2 className="h-3.5 w-3.5" /> Copy Iframe Code
                  </>
                )}
              </button>
              <a
                href={embedUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D4CEC0] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#F3EFE6] whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open Live Embed
              </a>
            </div>
          </div>
        )}

        {mediaFormat === 'blink' && (
          <div className="space-y-3">
            <p className="text-xs text-[#4A4842] leading-relaxed">
              Verify authorship and anchor this CoinGecko brief snapshot onto Solana
              Mainnet via a Memo Program transaction or share the Solana Action URL.
            </p>
            <div className="rounded-md border border-[#E2DDD2] bg-[#FBF9F5] p-3 space-y-1.5">
              <div className="text-[11px] font-semibold text-[#736F66]">
                Solana Action Endpoint (Blink Spec v2.1)
              </div>
              <div className="font-mono text-[11px] break-all text-[#141413]">
                {blinkUrl}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAttest}
                disabled={attesting}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534] transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {attesting
                  ? 'Signing…'
                  : walletAddress
                    ? 'Sign Brief Attestation'
                    : 'Connect Wallet to Attest'}
              </button>
              <button
                type="button"
                onClick={() => copyText('blink', blinkUrl)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D4CEC0] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#F3EFE6] whitespace-nowrap"
              >
                {copiedId === 'blink' ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Copied Blink URL
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy Blink URL
                  </>
                )}
              </button>
            </div>

            {attestSignature && (
              <div className="rounded-md border border-[#14532D]/30 bg-[#F3EFE6] p-3 text-xs text-[#14532D]">
                Attestation signed by {formatSolanaAddress(walletAddress)}:
                <div className="mt-1 font-mono text-[11px] break-all">
                  {attestSignature}
                </div>
              </div>
            )}
            {attestError && (
              <p className="text-xs text-[#9A3412]">{attestError}</p>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};
