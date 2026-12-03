import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Search } from 'lucide-react';
import type { WalletAuditResponse } from '../types/market';
import {
  formatCompactUsd,
  formatPercent,
  formatPrice,
  formatSolanaAddress,
  generateWalletBriefMarkdown,
} from '../utils/insights';

interface TreasuryAuditViewProps {
  connectedWallet: string | null;
  userApiKey: string;
  onInspectMint: (mint: string) => void;
}

interface SampleAddress {
  label: string;
  address: string;
}

export const TreasuryAuditView: React.FC<TreasuryAuditViewProps> = ({
  connectedWallet,
  userApiKey,
  onInspectMint,
}) => {
  const [addressInput, setAddressInput] = useState(
    connectedWallet || '6iQKfEyhr3bZMotVkW6beNZz5CPAkiwvgV2CTje9pVSS'
  );
  const [samples, setSamples] = useState<SampleAddress[]>([]);
  const [audit, setAudit] = useState<WalletAuditResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const runAudit = async (targetAddress: string) => {
    const trimmed = targetAddress.trim();
    if (!trimmed) {
      setError('Enter a valid Solana wallet or treasury address.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const headers: Record<string, string> = {};
      if (userApiKey) headers['x-cg-user-key'] = userApiKey;
      const res = await fetch(
        `/api/wallet?address=${encodeURIComponent(trimmed)}`,
        { headers }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to audit Solana wallet');
      }
      setAudit(data as WalletAuditResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to audit address');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch('/api/wallet/samples')
      .then((r) => r.json())
      .then((d) => setSamples(d.samples || []))
      .catch(() => setSamples([]));
  }, []);

  useEffect(() => {
    if (connectedWallet) {
      setAddressInput(connectedWallet);
      runAudit(connectedWallet);
    } else {
      runAudit(addressInput);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectedWallet]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runAudit(addressInput);
  };

  const handleCopyBrief = async () => {
    if (!audit) return;
    await navigator.clipboard.writeText(generateWalletBriefMarkdown(audit));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadCsv = () => {
    if (!audit) return;
    const header = 'Symbol,Name,Mint,Balance,PriceUSD,ValueUSD\n';
    const rows = audit.holdings
      .map(
        (h) =>
          `${JSON.stringify(h.symbol)},${JSON.stringify(h.name)},${h.mint},${h.amount},${h.priceUsd ?? ''},${h.valueUsd.toFixed(2)}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pressmark-treasury-${audit.address.slice(0, 6)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-label="Solana Treasury and Wallet Brief"
      className="space-y-6"
    >
      <div className="rounded-lg border border-[#E2DDD2] bg-white p-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#E2DDD2] pb-5">
          <div>
            <p className="text-xs font-medium text-[#736F66]">
              Solana RFS RFC-18 · Institutional Reporting & Exposure Brief
            </p>
            <h1 className="mt-1 font-serif text-3xl font-semibold text-[#141413]">
              Solana Treasury & Wallet Audit
            </h1>
            <p className="mt-1.5 text-sm text-[#4A4842] max-w-2xl">
              Reads live SPL and Token-2022 balances from Solana Mainnet RPC and
              prices every holding against CoinGecko & GeckoTerminal pools.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto lg:min-w-[440px]"
          >
            <label htmlFor="treasury-address-input" className="sr-only">
              Solana wallet or treasury address
            </label>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#736F66]" />
              <input
                id="treasury-address-input"
                type="text"
                value={addressInput}
                onChange={(e) => setAddressInput(e.target.value)}
                placeholder="Paste any Solana wallet or DAO treasury address…"
                className="w-full rounded-md border border-[#D4CEC0] bg-[#FBF9F5] pl-8 pr-3 py-2 text-xs font-mono text-[#141413]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="rounded-md bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {loading ? 'Auditing…' : 'Audit Address'}
            </button>
          </form>
        </div>

        {/* Sample institutional addresses */}
        {samples.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#736F66]">
            <span>Verified examples:</span>
            {samples.map((s) => (
              <button
                key={s.address}
                type="button"
                onClick={() => {
                  setAddressInput(s.address);
                  runAudit(s.address);
                }}
                className="rounded border border-[#D4CEC0] bg-[#FBF9F5] px-2.5 py-1 text-xs font-medium text-[#141413] hover:border-[#14532D] transition-colors whitespace-nowrap"
              >
                {s.label}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-md border border-[#9A3412]/30 bg-[#FBF9F5] p-4 text-sm text-[#9A3412]">
            {error}
          </div>
        )}

        {loading && !audit && (
          <div className="mt-6 space-y-3">
            <div className="h-24 rounded bg-[#F3EFE6] animate-pulse" />
            <div className="h-48 rounded bg-[#F3EFE6] animate-pulse" />
          </div>
        )}

        {audit && (
          <div className="mt-6 space-y-6">
            {/* Summary Metrics Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border border-[#E2DDD2] bg-[#FBF9F5] rounded-md p-4">
              <div>
                <div className="text-xs font-semibold text-[#736F66]">
                  Total Priced NAV
                </div>
                <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#141413]">
                  {formatCompactUsd(audit.totalValueUsd)}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-[#736F66]">
                  Native SOL Exposure
                </div>
                <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#141413]">
                  {audit.nativeSharePercent.toFixed(1)}%
                </div>
                <div className="text-xs font-mono tabular-nums text-[#736F66]">
                  {audit.solBalance.toFixed(3)} SOL
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-[#736F66]">
                  Stablecoin Reserves
                </div>
                <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#14532D]">
                  {audit.stablecoinSharePercent.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-[#736F66]">
                  Long-Tail Exposure
                </div>
                <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#141413]">
                  {audit.longTailSharePercent.toFixed(1)}%
                </div>
              </div>
            </div>

            {/* Export toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#736F66] font-mono">
                Address: {formatSolanaAddress(audit.address, 6, 6)} · Slot{' '}
                {audit.slot?.toLocaleString() ?? 'Live'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyBrief}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#141413] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2B2926] whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Copied Brief
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy Treasury Brief
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D4CEC0] bg-white px-3.5 py-2 text-xs font-medium text-[#141413] hover:bg-[#F3EFE6] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" /> Download CSV
                </button>
              </div>
            </div>

            {/* Holdings Table */}
            <div className="overflow-x-auto border border-[#E2DDD2] rounded-md">
              {audit.holdings.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#736F66]">
                  No non-zero SOL or SPL token balances found at this address.
                </div>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E2DDD2] bg-[#FBF9F5] text-[11px] font-semibold uppercase tracking-wider text-[#736F66]">
                      <th className="py-2.5 px-3">Asset</th>
                      <th className="py-2.5 px-3 text-right">Balance</th>
                      <th className="py-2.5 px-3 text-right">Spot Price</th>
                      <th className="py-2.5 px-3 text-right">Value USD</th>
                      <th className="py-2.5 px-3 text-right">24h</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4] text-xs">
                    {audit.holdings.map((h) => (
                      <tr key={h.mint} className="hover:bg-[#FBF9F5]">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[#141413]">
                            {h.name}{' '}
                            <span className="font-mono text-[#736F66]">
                              {h.symbol}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-[#736F66]">
                            {formatSolanaAddress(h.mint, 5, 5)}
                            {h.isStablecoin ? ' · Stablecoin' : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#141413]">
                          {h.amount.toLocaleString('en-US', {
                            maximumFractionDigits: 4,
                          })}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#4A4842]">
                          {formatPrice(h.priceUsd)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#141413]">
                          {formatCompactUsd(h.valueUsd)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#4A4842]">
                          {formatPercent(h.priceChange24h)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => onInspectMint(h.mint)}
                            className="rounded border border-[#D4CEC0] bg-white px-2.5 py-1 text-xs font-medium text-[#141413] hover:border-[#14532D] whitespace-nowrap"
                          >
                            Story
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="text-[11px] text-[#736F66] flex items-center justify-between border-t border-[#EFECE4] pt-3">
              <span>Data by CoinGecko API · Balances verified via Solana Mainnet RPC</span>
              <span className="font-mono">
                {new Date(audit.updatedAt).toUTCString()}
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
