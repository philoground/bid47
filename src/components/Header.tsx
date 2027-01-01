import { Activity, ChevronDown, RefreshCw, User } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { ApiSyncLog, ConnectorMode, ExternalApiSource, UserProfile } from '../types/auction';
import { formatSyncAge } from '../utils/format';

export type NavTab = 'search' | 'today' | 'watchlist' | 'data';

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  user: UserProfile | null;
  onOpenAuth: () => void;
  externalSources: ExternalApiSource[];
  syncLogs: ApiSyncLog[];
  pingingSourceId: string | null;
  onPingSource: (sourceId: string) => Promise<void>;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'search', label: '물건검색' },
  { id: 'today', label: '오늘의 기일' },
  { id: 'watchlist', label: '관심물건' },
  { id: 'data', label: '데이터 관리' },
];

function getModeStyle(mode: ConnectorMode): { label: string; className: string } {
  switch (mode) {
    case 'LIVE':
      return {
        label: 'LIVE',
        className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      };
    case 'DEMO':
      return {
        label: 'DEMO',
        className: 'border-sky-200 bg-sky-50 text-sky-700',
      };
    case 'ERROR':
      return {
        label: 'ERROR',
        className: 'border-red-200 bg-red-50 text-red-700',
      };
    case 'DISABLED':
      return {
        label: 'DISABLED',
        className: 'border-slate-200 bg-slate-100 text-slate-500',
      };
    case 'MOCK':
    default:
      return {
        label: 'MOCK',
        className: 'border-amber-200 bg-amber-50 text-amber-800',
      };
  }
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  user,
  onOpenAuth,
  externalSources,
  syncLogs,
  pingingSourceId,
  onPingSource,
}) => {
  const [statusOpen, setStatusOpen] = useState(false);

  const summaryMode = useMemo(() => {
    if (externalSources.some((s) => s.mode === 'ERROR')) return 'ERROR';
    if (externalSources.length > 0 && externalSources.every((s) => s.mode === 'LIVE')) return 'LIVE';
    if (externalSources.some((s) => s.mode === 'LIVE')) return 'MIXED';
    return 'MOCK';
  }, [externalSources]);

  const latestLogBySource = useMemo(() => {
    const map = new Map<string, ApiSyncLog>();
    syncLogs.forEach((log) => {
      if (!map.has(log.source_id)) map.set(log.source_id, log);
    });
    return map;
  }, [syncLogs]);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand wordmark only */}
        <button
          type="button"
          onClick={() => onSelectTab('search')}
          className="whitespace-nowrap shrink-0 text-left text-xl font-bold tracking-tight text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
        >
          Bid47
        </button>

        {/* Zone 2: 4 single-line nav links */}
        <nav aria-label="주 메뉴" className="flex items-center gap-5 sm:gap-7 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative whitespace-nowrap shrink-0 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900 ${
                  isActive
                    ? 'text-slate-950 font-semibold'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-slate-950"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Connector gateway status popover trigger + primary Auth action */}
        <div className="relative flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setStatusOpen((v) => !v)}
            aria-expanded={statusOpen}
            className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100"
          >
            <Activity className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            <span>
              게이트웨이:{' '}
              <strong
                className={`font-mono font-semibold ${
                  summaryMode === 'LIVE'
                    ? 'text-emerald-700'
                    : summaryMode === 'ERROR'
                    ? 'text-red-700'
                    : 'text-amber-800'
                }`}
              >
                {summaryMode === 'MOCK' ? 'MOCK(샘플)' : summaryMode}
              </strong>
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950"
          >
            <User className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="max-w-[140px] truncate">
              {user ? user.name : '로그인'}
            </span>
          </button>

          {/* Header Connector Status Popover */}
          {statusOpen && (
            <div className="absolute right-0 top-12 z-50 w-[380px] max-w-[92vw] rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div>
                  <h3 className="text-xs font-semibold text-slate-950">
                    외부 API 게이트웨이 연동 상태
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    단일 서버 프록시 경유 · 키 미설정 시 MOCK(샘플) 유지
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStatusOpen(false);
                    onSelectTab('data');
                  }}
                  className="text-[11px] font-semibold text-slate-700 hover:text-slate-950 hover:underline"
                >
                  상세 로그
                </button>
              </div>

              <div className="mt-3 space-y-2.5">
                {externalSources.map((src) => {
                  const badge = getModeStyle(src.mode);
                  const latestLog = latestLogBySource.get(src.id);
                  const isPinging = pingingSourceId === src.id;
                  return (
                    <div
                      key={src.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 truncate">
                          {src.display_name || src.name || src.id}
                        </span>
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-slate-600 tabular-nums">
                        <span>
                          동기화: {src.last_synced_at ? formatSyncAge(src.last_synced_at) : '-'}
                        </span>
                        <span>
                          HTTP: {src.last_http_status ?? '-'}
                        </span>
                        <span>
                          지연: {src.last_latency_ms != null ? `${src.last_latency_ms}ms` : '-'}
                        </span>
                      </div>

                      {latestLog && (
                        <p
                          className="mt-1 truncate text-[11px] text-slate-500"
                          title={latestLog.message || latestLog.error_detail || ''}
                        >
                          {latestLog.message || latestLog.error_detail || `${latestLog.trigger_type ?? 'SYNC'} (${latestLog.query_key ?? '-'})`}
                        </p>
                      )}

                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          disabled={isPinging}
                          onClick={() => void onPingSource(src.id)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                        >
                          <RefreshCw className={`h-3 w-3 ${isPinging ? 'animate-spin' : ''}`} aria-hidden="true" />
                          {isPinging ? '테스트 중...' : '연결 테스트(Ping)'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
