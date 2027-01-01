import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { DataImportModal } from './components/DataImportModal';
import { DataManagementView } from './components/DataManagementView';
import { Header, type NavTab } from './components/Header';
import { KpiSummaryStrip } from './components/KpiSummaryStrip';
import { LotCardGrid } from './components/LotCardGrid';
import { LotDetailDrawer } from './components/LotDetailDrawer';
import { LotTable } from './components/LotTable';
import { SearchFilterBar } from './components/SearchFilterBar';
import { WatchlistView } from './components/WatchlistView';
import { auctionService, type DataConnectionDiagnostics } from './services/auctionService';
import type {
  ApiSyncLog,
  AuctionLotDetail,
  Court,
  ExternalApiSource,
  LotQueryFilters,
  UserProfile,
  WatchlistItem,
} from './types/auction';

const DEFAULT_FILTERS: LotQueryFilters = {
  search: '',
  status: '전체',
  courtId: 'all',
  categories: [],
  minPrice: null,
  maxPrice: null,
  minAppraisal: null,
  maxAppraisal: null,
  minFailCount: null,
  salePeriod: 'all',
  sortBy: 'sale_date_asc',
};

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('search');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [filters, setFilters] = useState<LotQueryFilters>(DEFAULT_FILTERS);

  const [courts, setCourts] = useState<Court[]>([]);
  const [lots, setLots] = useState<AuctionLotDetail[]>([]);
  const [loading, setLoading] = useState(true);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [selectedLot, setSelectedLot] = useState<AuctionLotDetail | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const [externalSources, setExternalSources] = useState<ExternalApiSource[]>([]);
  const [syncLogs, setSyncLogs] = useState<ApiSyncLog[]>([]);
  const [gatewayType, setGatewayType] = useState('server-proxy');
  const [pingingSourceId, setPingingSourceId] = useState<string | null>(null);

  const [dbDiagnostics, setDbDiagnostics] = useState<DataConnectionDiagnostics>(() =>
    auctionService.getConnectionDiagnostics()
  );
  const backendMode = auctionService.getBackendMode();

  const refreshGatewayState = useCallback(async () => {
    try {
      const res = await auctionService.fetchExternalSourcesAndLogs();
      setExternalSources(res.sources);
      setSyncLogs(res.logs);
      setGatewayType(res.gateway);
    } catch {
      // Keep previous gateway state on transient failure
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [courtsRes, lotsRes, userRes, gatewayRes] = await Promise.allSettled([
        auctionService.fetchCourts(),
        auctionService.fetchAllLots(),
        auctionService.getCurrentUser(),
        auctionService.fetchExternalSourcesAndLogs(),
      ]);

      if (courtsRes.status === 'fulfilled') setCourts(courtsRes.value);
      if (lotsRes.status === 'fulfilled') setLots(lotsRes.value);
      setDbDiagnostics(auctionService.getConnectionDiagnostics());

      const currentUser = userRes.status === 'fulfilled' ? userRes.value : null;
      setUser(currentUser);

      if (gatewayRes.status === 'fulfilled') {
        setExternalSources(gatewayRes.value.sources);
        setSyncLogs(gatewayRes.value.logs);
        setGatewayType(gatewayRes.value.gateway);
      }

      if (currentUser) {
        try {
          const wl = await auctionService.fetchWatchlist(currentUser.id);
          setWatchlist(wl);
        } catch {
          setWatchlist([]);
        }
      } else {
        setWatchlist([]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const watchlistMap = useMemo(
    () => new Map(watchlist.map((item) => [item.lot_id, item])),
    [watchlist]
  );

  const watchlistLotIds = useMemo(
    () => new Set(watchlist.map((item) => item.lot_id)),
    [watchlist]
  );

  const effectiveFilters = useMemo<LotQueryFilters>(() => {
    if (activeTab === 'today') {
      return { ...filters, salePeriod: 'today', onlyTodayOrWeek: false };
    }
    return filters;
  }, [activeTab, filters]);

  const filteredLots = useMemo(
    () => auctionService.filterAndSortLots(lots, effectiveFilters, watchlistLotIds),
    [lots, effectiveFilters, watchlistLotIds]
  );

  const kpis = useMemo(
    () => auctionService.computeKpis(lots, watchlist.length),
    [lots, watchlist.length]
  );

  const handleToggleWatchlist = async (lot: AuctionLotDetail) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (watchlistMap.has(lot.id)) {
      const updated = await auctionService.removeWatchlistItem(user.id, lot.id);
      setWatchlist(updated);
    } else {
      const updated = await auctionService.upsertWatchlistItem(user.id, lot.id, '', true);
      setWatchlist(updated);
    }
  };

  const handleSaveWatchlist = async (lotId: string, memo: string, notifyOnChange: boolean) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const updated = await auctionService.upsertWatchlistItem(user.id, lotId, memo, notifyOnChange);
    setWatchlist(updated);
  };

  const handleRemoveWatchlist = async (lotId: string) => {
    if (!user) return;
    const updated = await auctionService.removeWatchlistItem(user.id, lotId);
    setWatchlist(updated);
  };

  const handleSelectNavTab = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab === 'today') {
      setFilters((prev) => ({ ...prev, salePeriod: 'today', onlyTodayOrWeek: false }));
    } else if (tab === 'search' && filters.salePeriod === 'today') {
      setFilters((prev) => ({ ...prev, salePeriod: 'all', onlyTodayOrWeek: false }));
    }
  };

  const handlePingSource = async (sourceId: string) => {
    setPingingSourceId(sourceId);
    try {
      const result = await auctionService.pingExternalSource(sourceId);
      await refreshGatewayState();
      if (result.source) {
        setExternalSources((prev) => {
          const exists = prev.some((s) => s.id === result.source!.id);
          return exists
            ? prev.map((s) => (s.id === result.source!.id ? result.source! : s))
            : [result.source!, ...prev];
        });
      }
      if (result.log) {
        setSyncLogs((prev) => {
          if (prev.some((l) => l.id === result.log!.id)) return prev;
          return [result.log!, ...prev].slice(0, 30);
        });
      }
    } finally {
      setPingingSourceId(null);
    }
  };

  const handlePingAllSources = async () => {
    const pingResults: Array<Awaited<ReturnType<typeof auctionService.pingExternalSource>>> = [];
    for (const src of externalSources) {
      setPingingSourceId(src.id);
      const result = await auctionService.pingExternalSource(src.id);
      pingResults.push(result);
    }
    setPingingSourceId(null);
    await refreshGatewayState();
    for (const result of pingResults) {
      if (result.source) {
        setExternalSources((prev) => {
          const exists = prev.some((s) => s.id === result.source!.id);
          return exists
            ? prev.map((s) => (s.id === result.source!.id ? result.source! : s))
            : [result.source!, ...prev];
        });
      }
      if (result.log) {
        setSyncLogs((prev) => {
          if (prev.some((l) => l.id === result.log!.id)) return prev;
          return [result.log!, ...prev].slice(0, 30);
        });
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectNavTab}
        user={user}
        onOpenAuth={() => setAuthModalOpen(true)}
        externalSources={externalSources}
        syncLogs={syncLogs}
        pingingSourceId={pingingSourceId}
        onPingSource={handlePingSource}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 space-y-5">
        {/* Workspace Hero Strip */}
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-950 px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-base font-semibold tracking-tight text-white sm:text-lg">
              경매 데이터의 기준, 빠른 입찰 판단 Bid47
            </h1>
            <p className="mt-1 text-xs text-slate-300">
              전국 법원 경매 물건의 기일·권리·시세 비교 데이터를 한 화면에서 조회하고 입찰 판단을 내리세요.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-300 shrink-0">
            <span>
              연결:{' '}
              {dbDiagnostics.status === 'supabase-live'
                ? 'Supabase 라이브'
                : backendMode === 'supabase'
                ? 'Supabase 폴백 (샘플 표시 중)'
                : '데모 모드'}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="font-semibold text-white underline-offset-4 hover:underline"
            >
              CSV/JSON 임포트
            </button>
          </div>
        </section>

        {(dbDiagnostics.status === 'supabase-error' || dbDiagnostics.status === 'supabase-empty') && (
          <div className="flex flex-col gap-1 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <strong className="font-semibold">
                Supabase DB 조회 안내 ({dbDiagnostics.status === 'supabase-error' ? '권한/테이블 미적용' : '데이터 0건'}):
              </strong>{' '}
              <span>
                현재 <code className="font-mono font-semibold">{dbDiagnostics.errorMessage}</code> 상태로 인해 기본 샘플 시드({lots.length}건)를 대신 표시하고 있습니다. Supabase SQL Editor에서 최신{' '}
                <code className="font-mono font-semibold">supabase/schema.sql</code>(GRANT 포함)과{' '}
                <code className="font-mono font-semibold">supabase/seed.sql</code>을 실행하면 실 DB 데이터가 표시됩니다.
              </span>
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="shrink-0 self-start rounded-md border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100 sm:self-center"
            >
              DB 다시 조회
            </button>
          </div>
        )}

        {/* KPI Summary Strip */}
        <KpiSummaryStrip
          kpis={kpis}
          onQuickFilterTodayOrWeek={() => {
            setActiveTab('search');
            setFilters({ ...DEFAULT_FILTERS, salePeriod: 'week', onlyTodayOrWeek: true });
          }}
          onQuickFilterWatchlist={() => setActiveTab('watchlist')}
          onQuickReset={() => {
            setActiveTab('search');
            setFilters(DEFAULT_FILTERS);
          }}
        />

        {/* Active View Content */}
        {(activeTab === 'search' || activeTab === 'today') && (
          <div className="space-y-4">
            {activeTab === 'today' && (
              <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                <span className="font-semibold">
                  오늘의 매각기일 집중 뷰 — 금일 입찰 진행 예정 물건만 필터링되어 있습니다.
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectNavTab('search')}
                  className="font-semibold underline underline-offset-2"
                >
                  전체 물건 보기
                </button>
              </div>
            )}

            <SearchFilterBar
              filters={effectiveFilters}
              courts={courts}
              viewMode={viewMode}
              totalMatched={filteredLots.length}
              onChangeFilters={(next) => {
                setFilters(next);
                if (activeTab === 'today' && next.salePeriod !== 'today') {
                  setActiveTab('search');
                }
              }}
              onResetFilters={() => {
                setActiveTab('search');
                setFilters(DEFAULT_FILTERS);
              }}
              onChangeViewMode={setViewMode}
            />

            {viewMode === 'table' ? (
              <LotTable
                lots={filteredLots}
                watchlistIds={watchlistLotIds}
                selectedLotId={selectedLot?.id ?? null}
                loading={loading}
                onSelectLot={setSelectedLot}
                onToggleWatchlist={handleToggleWatchlist}
                onResetFilters={() => {
                  setActiveTab('search');
                  setFilters(DEFAULT_FILTERS);
                }}
              />
            ) : (
              <LotCardGrid
                lots={filteredLots}
                watchlistIds={watchlistLotIds}
                loading={loading}
                onSelectLot={setSelectedLot}
                onToggleWatchlist={handleToggleWatchlist}
                onResetFilters={() => {
                  setActiveTab('search');
                  setFilters(DEFAULT_FILTERS);
                }}
              />
            )}
          </div>
        )}

        {activeTab === 'watchlist' && (
          <WatchlistView
            user={user}
            lots={lots}
            watchlistItems={watchlist}
            onSelectLot={setSelectedLot}
            onToggleNotify={handleSaveWatchlist}
            onRemoveWatchlist={handleRemoveWatchlist}
            onOpenAuth={() => setAuthModalOpen(true)}
            onGoSearch={() => setActiveTab('search')}
          />
        )}

        {activeTab === 'data' && (
          <DataManagementView
            backendMode={backendMode}
            gatewayType={gatewayType}
            totalLots={lots.length}
            courts={courts}
            externalSources={externalSources}
            syncLogs={syncLogs}
            pingingSourceId={pingingSourceId}
            onPingSource={handlePingSource}
            onPingAllSources={handlePingAllSources}
            onCodefSearch={async (params) => {
              const res = await auctionService.searchCodefCase(params);
              await refreshGatewayState();
              if (res.ok) {
                await loadData();
              }
              return res;
            }}
            onOpenImportModal={() => setImportModalOpen(true)}
            onResetDemoImports={async () => {
              auctionService.resetDemoImportedLots();
              await loadData();
            }}
          />
        )}
      </main>

      <footer className="mt-10 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>Bid47 (비드47) · 경매 데이터의 기준, 빠른 입찰 판단</p>
          <p>
            제공되는 권리·배당·시세 정보는 참고용이며 법률·감정평가 자문이 아닙니다. 입찰 전 대법원 공고 원문을 확인하세요.
          </p>
        </div>
      </footer>

      {/* Detail Slide-over Drawer */}
      <LotDetailDrawer
        lot={selectedLot}
        watchlistItem={selectedLot ? watchlistMap.get(selectedLot.id) : undefined}
        externalSources={externalSources}
        isSignedIn={Boolean(user)}
        onClose={() => setSelectedLot(null)}
        onSaveWatchlist={handleSaveWatchlist}
        onRemoveWatchlist={handleRemoveWatchlist}
        onOpenImportModal={() => setImportModalOpen(true)}
        onRequireAuth={() => setAuthModalOpen(true)}
      />

      {/* CSV/JSON Import Modal */}
      <DataImportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImportRawText={async (rawText) => {
          const result = await auctionService.importLotsFromRawText(rawText);
          if (result.importedCount > 0) {
            await loadData();
          }
          return result;
        }}
      />

      {/* Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        backendMode={backendMode}
        user={user}
        onClose={() => setAuthModalOpen(false)}
        onSignIn={async (email, password) => {
          const res = await auctionService.signInWithEmail(email, password);
          if (res.user) {
            setUser(res.user);
            const wl = await auctionService.fetchWatchlist(res.user.id);
            setWatchlist(wl);
          }
          return { error: res.error };
        }}
        onSignUp={async (email, password) => {
          const res = await auctionService.signUpWithEmail(email, password);
          if (res.user) {
            setUser(res.user);
            const wl = await auctionService.fetchWatchlist(res.user.id);
            setWatchlist(wl);
          }
          return { error: res.error, message: res.message };
        }}
        onSignInDemo={async () => {
          const demoUser = await auctionService.signInAsDemoUser();
          setUser(demoUser);
          const wl = await auctionService.fetchWatchlist(demoUser.id);
          setWatchlist(wl);
        }}
        onSignOut={async () => {
          await auctionService.signOut();
          setUser(null);
          setWatchlist([]);
        }}
      />
    </div>
  );
}

export default App;
