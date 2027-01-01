import {
  SEED_API_SYNC_LOGS,
  SEED_AUCTION_LOTS,
  SEED_COURTS,
  SEED_EXTERNAL_SOURCES,
  SEED_WATCHLIST_DEMO,
} from '../data/seedData';
import {
  configuredSupabaseAnonKey,
  configuredSupabaseUrl,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';
import type {
  ApiSyncLog,
  AuctionCase,
  AuctionKpis,
  AuctionLotDetail,
  AuctionSchedule,
  CodefCaseSearchRequest,
  CodefCaseSearchResponse,
  ConnectorMode,
  Court,
  ExternalApiSource,
  ImportValidationResult,
  LotQueryFilters,
  MarketComp,
  RightsNote,
  UserProfile,
  WatchlistItem,
} from '../types/auction';
import { getReferenceToday } from '../utils/format';
import { csvJsonImportAdapter } from './adapters/dataFeedAdapter';

const LOCAL_IMPORTED_LOTS_KEY = 'bid47_demo_imported_lots_v1';
const LOCAL_WATCHLIST_KEY = 'bid47_demo_watchlist_v1';
const LOCAL_DEMO_USER_KEY = 'bid47_demo_user_v1';

const DEMO_USER_DEFAULT: UserProfile = {
  id: 'demo-user-bid47',
  email: 'analyst@bid47.kr',
  name: '김도현 (데모 투자자)',
  mode: 'demo',
};

function loadDemoImportedLots(): AuctionLotDetail[] {
  try {
    const raw = localStorage.getItem(LOCAL_IMPORTED_LOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveDemoImportedLots(lots: AuctionLotDetail[]): void {
  try {
    localStorage.setItem(LOCAL_IMPORTED_LOTS_KEY, JSON.stringify(lots));
  } catch {
    // Ignore storage quota errors
  }
}

function loadDemoWatchlist(): WatchlistItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_WATCHLIST_KEY);
    if (!raw) return SEED_WATCHLIST_DEMO;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : SEED_WATCHLIST_DEMO;
  } catch {
    return SEED_WATCHLIST_DEMO;
  }
}

function saveDemoWatchlist(items: WatchlistItem[]): void {
  try {
    localStorage.setItem(LOCAL_WATCHLIST_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function getDemoStoredUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem(LOCAL_DEMO_USER_KEY);
    if (!raw) return DEMO_USER_DEFAULT;
    if (raw === 'signed_out') return null;
    return JSON.parse(raw) as UserProfile;
  } catch {
    return DEMO_USER_DEFAULT;
  }
}

export interface DataConnectionDiagnostics {
  status: 'demo' | 'supabase-live' | 'supabase-empty' | 'supabase-error';
  errorMessage: string | null;
}

class AuctionService {
  private diagnostics: DataConnectionDiagnostics = {
    status: isSupabaseConfigured ? 'supabase-live' : 'demo',
    errorMessage: null,
  };

  getBackendMode(): 'supabase' | 'demo' {
    return isSupabaseConfigured ? 'supabase' : 'demo';
  }

  getConnectionDiagnostics(): DataConnectionDiagnostics {
    return this.diagnostics;
  }

  async getCurrentUser(): Promise<UserProfile | null> {
    if (supabase) {
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error || !data.user) return null;
        return {
          id: data.user.id,
          email: data.user.email ?? '',
          name: data.user.email?.split('@')[0] ?? '회원',
          mode: 'supabase',
        };
      } catch {
        return null;
      }
    }
    return getDemoStoredUser();
  }

  async signInWithEmail(email: string, password: string): Promise<{ user: UserProfile | null; error: string | null }> {
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return { user: null, error: error.message };
      if (!data.user) return { user: null, error: '로그인 정보를 확인할 수 없습니다.' };
      return {
        user: {
          id: data.user.id,
          email: data.user.email ?? email,
          name: (data.user.email ?? email).split('@')[0],
          mode: 'supabase',
        },
        error: null,
      };
    }
    const demoUser: UserProfile = {
      id: 'demo-user-bid47',
      email: email.trim() || DEMO_USER_DEFAULT.email,
      name: (email.trim() || DEMO_USER_DEFAULT.email).split('@')[0],
      mode: 'demo',
    };
    localStorage.setItem(LOCAL_DEMO_USER_KEY, JSON.stringify(demoUser));
    return { user: demoUser, error: null };
  }

  async signUpWithEmail(email: string, password: string): Promise<{ user: UserProfile | null; error: string | null; message?: string }> {
    if (supabase) {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) return { user: null, error: error.message };
      if (!data.user) return { user: null, error: '회원가입 처리에 실패했습니다.' };
      if (!data.session) {
        return {
          user: null,
          error: null,
          message: '이메일 인증 링크를 발송했습니다. 메일함에서 인증 후 로그인해 주세요.',
        };
      }
      return {
        user: {
          id: data.user.id,
          email: data.user.email ?? email,
          name: (data.user.email ?? email).split('@')[0],
          mode: 'supabase',
        },
        error: null,
      };
    }
    return this.signInWithEmail(email, password);
  }

  async signInAsDemoUser(): Promise<UserProfile> {
    localStorage.setItem(LOCAL_DEMO_USER_KEY, JSON.stringify(DEMO_USER_DEFAULT));
    return DEMO_USER_DEFAULT;
  }

  async signOut(): Promise<void> {
    if (supabase) {
      await supabase.auth.signOut();
      return;
    }
    localStorage.setItem(LOCAL_DEMO_USER_KEY, 'signed_out');
  }

  async fetchCourts(): Promise<Court[]> {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('courts').select('*').order('name');
        if (!error && data && data.length > 0) {
          return data as Court[];
        }
      } catch {
        // Fall through to seed courts
      }
    }
    const allLots = [...SEED_AUCTION_LOTS, ...loadDemoImportedLots()];
    const courtMap = new Map<string, Court>();
    SEED_COURTS.forEach((c) => courtMap.set(c.id, c));
    allLots.forEach((lot) => courtMap.set(lot.court.id, lot.court));
    return Array.from(courtMap.values());
  }

  async fetchAllLots(): Promise<AuctionLotDetail[]> {
    if (supabase) {
      try {
        const { data: lotsData, error } = await supabase
          .from('auction_lots')
          .select(
            `
          *,
          auction_case:auction_cases (
            *,
            court:courts (*)
          ),
          schedules:auction_schedules (*),
          rights_note:rights_notes (*),
          market_comps:market_comps (*)
        `
          )
          .order('next_sale_date', { ascending: true, nullsFirst: false });

        if (error) {
          this.diagnostics = {
            status: 'supabase-error',
            errorMessage: error.message,
          };
        } else if (lotsData && lotsData.length > 0) {
          this.diagnostics = {
            status: 'supabase-live',
            errorMessage: null,
          };
          return lotsData.map((row: Record<string, unknown>, idx: number) => {
            const ac = (row.auction_case as (AuctionCase & { court?: Court | null }) | null) ?? null;
            const fallbackCourt: Court = ac?.court ?? {
              id: ac?.court_id ?? `court-unknown-${idx}`,
              name: '법원 미상',
              region: '미상',
            };
            const rightsRaw = row.rights_note;
            const rightsNote: RightsNote | null = Array.isArray(rightsRaw)
              ? (rightsRaw[0] ?? null)
              : ((rightsRaw as RightsNote | null) ?? null);
            const schedules = ((row.schedules as AuctionSchedule[]) ?? []).sort(
              (a, b) => a.round_no - b.round_no
            );
            const comps = ((row.market_comps as MarketComp[]) ?? []).sort((a, b) =>
              String(b.trade_date ?? '').localeCompare(String(a.trade_date ?? ''))
            );

            return {
              ...(row as unknown as AuctionLotDetail),
              lot_number: Number(row.lot_number ?? 1) || 1,
              area_land: Number(row.area_land ?? 0) || 0,
              area_building: Number(row.area_building ?? 0) || 0,
              appraisal_price: Number(row.appraisal_price ?? 0) || 0,
              min_bid_price: Number(row.min_bid_price ?? 0) || 0,
              deposit_rate: Number(row.deposit_rate ?? 10) || 10,
              fail_count: Number(row.fail_count ?? 0) || 0,
              court: fallbackCourt,
              auction_case: {
                id: ac?.id ?? String(row.case_id ?? `case-${idx}`),
                court_id: ac?.court_id ?? fallbackCourt.id,
                case_number: ac?.case_number ?? '사건번호 미상',
                filed_at: ac?.filed_at ?? '',
                claim_amount: Number(ac?.claim_amount ?? 0) || 0,
                status: ac?.status ?? '진행중',
              },
              schedules,
              rights_note: rightsNote,
              market_comps: comps,
            };
          });
        } else {
          this.diagnostics = {
            status: 'supabase-empty',
            errorMessage: 'Supabase auction_lots 테이블에 적재된 데이터가 없습니다 (seed.sql 실행 필요).',
          };
        }
      } catch (err) {
        this.diagnostics = {
          status: 'supabase-error',
          errorMessage: err instanceof Error ? err.message : 'Supabase 조회 중 예외 발생',
        };
      }
    } else {
      this.diagnostics = {
        status: 'demo',
        errorMessage: null,
      };
    }

    return [...loadDemoImportedLots(), ...SEED_AUCTION_LOTS];
  }

  filterAndSortLots(
    lots: AuctionLotDetail[],
    filters: LotQueryFilters,
    watchlistLotIds: Set<string>
  ): AuctionLotDetail[] {
    const today = getReferenceToday();
    const weekEnd = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
    const monthEnd = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

    const searchQ = filters.search.trim().toLowerCase();

    const filtered = lots.filter((lot) => {
      if (filters.onlyWatchlist && !watchlistLotIds.has(lot.id)) {
        return false;
      }

      if (filters.status !== '전체' && lot.auction_case.status !== filters.status) {
        return false;
      }

      if (filters.courtId !== 'all' && lot.court.id !== filters.courtId) {
        return false;
      }

      if (filters.categories.length > 0 && !filters.categories.includes(lot.category)) {
        return false;
      }

      if (filters.minPrice != null && lot.min_bid_price < filters.minPrice) {
        return false;
      }

      if (filters.maxPrice != null && lot.min_bid_price > filters.maxPrice) {
        return false;
      }

      if (filters.minAppraisal != null && lot.appraisal_price < filters.minAppraisal) {
        return false;
      }

      if (filters.maxAppraisal != null && lot.appraisal_price > filters.maxAppraisal) {
        return false;
      }

      if (filters.minFailCount != null && lot.fail_count < filters.minFailCount) {
        return false;
      }

      if (filters.onlyTodayOrWeek || filters.salePeriod !== 'all') {
        if (!lot.next_sale_date || lot.auction_case.status === '매각완료') return false;
        const saleDate = new Date(lot.next_sale_date.slice(0, 10) + 'T00:00:00');
        if (Number.isNaN(saleDate.getTime())) return false;

        if (filters.salePeriod === 'today') {
          if (saleDate.getTime() !== today.getTime()) return false;
        } else if (filters.salePeriod === 'week' || filters.onlyTodayOrWeek) {
          if (saleDate < today || saleDate > weekEnd) return false;
        } else if (filters.salePeriod === 'month') {
          if (saleDate < today || saleDate > monthEnd) return false;
        }
      }

      if (searchQ) {
        const haystack = [
          lot.auction_case.case_number,
          lot.address,
          lot.road_address,
          lot.court.name,
          lot.category,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchQ)) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (filters.sortBy) {
        case 'min_bid_asc':
          return a.min_bid_price - b.min_bid_price;
        case 'fail_count_desc':
          return b.fail_count - a.fail_count || a.min_bid_price - b.min_bid_price;
        case 'appraisal_desc':
          return b.appraisal_price - a.appraisal_price;
        case 'sale_date_asc':
        default: {
          const aDone = a.auction_case.status === '매각완료' ? 1 : 0;
          const bDone = b.auction_case.status === '매각완료' ? 1 : 0;
          if (aDone !== bDone) return aDone - bDone;
          const aTime = a.next_sale_date ? new Date(a.next_sale_date).getTime() : Number.MAX_SAFE_INTEGER;
          const bTime = b.next_sale_date ? new Date(b.next_sale_date).getTime() : Number.MAX_SAFE_INTEGER;
          return aTime - bTime;
        }
      }
    });
  }

  computeKpis(lots: AuctionLotDetail[], watchlistCount: number): AuctionKpis {
    const today = getReferenceToday();
    const weekEnd = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);

    let todayLots = 0;
    let upcomingWeekLots = 0;
    let rateSum = 0;
    let soldSampleCount = 0;

    lots.forEach((lot) => {
      if (lot.next_sale_date && lot.auction_case.status !== '매각완료') {
        const d = new Date(lot.next_sale_date.slice(0, 10) + 'T00:00:00');
        if (!Number.isNaN(d.getTime())) {
          if (d.getTime() === today.getTime()) todayLots++;
          if (d >= today && d <= weekEnd) upcomingWeekLots++;
        }
      }

      const soldSchedule = lot.schedules.find((s) => s.result_status === '매각' && s.winning_price);
      if (soldSchedule && soldSchedule.winning_price && lot.appraisal_price > 0) {
        rateSum += (soldSchedule.winning_price / lot.appraisal_price) * 100;
        soldSampleCount++;
      }
    });

    const avgWinningRate = soldSampleCount > 0 ? Number((rateSum / soldSampleCount).toFixed(1)) : 85.4;

    return {
      totalLots: lots.length,
      upcomingWeekLots,
      todayLots,
      avgWinningRate,
      soldSampleCount,
      watchlistCount,
    };
  }

  async fetchWatchlist(userId: string | null): Promise<WatchlistItem[]> {
    if (!userId) return [];
    if (supabase) {
      const { data, error } = await supabase
        .from('watchlist_items')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (!error && data) {
        return data as WatchlistItem[];
      }
    }
    return loadDemoWatchlist();
  }

  async upsertWatchlistItem(
    userId: string,
    lotId: string,
    memo: string,
    notifyOnChange: boolean
  ): Promise<WatchlistItem[]> {
    if (supabase) {
      const { error } = await supabase.from('watchlist_items').upsert(
        {
          user_id: userId,
          lot_id: lotId,
          memo,
          notify_on_change: notifyOnChange,
        },
        { onConflict: 'user_id,lot_id' }
      );
      if (error) throw new Error(error.message);
      return this.fetchWatchlist(userId);
    }

    const current = loadDemoWatchlist();
    const existingIdx = current.findIndex((item) => item.lot_id === lotId);
    const updated: WatchlistItem = {
      id: existingIdx >= 0 ? current[existingIdx].id : `wl-${Date.now()}`,
      user_id: userId,
      lot_id: lotId,
      memo,
      notify_on_change: notifyOnChange,
      created_at: existingIdx >= 0 ? current[existingIdx].created_at : new Date().toISOString(),
    };
    const next =
      existingIdx >= 0
        ? current.map((item, idx) => (idx === existingIdx ? updated : item))
        : [updated, ...current];
    saveDemoWatchlist(next);
    return next;
  }

  async removeWatchlistItem(userId: string, lotId: string): Promise<WatchlistItem[]> {
    if (supabase) {
      const { error } = await supabase
        .from('watchlist_items')
        .delete()
        .eq('user_id', userId)
        .eq('lot_id', lotId);
      if (error) throw new Error(error.message);
      return this.fetchWatchlist(userId);
    }

    const next = loadDemoWatchlist().filter((item) => item.lot_id !== lotId);
    saveDemoWatchlist(next);
    return next;
  }

  async importLotsFromRawText(rawText: string): Promise<ImportValidationResult> {
    const result = await csvJsonImportAdapter.normalize(rawText);
    if (result.lots.length === 0) return result;

    if (supabase) {
      // Attempt Supabase persistence if authenticated; if RLS blocks anonymous import, fall back gracefully with message
      for (const lot of result.lots) {
        const { data: courtRow } = await supabase
          .from('courts')
          .upsert({ name: lot.court.name, region: lot.court.region }, { onConflict: 'name' })
          .select('id')
          .single();

        if (!courtRow) continue;

        const { data: caseRow } = await supabase
          .from('auction_cases')
          .upsert(
            {
              court_id: courtRow.id,
              case_number: lot.auction_case.case_number,
              filed_at: lot.auction_case.filed_at,
              claim_amount: lot.auction_case.claim_amount,
              status: lot.auction_case.status,
            },
            { onConflict: 'court_id,case_number' }
          )
          .select('id')
          .single();

        if (!caseRow) continue;

        const { data: lotRow } = await supabase
          .from('auction_lots')
          .upsert(
            {
              case_id: caseRow.id,
              lot_number: lot.lot_number,
              category: lot.category,
              address: lot.address,
              road_address: lot.road_address,
              sigungu_code: lot.sigungu_code,
              area_land: lot.area_land,
              area_building: lot.area_building,
              appraisal_price: lot.appraisal_price,
              min_bid_price: lot.min_bid_price,
              deposit_rate: lot.deposit_rate,
              fail_count: lot.fail_count,
              next_sale_date: lot.next_sale_date,
              synced_at: lot.synced_at,
              main_purpose: lot.main_purpose,
              approval_date: lot.approval_date,
              is_violating_building: lot.is_violating_building ?? false,
              structure_type: lot.structure_type,
              floor_info: lot.floor_info,
            },
            { onConflict: 'case_id,lot_number' }
          )
          .select('id')
          .single();

        if (lotRow && lot.rights_note) {
          await supabase.from('rights_notes').upsert(
            {
              lot_id: lotRow.id,
              base_right_summary: lot.rights_note.base_right_summary,
              tenant_summary: lot.rights_note.tenant_summary,
              risk_level: lot.rights_note.risk_level,
              analyst_memo: lot.rights_note.analyst_memo,
            },
            { onConflict: 'lot_id' }
          );
        }
      }
      return result;
    }

    const existing = loadDemoImportedLots();
    saveDemoImportedLots([...result.lots, ...existing]);

    if (configuredSupabaseUrl) {
      // 정적 호스팅(Vercel 등)에서 불필요한 404를 피하고 서버 프록시 환경에서만 보조 기록
      void fetch('/api/gateway/log-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recordsProcessed: result.importedCount, latencyMs: 12 }),
      })
        .then((resp) => {
          if (resp.status === 404) return;
        })
        .catch(() => {});
    } else {
      void fetch('/api/gateway/log-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recordsProcessed: result.importedCount, latencyMs: 12 }),
      }).catch(() => {});
    }

    return result;
  }

  private getCodefEdgeUrl(): string | null {
    return configuredSupabaseUrl
      ? `${configuredSupabaseUrl}/functions/v1/codef-auction-search`
      : null;
  }

  private buildEdgeFunctionHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (configuredSupabaseAnonKey) {
      headers.apikey = configuredSupabaseAnonKey;
      headers.Authorization = `Bearer ${configuredSupabaseAnonKey}`;
    }
    return headers;
  }

  async fetchExternalSources(): Promise<ExternalApiSource[]> {
    if (!supabase) {
      return SEED_EXTERNAL_SOURCES;
    }

    const { data, error } = await supabase
      .from('external_api_sources')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) throw error;

    const edgeUrl = this.getCodefEdgeUrl();
    return ((data as ExternalApiSource[] | null) ?? []).map((src) =>
      src.id === 'codef_auction' && edgeUrl ? { ...src, gateway_path: edgeUrl } : src
    );
  }

  async fetchExternalSourcesAndLogs(): Promise<{
    gateway: string;
    sources: ExternalApiSource[];
    logs: ApiSyncLog[];
  }> {
    // Vercel 정적 배포 환경 호환을 위해 /api/gateway/sources 대신 Supabase 테이블을 직접 조회
    if (supabase) {
      try {
        const [sources, logRes] = await Promise.all([
          this.fetchExternalSources(),
          supabase
            .from('api_sync_logs')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(20),
        ]);

        if (sources.length > 0) {
          const edgeUrl = this.getCodefEdgeUrl();
          return {
            gateway: edgeUrl ? 'supabase-edge+db' : 'supabase-read',
            sources,
            logs: (logRes.data as ApiSyncLog[]) ?? [],
          };
        }

        return {
          gateway: 'supabase-empty-fallback',
          sources: SEED_EXTERNAL_SOURCES,
          logs: (logRes.data as ApiSyncLog[]) ?? SEED_API_SYNC_LOGS,
        };
      } catch {
        // Supabase 조회 오류 시 /api/gateway/sources 호출 없이 MOCK 시드로 안전 폴백
      }
    }

    return {
      gateway: 'mock-fallback',
      sources: SEED_EXTERNAL_SOURCES,
      logs: SEED_API_SYNC_LOGS,
    };
  }

  async pingExternalSource(sourceId: string): Promise<{
    source: ExternalApiSource | null;
    log: ApiSyncLog | null;
    error: string | null;
  }> {
    const codefEdgeUrl = this.getCodefEdgeUrl();

    // 1. VITE_SUPABASE_URL이 있으면 /api/gateway/*보다 먼저 ${VITE_SUPABASE_URL}/functions/v1/codef-auction-search 직접 호출
    if (sourceId === 'codef_auction' && codefEdgeUrl) {
      const startedAt = performance.now();
      try {
        const resp = await fetch(codefEdgeUrl, {
          method: 'POST',
          headers: this.buildEdgeFunctionHeaders(),
          body: JSON.stringify({ action: 'ping' }),
        });
        const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
        const nowIso = new Date().toISOString();
        const payload = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          mode?: ConnectorMode;
          latencyMs?: number;
          syncedAt?: string;
          message?: string;
          error?: string;
        };

        // HTTP 200 정상 응답 시 /api/gateway/ping 폴백을 타지 않음
        if (resp.ok) {
          const resolvedMode: ConnectorMode = payload.mode ?? 'DEMO';
          const syncedAt = payload.syncedAt ?? nowIso;
          const message =
            payload.message ?? `Supabase Edge Function CODEF 연동 정상 (${resolvedMode})`;
          return {
            source: {
              id: 'codef_auction',
              display_name: 'CODEF 경매사건검색',
              name: 'CODEF 경매사건검색',
              category: 'court_auction',
              provider: 'CODEF API (codef.io)',
              mode: resolvedMode,
              endpoint_host: resolvedMode === 'LIVE' ? 'api.codef.io' : 'development.codef.io',
              gateway_path: codefEdgeUrl,
              last_status: 'OK',
              last_synced_at: syncedAt,
              last_http_status: 200,
              last_latency_ms: payload.latencyMs ?? latencyMs,
              last_error_message: null,
              updated_at: syncedAt,
            },
            log: {
              id: `log-edge-ping-${Date.now()}`,
              source_id: 'codef_auction',
              trigger_type: 'PING',
              query_key: 'ping:codef_auction',
              record_count: 0,
              status: 'SUCCESS',
              mode: resolvedMode,
              http_status: 200,
              latency_ms: payload.latencyMs ?? latencyMs,
              message,
              created_at: syncedAt,
            },
            error: null,
          };
        }

        // Edge Function이 배포되어 404가 아닌 응답(예: 500/503)을 준 경우 /api/gateway/* 폴백 없이 결과 반환
        if (resp.status !== 404) {
          const errMsg = String(
            payload.error ?? `Edge Function 응답 오류 (HTTP ${resp.status})`
          );
          return {
            source: null,
            log: {
              id: `log-edge-ping-err-${Date.now()}`,
              source_id: 'codef_auction',
              trigger_type: 'PING',
              query_key: 'ping:codef_auction',
              record_count: 0,
              status: resp.status === 503 ? 'MOCK' : 'FAIL',
              mode: payload.mode ?? (resp.status === 503 ? 'MOCK' : 'ERROR'),
              http_status: resp.status,
              latency_ms: latencyMs,
              message: errMsg,
              error_detail: errMsg,
              created_at: nowIso,
            },
            error: errMsg,
          };
        }
      } catch {
        // Edge Function 미배포(404) 또는 네트워크 접근 불가 시에만 아래 /api/gateway/ping 폴백 진행
      }
    }

    // 2. 그 외 커넥터 또는 Edge Function 미배포(404) 시 서버 게이트웨이(/api/gateway/ping) 폴백
    try {
      const resp = await fetch('/api/gateway/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceId }),
      });

      // 정적 호스팅(Vercel 등)에서 /api/gateway/ping이 404를 반환하면 에러 로그를 남기지 않고 MOCK/폴백 상태만 유지
      if (resp.status === 404) {
        const nowIso = new Date().toISOString();
        const seedSource = SEED_EXTERNAL_SOURCES.find((s) => s.id === sourceId) ?? null;
        return {
          source: seedSource
            ? {
                ...seedSource,
                mode: 'MOCK',
                last_status: seedSource.id === 'csv-json-import' ? 'OK' : 'MOCK',
                last_synced_at: nowIso,
                last_http_status: null,
                last_latency_ms: null,
                last_error_message: null,
                updated_at: nowIso,
              }
            : null,
          log: null,
          error: null,
        };
      }

      const body = (await resp.json().catch(() => ({}))) as {
        source?: ExternalApiSource | null;
        log?: ApiSyncLog | null;
        error?: string;
      };
      if (resp.ok) {
        return { source: body.source ?? null, log: body.log ?? null, error: null };
      }
      return {
        source: body.source ?? null,
        log: body.log ?? null,
        error: String(body.error ?? `게이트웨이 응답 오류 (HTTP ${resp.status})`),
      };
    } catch {
      const nowIso = new Date().toISOString();
      const seedSource = SEED_EXTERNAL_SOURCES.find((s) => s.id === sourceId) ?? null;
      return {
        source: seedSource
          ? {
              ...seedSource,
              mode: 'MOCK',
              last_status: 'MOCK',
              last_synced_at: nowIso,
              last_http_status: null,
              last_latency_ms: null,
              last_error_message: null,
              updated_at: nowIso,
            }
          : null,
        log: null,
        error: null,
      };
    }
  }

  async searchCodefCase(params: CodefCaseSearchRequest): Promise<CodefCaseSearchResponse> {
    const codefEdgeUrl = this.getCodefEdgeUrl();

    // 1. VITE_SUPABASE_URL이 있으면 /api/gateway/*보다 먼저 ${VITE_SUPABASE_URL}/functions/v1/codef-auction-search 직접 호출
    if (codefEdgeUrl) {
      try {
        const resp = await fetch(codefEdgeUrl, {
          method: 'POST',
          headers: this.buildEdgeFunctionHeaders(),
          body: JSON.stringify(params),
        });
        const parsed = (await resp.json().catch(() => null)) as CodefCaseSearchResponse | null;

        // HTTP 200 정상 응답 시 /api/gateway/codef-search 폴백을 타지 않음
        if (resp.ok && parsed) {
          return parsed;
        }

        // 배포된 Edge Function이 404가 아닌 응답(500/503 등)을 반환한 경우 /api/gateway/* 폴백 없이 즉시 반환
        if (resp.status !== 404) {
          return {
            mode: resp.status === 503 ? 'MOCK' : 'ERROR',
            ...(parsed ?? {}),
            error:
              parsed?.error ??
              `Supabase Edge Function(codef-auction-search) 오류 (HTTP ${resp.status})`,
          };
        }
      } catch {
        // Fall through to /api/gateway/codef-search fallback only if Edge Function is 404 or unreachable
      }
    }

    // 2. /api/gateway/codef-search 폴백 (404 시 에러 로그 없이 MOCK/폴백 상태 반환)
    try {
      const resp = await fetch('/api/gateway/codef-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (resp.status === 404) {
        return {
          mode: 'MOCK',
          error:
            '서버 프록시(/api/gateway/codef-search) 미구성 환경입니다. Supabase Edge Function 또는 샘플(MOCK) 데이터를 이용해 주세요.',
        };
      }
      const json = (await resp.json().catch(() => ({}))) as CodefCaseSearchResponse;
      if (!resp.ok && !json.mode) {
        return { ...json, mode: resp.status === 503 ? 'MOCK' : 'ERROR' };
      }
      return json;
    } catch {
      return {
        mode: 'MOCK',
        error: 'CODEF 게이트웨이 연결 불가 — MOCK(샘플) 폴백 상태로 유지됩니다.',
      };
    }
  }

  resetDemoImportedLots(): void {
    localStorage.removeItem(LOCAL_IMPORTED_LOTS_KEY);
  }
}

export const auctionService = new AuctionService();
