import React, { useState } from 'react';
import { Search, RefreshCw } from 'lucide-react';
import type { DeskAsset, DeskCategory, DeskResponse } from '../types/market';
import { formatCompactUsd, formatPercent, formatPrice } from '../utils/insights';

interface DeskScannerProps {
  activeCategory: DeskCategory;
  onSelectCategory: (cat: DeskCategory) => void;
  deskData: DeskResponse | null;
  loading: boolean;
  error: string | null;
  selectedAssetKey: string;
  onSelectAsset: (asset: { coinId: string | null; mint: string | null }) => void;
  onRefresh: () => void;
  onSearchLookup: (query: string) => Promise<
    Array<{ coinId: string | null; mint: string | null; symbol: string; name: string }>
  >;
}

const CATEGORIES: Array<{ id: DeskCategory; label: string }> = [
  { id: 'ecosystem', label: 'Solana Leaders' },
  { id: 'rwa', label: 'RWA & Tokenized Equities' },
  { id: 'depin', label: 'DePIN Networks' },
  { id: 'trending', label: 'Trending Pools' },
];

export const DeskScanner: React.FC<DeskScannerProps> = ({
  activeCategory,
  onSelectCategory,
  deskData,
  loading,
  error,
  selectedAssetKey,
  onSelectAsset,
  onRefresh,
  onSearchLookup,
}) => {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<
    Array<{ coinId: string | null; mint: string | null; symbol: string; name: string }>
  >([]);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearching(true);
    setSearchMessage(null);
    try {
      const results = await onSearchLookup(trimmed);
      setSearchResults(results);
      if (results.length === 1) {
        onSelectAsset({ coinId: results[0].coinId, mint: results[0].mint });
        setSearchResults([]);
      } else if (results.length === 0) {
        setSearchMessage('No matching Solana mint or CoinGecko asset found.');
      }
    } catch {
      setSearchMessage('Lookup unavailable right now. Try pasting a Solana mint address.');
    } finally {
      setSearching(false);
    }
  };

  const getAssetKey = (a: DeskAsset) => a.coinId || a.mint || a.id;

  return (
    <section
      aria-label="Solana Market Research Desk"
      className="rounded-lg border border-[#E2DDD2] bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2DDD2] pb-4">
        <div>
          <p className="text-xs font-medium text-[#736F66]">
            Solana Market Coverage · CoinGecko + GeckoTerminal
          </p>
          <h2 className="mt-0.5 font-serif text-xl font-semibold text-[#141413]">
            Long-Tail Research Desk
          </h2>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#D4CEC0] bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#F3EFE6] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Desk
        </button>
      </div>

      {/* Category segmented control + Universal Mint Lookup */}
      <div className="mt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Market Desk Sectors"
          className="inline-flex flex-wrap items-center gap-1 rounded-md bg-[#F3EFE6] p-1 border border-[#E2DDD2]"
        >
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectCategory(cat.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-[#141413] font-semibold shadow-xs border border-[#E2DDD2]'
                    : 'text-[#4A4842] hover:text-[#141413]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleLookup} className="flex items-center gap-2 w-full lg:w-auto lg:min-w-[340px]">
          <label htmlFor="mint-lookup-input" className="sr-only">
            Search symbol or paste Solana mint address
          </label>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#736F66]" />
            <input
              id="mint-lookup-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ticker or paste Solana SPL mint…"
              className="w-full rounded-md border border-[#D4CEC0] bg-[#FBF9F5] pl-8 pr-3 py-1.5 text-xs text-[#141413] placeholder:text-[#736F66]"
            />
          </div>
          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="rounded-md bg-[#141413] px-3.5 py-1.5 text-xs font-semibold text-[#FBF9F5] hover:bg-[#2A2926] transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            {searching ? 'Checking…' : 'Inspect'}
          </button>
        </form>
      </div>

      {/* Optional search disambiguation results */}
      {searchResults.length > 1 && (
        <div className="mt-3 rounded-md border border-[#E2DDD2] bg-[#FBF9F5] p-3">
          <div className="flex items-center justify-between text-xs text-[#736F66] mb-2">
            <span>Select matching Solana asset</span>
            <button
              type="button"
              onClick={() => setSearchResults([])}
              className="text-xs text-[#4A4842] hover:text-[#141413]"
            >
              Dismiss
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {searchResults.map((r, i) => (
              <button
                key={`${r.mint || r.coinId}-${i}`}
                type="button"
                onClick={() => {
                  onSelectAsset({ coinId: r.coinId, mint: r.mint });
                  setSearchResults([]);
                }}
                className="rounded border border-[#D4CEC0] bg-white px-2.5 py-1 text-xs font-medium text-[#141413] hover:border-[#14532D] transition-colors whitespace-nowrap"
              >
                {r.symbol} · {r.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {searchMessage && (
        <p className="mt-3 text-xs text-[#9A3412]">{searchMessage}</p>
      )}

      {deskData?.notice && (
        <p className="mt-3 text-xs text-[#736F66]">{deskData.notice}</p>
      )}

      {/* High-density financial data grid */}
      <div className="mt-4 overflow-x-auto">
        {error ? (
          <div className="rounded-md border border-[#E2DDD2] bg-[#FBF9F5] p-6 text-center">
            <p className="text-sm text-[#9A3412]">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="mt-3 rounded-md border border-[#D4CEC0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141413] hover:bg-[#F3EFE6]"
            >
              Retry CoinGecko Fetch
            </button>
          </div>
        ) : loading && !deskData ? (
          <div className="space-y-2 py-2" aria-label="Loading market desk">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-10 w-full rounded bg-[#F3EFE6] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E2DDD2] text-[11px] font-semibold uppercase tracking-wider text-[#736F66]">
                <th className="py-2.5 pr-3">Asset</th>
                <th className="py-2.5 px-3 text-right">Spot Price</th>
                <th className="py-2.5 px-3 text-right">24h</th>
                <th className="py-2.5 px-3 text-right hidden sm:table-cell">
                  {activeCategory === 'trending' ? 'Pool Reserve' : 'Market Cap'}
                </th>
                <th className="py-2.5 px-3 text-right hidden md:table-cell">24h Vol</th>
                <th className="py-2.5 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE4] text-sm">
              {(deskData?.assets || []).map((asset) => {
                const key = getAssetKey(asset);
                const isSelected = key === selectedAssetKey;
                const up = (asset.priceChange24h ?? 0) >= 0;
                return (
                  <tr
                    key={key}
                    className={`transition-colors ${
                      isSelected ? 'bg-[#F3EFE6]' : 'hover:bg-[#FBF9F5]'
                    }`}
                  >
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2.5">
                        {asset.imageUrl ? (
                          <img
                            src={asset.imageUrl}
                            alt={asset.name}
                            referrerPolicy="no-referrer"
                            className="h-6 w-6 rounded-full border border-[#E2DDD2] object-cover shrink-0 bg-[#F3EFE6]"
                          />
                        ) : (
                          <div className="flex h-6 w-6 items-center justify-center rounded-full border border-[#E2DDD2] bg-[#F3EFE6] text-[10px] font-mono font-semibold text-[#4A4842] shrink-0">
                            {asset.symbol.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-[#141413] truncate">
                              {asset.name}
                            </span>
                            <span className="font-mono text-xs text-[#736F66] shrink-0">
                              {asset.symbol.toUpperCase()}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#736F66] truncate">
                            {asset.issuerLabel
                              ? `${asset.issuerLabel} · Tokenized RWA`
                              : asset.topDexName
                                ? `${asset.topDexName}${asset.poolAgeHours !== null && asset.poolAgeHours !== undefined ? ` · ${Math.round(asset.poolAgeHours)}h old` : ''}`
                                : 'Solana SPL'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-medium text-[#141413]">
                      {formatPrice(asset.priceUsd)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold ${
                        asset.priceChange24h === null
                          ? 'text-[#736F66]'
                          : up
                            ? 'text-[#14532D]'
                            : 'text-[#9A3412]'
                      }`}
                    >
                      {formatPercent(asset.priceChange24h)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#4A4842] hidden sm:table-cell">
                      {activeCategory === 'trending'
                        ? formatCompactUsd(asset.poolLiquidityUsd)
                        : formatCompactUsd(asset.marketCapUsd ?? asset.fdvUsd)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#4A4842] hidden md:table-cell">
                      {formatCompactUsd(asset.volume24hUsd)}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onSelectAsset({ coinId: asset.coinId, mint: asset.mint })
                        }
                        aria-label={`Open data story for ${asset.name}`}
                        className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-[#14532D] text-white'
                            : 'border border-[#D4CEC0] bg-white text-[#141413] hover:border-[#14532D]'
                        }`}
                      >
                        {isSelected ? 'Active' : 'Story'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE4] pt-2.5 text-[11px] text-[#736F66]">
        <span>
          Data by{' '}
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
            className="underline hover:text-[#141413]"
          >
            CoinGecko API
          </a>
        </span>
        {deskData?.updatedAt && (
          <span className="font-mono tabular-nums">
            Updated {new Date(deskData.updatedAt).toLocaleTimeString()}
          </span>
        )}
      </div>
    </section>
  );
};
