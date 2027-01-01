import { Activity, Database, FileSpreadsheet, RefreshCw, Search } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type {
  ApiSyncLog,
  CodefCaseSearchRequest,
  CodefCaseSearchResponse,
  ConnectorMode,
  Court,
  ExternalApiSource,
} from '../types/auction';
import { formatDateTimeKR, formatSyncAge } from '../utils/format';

interface DataManagementViewProps {
  backendMode: 'supabase' | 'demo';
  gatewayType: string;
  totalLots: number;
  courts: Court[];
  externalSources: ExternalApiSource[];
  syncLogs: ApiSyncLog[];
  pingingSourceId: string | null;
  onPingSource: (sourceId: string) => Promise<void>;
  onPingAllSources: () => Promise<void>;
  onCodefSearch: (params: CodefCaseSearchRequest) => Promise<CodefCaseSearchResponse>;
  onOpenImportModal: () => void;
  onResetDemoImports: () => void;
}

function getConnectorBadge(mode: ConnectorMode): { label: string; className: string } {
  switch (mode) {
    case 'LIVE':
      return {
        label: 'LIVE · 실연동',
        className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      };
    case 'DEMO':
      return {
        label: 'DEMO · 테스트 연동',
        className: 'border-sky-200 bg-sky-50 text-sky-700',
      };
    case 'ERROR':
      return {
        label: 'ERROR · 연결오류',
        className: 'border-red-200 bg-red-50 text-red-700',
      };
    case 'DISABLED':
      return {
        label: 'DISABLED · 비활성',
        className: 'border-slate-200 bg-slate-100 text-slate-500',
      };
    case 'MOCK':
    default:
      return {
        label: 'MOCK · 샘플/시드 기준',
        className: 'border-amber-200 bg-amber-50 text-amber-800',
      };
  }
}

export const DataManagementView: React.FC<DataManagementViewProps> = ({
  backendMode,
  gatewayType,
  totalLots,
  courts,
  externalSources,
  syncLogs,
  pingingSourceId,
  onPingSource,
  onPingAllSources,
  onCodefSearch,
  onOpenImportModal,
  onResetDemoImports,
}) => {
  const [courtName, setCourtName] = useState(courts[0]?.name || '서울중앙지방법원');
  const [caseYear, setCaseYear] = useState('2026');
  const [caseNumber, setCaseNumber] = useState('104821');
  const [searchingCodef, setSearchingCodef] = useState(false);
  const [codefResult, setCodefResult] = useState<CodefCaseSearchResponse | null>(null);

  const latestLogBySource = useMemo(() => {
    const map = new Map<string, ApiSyncLog>();
    syncLogs.forEach((log) => {
      if (!map.has(log.source_id)) map.set(log.source_id, log);
    });
    return map;
  }, [syncLogs]);

  const handleRunCodefSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchingCodef(true);
    setCodefResult(null);
    try {
      const res = await onCodefSearch({
        courtName,
        caseNumberYear: caseYear,
        caseNumberNumber: caseNumber,
      });
      setCodefResult(res);
    } finally {
      setSearchingCodef(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-950">외부 API 게이트웨이 · 커넥터 연동 상태</h2>
          <p className="mt-1 text-xs text-slate-600">
            DB 모드:{' '}
            <strong className="font-semibold text-slate-950">
              {backendMode === 'supabase' ? 'Supabase PostgreSQL + RLS' : '로컬 데모 모드 (Sample Seed)'}
            </strong>{' '}
            · 단일 게이트웨이: <code className="font-mono text-slate-900">{gatewayType}</code> · 적재 물건{' '}
            <span className="font-mono font-semibold text-slate-950 tabular-nums">{totalLots}건</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={pingingSourceId !== null}
            onClick={() => void onPingAllSources()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50"
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            전체 연결 테스트(Ping)
          </button>
          <button
            type="button"
            onClick={onResetDemoImports}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            추가 임포트 초기화
          </button>
          <button
            type="button"
            onClick={onOpenImportModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            CSV / JSON 임포트
          </button>
        </div>
      </div>

      {/* CODEF On-Demand Case Search Panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-950">CODEF 경매사건 단건 실시간 조회 (On-Demand)</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Edge Function (<code className="font-mono">codef-auction-search</code>) 또는 서버 게이트웨이를 통해 CODEF 경매사건을 조회하고 당사자 성명을 자동 마스킹합니다.
            </p>
          </div>
          <span className="font-mono text-[11px] text-slate-500">POST /v1/kr/public/ck/auction-events/search</span>
        </div>

        <form onSubmit={handleRunCodefSearch} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label htmlFor="codef-court" className="block text-xs font-medium text-slate-600">
              관할법원
            </label>
            <select
              id="codef-court"
              value={courtName}
              onChange={(e) => setCourtName(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {courts.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="codef-year" className="block text-xs font-medium text-slate-600">
              사건연도
            </label>
            <input
              id="codef-year"
              type="text"
              required
              maxLength={4}
              value={caseYear}
              onChange={(e) => setCaseYear(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="2026"
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="codef-number" className="block text-xs font-medium text-slate-600">
              타경 사건번호
            </label>
            <input
              id="codef-number"
              type="text"
              required
              value={caseNumber}
              onChange={(e) => setCaseNumber(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="104821"
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={searchingCodef}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              {searchingCodef ? 'CODEF 조회 중...' : 'CODEF 사건 조회'}
            </button>
          </div>
        </form>

        {codefResult && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
            {codefResult.error ? (
              <div className="space-y-1">
                <p
                  className={`font-semibold ${
                    codefResult.mode === 'ERROR' ? 'text-red-700' : 'text-amber-800'
                  }`}
                >
                  [{codefResult.mode ?? 'MOCK'}] {codefResult.error}
                </p>
                <p className="text-slate-600">
                  Supabase Edge Function(<code className="font-mono">supabase functions deploy codef-auction-search</code>) 배포 및 시크릿(<code className="font-mono">CODEF_CLIENT_ID</code>,{' '}
                  <code className="font-mono">CODEF_CLIENT_SECRET</code>)을 설정하면 실시간 CODEF 응답이 DB에 Upsert됩니다.
                </p>
              </div>
            ) : codefResult.continue2Way ? (
              <p className="font-semibold text-amber-800">
                CODEF 2-Way 추가 인증이 필요합니다 (jti: {String(codefResult.twoWayInfo?.jti ?? '-')}).
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-emerald-700">
                    조회 성공 ({codefResult.mode}) · {codefResult.summary?.caseNumber} · 물건 {codefResult.lotCount}건
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    지연 {codefResult.latencyMs}ms
                  </span>
                </div>
                {codefResult.summary?.involvedPersons && codefResult.summary.involvedPersons.length > 0 && (
                  <p className="text-slate-700">
                    당사자(성명 마스킹):{' '}
                    {codefResult.summary.involvedPersons
                      .map((p) => `${String(p.resUserCls ?? '')} ${String(p.resUserNm ?? '')}`)
                      .join(', ')}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Connector Status Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {externalSources.map((src) => {
          const badge = getConnectorBadge(src.mode);
          const latestLog = latestLogBySource.get(src.id);
          const isPinging = pingingSourceId === src.id;
          const title = src.display_name || src.name || src.id;

          return (
            <article
              key={src.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-[11px] text-slate-500">
                      source_id: {src.id} · {src.endpoint_host || src.provider || '-'}
                    </span>
                    <h3 className="mt-1 text-sm font-semibold text-slate-950">{title}</h3>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2 py-1 font-mono text-[11px] font-semibold ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                </div>

                {/* Telemetry metrics */}
                <dl className="mt-4 grid grid-cols-3 gap-3 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                  <div>
                    <dt className="text-[11px] text-slate-500">last_synced_at</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                      {src.last_synced_at ? formatSyncAge(src.last_synced_at) : '-'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500">last_http_status</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                      {src.last_http_status != null ? `HTTP ${src.last_http_status}` : '미호출 (-)'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500">last_latency_ms</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                      {src.last_latency_ms != null ? `${src.last_latency_ms} ms` : '-'}
                    </dd>
                  </div>
                </dl>

                <div className="mt-3 rounded-lg border border-slate-100 bg-white px-3 py-2 text-xs">
                  <span className="font-semibold text-slate-500">최근 동기화 로그: </span>
                  <span className="text-slate-800">
                    {latestLog
                      ? latestLog.message || latestLog.error_detail || `${latestLog.trigger_type ?? 'SYNC'} (${latestLog.query_key ?? '-'})`
                      : src.last_error_message || '기록 없음'}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="font-mono text-[11px] text-slate-400">
                  Gateway: {src.gateway_path}
                </span>
                <button
                  type="button"
                  disabled={isPinging}
                  onClick={() => void onPingSource(src.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isPinging ? 'animate-spin' : ''}`} aria-hidden="true" />
                  {isPinging ? '연결 테스트 중...' : '연결 테스트(Ping)'}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Sync Logs Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-950">최근 게이트웨이 동기화 · Ping 로그 (api_sync_logs)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">시각</th>
                <th className="px-4 py-2.5 font-semibold">커넥터 (source_id)</th>
                <th className="px-4 py-2.5 font-semibold">트리거 · 조회키</th>
                <th className="px-4 py-2.5 font-semibold">모드 · 결과</th>
                <th className="px-4 py-2.5 text-right font-semibold">HTTP</th>
                <th className="px-4 py-2.5 text-right font-semibold">지연</th>
                <th className="px-4 py-2.5 text-right font-semibold">건수</th>
                <th className="px-4 py-2.5 font-semibold">상세 메시지</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {syncLogs.map((log) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-600 tabular-nums">
                    {formatDateTimeKR(log.created_at)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono font-medium text-slate-900">
                    {log.source_id}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-700">
                    {log.trigger_type || log.action || 'SYNC'} · {log.query_key || '-'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold">
                    <span
                      className={
                        log.mode === 'LIVE'
                          ? 'text-emerald-700'
                          : log.mode === 'DEMO'
                          ? 'text-sky-700'
                          : log.mode === 'ERROR' || log.status === 'FAIL'
                          ? 'text-red-700'
                          : 'text-amber-800'
                      }
                    >
                      {log.mode} ({log.status ?? 'OK'})
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                    {log.http_status ?? '-'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                    {log.latency_ms != null ? `${log.latency_ms}ms` : '-'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                    {log.record_count ?? log.records_processed ?? 0}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {log.message || log.error_detail || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Supabase & Edge Gateway Setup Guide */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-slate-800" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-950">단일 게이트웨이 및 CODEF 실연동 전환 안내</h3>
        </div>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600">
          <li>
            프론트엔드는 CODEF/공공데이터 API 키를 보관하거나 직접 호출하지 않으며, <code className="font-mono font-semibold text-slate-900">/api/gateway/*</code> 서버 프록시 또는 <code className="font-mono font-semibold text-slate-900">supabase/functions/codef-auction-search</code> Edge Function 단일 게이트웨이만 호출합니다.
          </li>
          <li>
            <code className="font-mono font-semibold text-slate-900">supabase/schema.sql</code> 과 <code className="font-mono font-semibold text-slate-900">supabase/seed.sql</code> 실행 시 <code className="font-mono">external_api_sources</code> 초기 행은 모두 <code className="font-mono font-semibold text-amber-800">mode='MOCK'</code> 으로 적재됩니다.
          </li>
          <li>
            서버/Edge Function 시크릿에 <code className="font-mono font-semibold text-slate-900">CODEF_CLIENT_ID</code>, <code className="font-mono font-semibold text-slate-900">CODEF_CLIENT_SECRET</code>, <code className="font-mono font-semibold text-slate-900">DATA_GO_KR_SERVICE_KEY</code> 를 설정하고 <strong>연결 테스트(Ping)</strong> 또는 <strong>CODEF 사건 조회</strong>를 실행하면 실제 응답 검증 후 <code className="font-mono font-semibold text-sky-700">DEMO</code> 또는 <code className="font-mono font-semibold text-emerald-700">LIVE</code> 상태로 전환됩니다.
          </li>
        </ol>
      </div>
    </div>
  );
};
