/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { DeskScanner } from './components/DeskScanner';
import { EmbedCardView } from './components/EmbedCardView';
import { ProvenanceModal } from './components/ProvenanceModal';
import { StoryStudio } from './components/StoryStudio';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { TreasuryAuditView } from './components/TreasuryAuditView';
import type { DeskCategory, DeskResponse, StoryDossier } from './types/market';
import { fetchApiJson } from './lib/api';
import { connectSolanaWallet, getInjectedSolanaWallets, signSolanaMessage, type DetectedSolanaWallet } from './lib/solanaWallet';

interface SolanaProvider {
  isPhantom?: boolean;
  publicKey?: { toString: () => string };
  connect: () => Promise<{ publicKey: { toString: () => string } }>;
  disconnect?: () => Promise<void>;
  signMessage?: (msg: Uint8Array, encoding?: string) => Promise<{ signature: Uint8Array }>;
}

declare global {
  interface Window {
    solana?: SolanaProvider;
  }
}

export default function App() {
  const searchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const isEmbed = searchParams?.get('embed') === '1';

  if (isEmbed && searchParams) {
    return (
      <EmbedCardView
        coinId={searchParams.get('coin')}
        mint={searchParams.get('mint')}
        days={Number(searchParams.get('days') || 7)}
        customTitle={searchParams.get('title')}
      />
    );
  }

  return <MainWorkspace />;
}

function MainWorkspace() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [activeCategory, setActiveCategory] = useState<DeskCategory>('ecosystem');
  const [deskData, setDeskData] = useState<DeskResponse | null>(null);
  const [deskLoading, setDeskLoading] = useState(false);
  const [deskError, setDeskError] = useState<string | null>(null);

  const [selectedAsset, setSelectedAsset] = useState<{
    coinId: string | null;
    mint: string | null;
  }>({
    coinId: 'solana',
    mint: 'So11111111111111111111111111111111111111112',
  });
  const [days, setDays] = useState<number>(7);
  const [dossier, setDossier] = useState<StoryDossier | null>(null);
  const [storyLoading, setStoryLoading] = useState(false);
  const [storyError, setStoryError] = useState<string | null>(null);

  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);
  const [provenanceOpen, setProvenanceOpen] = useState(false);
  const [hasServerKey, setHasServerKey] = useState(false);
  const [userApiKey, setUserApiKey] = useState<string>(() => {
    try {
      return sessionStorage.getItem('pressmark_cg_key') || '';
    } catch {
      return '';
    }
  });

  const publishSectionRef = useRef<HTMLDivElement | null>(null);
  const walletRef = useRef<DetectedSolanaWallet | null>(null);

  useEffect(() => {
    let active = true;
    fetchApiJson<{ hasServerCgKey: boolean }>('/api/health')
      .then((data) => {
        if (active) setHasServerKey(Boolean(data.hasServerCgKey));
      })
      .catch(() => {
        if (active) setHasServerKey(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchDesk = useCallback(
    async (category: DeskCategory) => {
      setDeskLoading(true);
      setDeskError(null);
      try {
        const headers: Record<string, string> = {};
        if (userApiKey) headers['x-cg-user-key'] = userApiKey;
        const data = await fetchApiJson<DeskResponse>(
          `/api/desk?category=${encodeURIComponent(category)}`,
          { headers }
        );
        setDeskData(data);
      } catch (err) {
        setDeskError(
          err instanceof Error ? err.message : 'Unable to fetch market desk'
        );
      } finally {
        setDeskLoading(false);
      }
    },
    [userApiKey]
  );

  const fetchStory = useCallback(
    async (target: { coinId: string | null; mint: string | null }, windowDays: number) => {
      setStoryLoading(true);
      setStoryError(null);
      try {
        const qs = new URLSearchParams();
        if (target.coinId) qs.set('coinId', target.coinId);
        if (target.mint) qs.set('mint', target.mint);
        qs.set('days', String(windowDays));

        const headers: Record<string, string> = {};
        if (userApiKey) headers['x-cg-user-key'] = userApiKey;

        const data = await fetchApiJson<StoryDossier>(`/api/story?${qs.toString()}`, {
          headers,
        });
        setDossier(data);
      } catch (err) {
        setStoryError(
          err instanceof Error ? err.message : 'Unable to load asset story'
        );
      } finally {
        setStoryLoading(false);
      }
    },
    [userApiKey]
  );

  useEffect(() => {
    fetchDesk(activeCategory);
  }, [activeCategory, fetchDesk]);

  useEffect(() => {
    fetchStory(selectedAsset, days);
  }, [selectedAsset, days, fetchStory]);

  const handleSaveApiKey = (key: string) => {
    setUserApiKey(key);
    try {
      if (key) sessionStorage.setItem('pressmark_cg_key', key);
      else sessionStorage.removeItem('pressmark_cg_key');
    } catch {
      // Ignore storage error
    }
  };

  const handleSearchLookup = async (query: string) => {
    const headers: Record<string, string> = {};
    if (userApiKey) headers['x-cg-user-key'] = userApiKey;
    const data = await fetchApiJson<{
      results?: Array<{ coinId: string | null; mint: string | null; symbol: string; name: string }>;
    }>(`/api/lookup?q=${encodeURIComponent(query)}`, { headers });
    return data.results || [];
  };

  const handleWalletAction = async () => {
    setWalletNotice(null);
    const wallet = getInjectedSolanaWallets()[0];

    if (!wallet) {
      const embedded = window.self !== window.top;
      setWalletNotice(
        embedded
          ? 'No wallet provider is available inside this embedded preview. Open Pressmark in a normal browser tab with the Solflare extension enabled.'
          : 'No Solana wallet provider was detected. Install or enable the Solflare browser extension, then reload Pressmark.'
      );
      setActiveTab('treasury');
      return;
    }

    try {
      const address = await connectSolanaWallet(wallet);
      walletRef.current = wallet;
      setWalletAddress(address);
      setWalletNotice(`Connected to ${wallet.name}.`);
      setActiveTab('treasury');
    } catch (error) {
      setWalletNotice(
        error instanceof Error
          ? `Could not connect to ${wallet.name}: ${error.message}`
          : `Could not connect to ${wallet.name}. Unlock the wallet and try again.`
      );
      setActiveTab('treasury');
    }
  };

  const handleSignAttestation = async (
    targetDossier: StoryDossier,
    headline: string
  ): Promise<string | null> => {
    const wallet = walletRef.current || getInjectedSolanaWallets()[0];
    if (!wallet) {
      throw new Error(
        'No Solana wallet was detected. Open Pressmark in a normal browser tab with the Solflare extension enabled, or copy the Blink URL to sign externally.'
      );
    }

    const pubkey = await connectSolanaWallet(wallet);
    walletRef.current = wallet;
    setWalletAddress(pubkey);

    const payload = `Pressmark Brief Attestation\nAsset: ${targetDossier.asset.symbol}\nMint: ${targetDossier.asset.mint || 'multi-chain'}\nHeadline: ${headline}\nTimestamp: ${new Date().toISOString()}\nSource: CoinGecko API`;
    const encoded = new TextEncoder().encode(payload);
    const signature = await signSolanaMessage(wallet, encoded);
    const hexSig = Array.from(signature)
      .slice(0, 24)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `${hexSig}…`;
  };

  const selectedAssetKey = selectedAsset.coinId || selectedAsset.mint || 'solana';

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#141413]">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onJumpToPublish={() => {
          setTimeout(() => {
            publishSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
          }, 50);
        }}
        onOpenProvenance={() => setProvenanceOpen(true)}
        walletAddress={walletAddress}
        onWalletAction={handleWalletAction}
      />

      <main className="flex-1 mx-auto w-full max-w-[1400px] px-6 py-7 space-y-7">
        {/* Clean Editorial Masthead */}
        <section className="border-b border-[#E2DDD2] pb-5">
          <div className="max-w-3xl">
            <p className="text-xs font-medium text-[#736F66]">
              Solana Market Intelligence & Issuer Reporting OS · RFC-18
            </p>
            <h1 className="mt-1 font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#141413] headline-balance">
              Turn Solana market data into live, verifiable stories.
            </h1>
            <p className="mt-2 text-sm text-[#4A4842] leading-relaxed">
              Combine CoinGecko long-tail pricing, Solana DEX pool depth, and live
              SPL mint audits into embeddable newsletter charts, PNG cards, and
              institutional briefs.
            </p>
          </div>
        </section>

        {walletNotice && (
          <div className="rounded-md border border-[#D4CEC0] bg-[#F3EFE6] px-4 py-2.5 text-xs text-[#141413] flex items-center justify-between gap-4">
            <span>{walletNotice}</span>
            <button
              type="button"
              onClick={() => setWalletNotice(null)}
              className="font-semibold text-[#4A4842] hover:text-[#141413] whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'studio' ? (
          <div className="space-y-7">
            <StoryStudio
              dossier={dossier}
              loading={storyLoading}
              error={storyError}
              days={days}
              onChangeDays={setDays}
              walletAddress={walletAddress}
              onSignAttestation={handleSignAttestation}
              publishSectionRef={publishSectionRef}
            />

            <DeskScanner
              activeCategory={activeCategory}
              onSelectCategory={(cat) => {
                setActiveCategory(cat);
              }}
              deskData={deskData}
              loading={deskLoading}
              error={deskError}
              selectedAssetKey={selectedAssetKey}
              onSelectAsset={(target) => {
                setSelectedAsset(target);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onRefresh={() => fetchDesk(activeCategory)}
              onSearchLookup={handleSearchLookup}
            />
          </div>
        ) : (
          <TreasuryAuditView
            connectedWallet={walletAddress}
            userApiKey={userApiKey}
            onInspectMint={(mint) => {
              setSelectedAsset({ coinId: null, mint });
              setActiveTab('studio');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </main>

      <footer className="border-t border-[#E2DDD2] bg-[#FBF9F5] mt-10">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-[#736F66]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-serif font-semibold text-[#141413]">Pressmark</span>
            <span aria-hidden="true">·</span>
            <span>
              Market & DEX data provided by{' '}
              <a
                href="https://www.coingecko.com/en/api"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-[#141413]"
              >
                CoinGecko API
              </a>
            </span>
            <span aria-hidden="true">·</span>
            <span>On-chain verification via Solana Mainnet RPC</span>
          </div>
          <button
            type="button"
            onClick={() => setProvenanceOpen(true)}
            className="underline hover:text-[#141413] whitespace-nowrap"
          >
            API Endpoints & Key Settings
          </button>
        </div>
      </footer>

      <ProvenanceModal
        isOpen={provenanceOpen}
        onClose={() => setProvenanceOpen(false)}
        customApiKey={userApiKey}
        onSaveApiKey={handleSaveApiKey}
        hasServerKey={hasServerKey}
      />
    </div>
  );
}
