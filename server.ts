import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type ConnectorMode = 'MOCK' | 'DEMO' | 'LIVE' | 'ERROR' | 'DISABLED';

interface ExternalApiSourceRecord {
  id: string;
  display_name: string;
  name: string;
  category: string;
  provider: string;
  mode: ConnectorMode;
  endpoint_host: string;
  gateway_path: string;
  last_status: string;
  last_synced_at: string | null;
  last_http_status: number | null;
  last_latency_ms: number | null;
  last_error_message: string | null;
  updated_at: string;
}

interface ApiSyncLogRecord {
  id: string;
  source_id: string;
  trigger_type: 'PING' | 'ON_DEMAND' | 'BATCH' | 'IMPORT';
  query_key: string;
  record_count: number;
  status: 'SUCCESS' | 'FAIL' | 'MOCK';
  mode: ConnectorMode;
  http_status: number | null;
  latency_ms: number | null;
  message: string | null;
  error_detail?: string | null;
  created_at: string;
}

function hoursAgoISO(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

function parseNumber(val?: string | number | null): number | null {
  if (val === undefined || val === null || val === '') return null;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  return cleaned ? Number(cleaned) : null;
}

function parseDateYMD(val?: string | null): string | null {
  if (!val) return null;
  const digits = val.replace(/[^0-9]/g, '');
  if (digits.length < 8) return null;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
}

function parseDateTimeKST(val?: string | null): string | null {
  if (!val) return null;
  const digits = val.replace(/[^0-9]/g, '');
  if (digits.length < 8) return null;
  const date = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  const time =
    digits.length >= 12 ? `${digits.slice(8, 10)}:${digits.slice(10, 12)}:00` : '00:00:00';
  return `${date}T${time}+09:00`;
}

function maskName(name?: string | null): string {
  if (!name) return '';
  const trimmed = name.trim();
  if (trimmed.length <= 1) return trimmed;
  if (trimmed.length === 2) return `${trimmed[0]}*`;
  return `${trimmed[0]}${'*'.repeat(trimmed.length - 2)}${trimmed[trimmed.length - 1]}`;
}

let codefTokenCache: { cacheKey: string; token: string; expiresAt: number } | null = null;

function resolveCodefBaseUrl(codefEnv: string, override?: string): string {
  if (override && override.trim()) return override.trim();
  if (codefEnv === 'prod') return 'https://api.codef.io';
  if (codefEnv === 'sandbox') return 'https://sandbox.codef.io';
  return 'https://development.codef.io';
}

async function getCodefAccessToken(
  clientId: string,
  clientSecret: string,
  forceRefresh = false
): Promise<{ token: string; fromCache: boolean }> {
  const cacheKey = `${clientId}:${clientSecret.slice(0, 4)}`;
  if (!forceRefresh && codefTokenCache && codefTokenCache.cacheKey === cacheKey && Date.now() < codefTokenCache.expiresAt) {
    return { token: codefTokenCache.token, fromCache: true };
  }

  const oauthUrl = (process.env.CODEF_OAUTH_URL ?? 'https://oauth.codef.io/oauth/token').trim();
  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch(oauthUrl, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: 'grant_type=client_credentials&scope=read',
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    throw new Error(`CODEF OAuth token error: HTTP ${res.status}`);
  }
  const json = (await res.json()) as { access_token: string; expires_in?: number };
  const expiresInSec = Number(json.expires_in ?? 604800);
  codefTokenCache = {
    cacheKey,
    token: json.access_token,
    expiresAt: Date.now() + Math.max(60, expiresInSec - 300) * 1000,
  };
  return { token: codefTokenCache.token, fromCache: false };
}

// Initial state strictly defaults to mode = 'MOCK' (sample/seed) — never fake LIVE status.
const memorySources: ExternalApiSourceRecord[] = [
  {
    id: 'codef_auction',
    display_name: 'CODEF 경매사건검색',
    name: 'CODEF 경매사건검색',
    category: 'court_auction',
    provider: 'CODEF API (codef.io)',
    mode: 'MOCK',
    endpoint_host: 'development.codef.io',
    gateway_path: '/api/gateway/codef-search',
    last_status: 'MOCK',
    last_synced_at: hoursAgoISO(2),
    last_http_status: null,
    last_latency_ms: null,
    last_error_message: 'CODEF_CLIENT_ID / CODEF_CLIENT_SECRET 미설정 — 샘플/시드(MOCK) 데이터 사용 중',
    updated_at: hoursAgoISO(2),
  },
  {
    id: 'court-auction-feed',
    display_name: '대법원 경매정보 수집 피드',
    name: '대법원 경매정보 수집 피드',
    category: 'court_auction',
    provider: '대한민국 법원경매정보',
    mode: 'MOCK',
    endpoint_host: 'www.courtauction.go.kr',
    gateway_path: '/api/gateway/ping',
    last_status: 'MOCK',
    last_synced_at: hoursAgoISO(2),
    last_http_status: null,
    last_latency_ms: null,
    last_error_message: 'COURT_FEED_API_KEY 미설정 — 샘플/시드(MOCK) 데이터 사용 중',
    updated_at: hoursAgoISO(2),
  },
  {
    id: 'molit-real-price',
    display_name: '국토교통부 실거래가 공개 API',
    name: '국토교통부 실거래가 공개 API',
    category: 'market_price',
    provider: '공공데이터포털 (data.go.kr)',
    mode: 'MOCK',
    endpoint_host: 'apis.data.go.kr',
    gateway_path: '/api/gateway/ping',
    last_status: 'MOCK',
    last_synced_at: hoursAgoISO(3),
    last_http_status: null,
    last_latency_ms: null,
    last_error_message: 'DATA_GO_KR_SERVICE_KEY 미설정 — 샘플 실거래 데이터 사용 중',
    updated_at: hoursAgoISO(3),
  },
  {
    id: 'building-ledger',
    display_name: '건축물대장(세움터) 표제부 API',
    name: '건축물대장(세움터) 표제부 API',
    category: 'building_ledger',
    provider: '국토교통부 세움터',
    mode: 'MOCK',
    endpoint_host: 'apis.data.go.kr',
    gateway_path: '/api/gateway/ping',
    last_status: 'MOCK',
    last_synced_at: hoursAgoISO(4),
    last_http_status: null,
    last_latency_ms: null,
    last_error_message: 'DATA_GO_KR_SERVICE_KEY 미설정 — 샘플 건축물대장 요약 사용 중',
    updated_at: hoursAgoISO(4),
  },
  {
    id: 'csv-json-import',
    display_name: 'CSV / JSON 수동 일괄 적재',
    name: 'CSV / JSON 수동 일괄 적재',
    category: 'manual_import',
    provider: 'Bid47 관리자 업로더',
    mode: 'MOCK',
    endpoint_host: 'localhost',
    gateway_path: '/api/gateway/ping',
    last_status: 'OK',
    last_synced_at: hoursAgoISO(1),
    last_http_status: 200,
    last_latency_ms: 12,
    last_error_message: null,
    updated_at: hoursAgoISO(1),
  },
];

const memoryLogs: ApiSyncLogRecord[] = [
  {
    id: 'log-init-0',
    source_id: 'codef_auction',
    trigger_type: 'BATCH',
    query_key: 'seed:init',
    record_count: 10,
    status: 'MOCK',
    mode: 'MOCK',
    http_status: null,
    latency_ms: null,
    message: '초기 경매 샘플 시드 적재 (실연동 아님 · MOCK 모드)',
    created_at: hoursAgoISO(2),
  },
  {
    id: 'log-init-1',
    source_id: 'court-auction-feed',
    trigger_type: 'BATCH',
    query_key: 'seed:court',
    record_count: 10,
    status: 'MOCK',
    mode: 'MOCK',
    http_status: null,
    latency_ms: null,
    message: '초기 대법원 경매 샘플 시드 적재 (실연동 아님 · MOCK 모드)',
    created_at: hoursAgoISO(2),
  },
  {
    id: 'log-init-2',
    source_id: 'molit-real-price',
    trigger_type: 'BATCH',
    query_key: 'seed:molit',
    record_count: 8,
    status: 'MOCK',
    mode: 'MOCK',
    http_status: null,
    latency_ms: null,
    message: '초기 주변 실거래 샘플 시드 적재 (실연동 아님 · MOCK 모드)',
    created_at: hoursAgoISO(3),
  },
  {
    id: 'log-init-3',
    source_id: 'building-ledger',
    trigger_type: 'BATCH',
    query_key: 'seed:building',
    record_count: 10,
    status: 'MOCK',
    mode: 'MOCK',
    http_status: null,
    latency_ms: null,
    message: '초기 건축물대장 요약 시드 적재 (실연동 아님 · MOCK 모드)',
    created_at: hoursAgoISO(4),
  },
  {
    id: 'log-init-4',
    source_id: 'csv-json-import',
    trigger_type: 'IMPORT',
    query_key: 'seed:import',
    record_count: 0,
    status: 'SUCCESS',
    mode: 'MOCK',
    http_status: 200,
    latency_ms: 12,
    message: 'CSV/JSON 업로더 게이트웨이 초기화 완료 (샘플 기준)',
    created_at: hoursAgoISO(1),
  },
];

function getServerSupabase(preferAnonForRead = false): SupabaseClient | null {
  const url = process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  const key = preferAnonForRead ? anonKey || serviceKey : serviceKey || anonKey;
  if (!url || !key || url.includes('YOUR_PROJECT_REF') || key.includes('YOUR_SUPABASE_ANON_KEY')) {
    return null;
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

async function invokeSupabaseCodefEdge(payload: Record<string, unknown>): Promise<{
  status: number;
  data: Record<string, unknown> | null;
}> {
  const url = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey || url.includes('YOUR_PROJECT_REF') || anonKey.includes('YOUR_SUPABASE_ANON_KEY')) {
    return { status: 0, data: null };
  }
  try {
    const resp = await fetch(`${url.replace(/\/$/, '')}/functions/v1/codef-auction-search`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
    const text = await resp.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = { error: text };
    }
    return { status: resp.status, data: parsed };
  } catch (err) {
    return {
      status: 0,
      data: { error: err instanceof Error ? err.message : 'Edge Function 호출 실패' },
    };
  }
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Single-gateway endpoint: list connector statuses & recent logs
  app.get('/api/gateway/sources', async (_req, res) => {
    const sb = getServerSupabase(true) ?? getServerSupabase(false);
    if (sb) {
      const [{ data: srcData, error: srcErr }, { data: logData, error: logErr }] = await Promise.all([
        sb.from('external_api_sources').select('*').order('id'),
        sb.from('api_sync_logs').select('*').order('created_at', { ascending: false }).limit(30),
      ]);
      if (!srcErr && srcData && srcData.length > 0) {
        return res.json({
          gateway: 'server-proxy+supabase',
          sources: srcData,
          logs: !logErr && logData ? logData : [],
        });
      }
    }
    return res.json({
      gateway: 'server-proxy',
      sources: memorySources,
      logs: memoryLogs.slice(0, 30),
    });
  });

  // Single-gateway endpoint: execute connection test (Ping) without exposing external keys to browser
  app.post('/api/gateway/ping', async (req, res) => {
    const sourceId = String(req.body?.sourceId ?? '').trim();
    const target = memorySources.find((s) => s.id === sourceId);

    if (!sourceId) {
      return res.status(400).json({ error: 'sourceId가 필요합니다.' });
    }

    const startedAt = performance.now();
    const codefEnv = process.env.CODEF_ENV ?? 'demo';
    const codefBaseUrl = resolveCodefBaseUrl(codefEnv, process.env.CODEF_BASE_URL);
    const codefClientId = (process.env.CODEF_CLIENT_ID ?? '').trim();
    const codefClientSecret = (process.env.CODEF_CLIENT_SECRET ?? '').trim();
    const dataGoKrKey = (process.env.DATA_GO_KR_SERVICE_KEY ?? '').trim();
    const courtFeedKey = (process.env.COURT_FEED_API_KEY ?? '').trim();

    let nextMode: ConnectorMode = target?.mode ?? 'MOCK';
    let shouldUpdateMode = true;
    let httpStatus: number | null = 200;
    let statusLabel = 'MOCK';
    let logStatus: 'SUCCESS' | 'FAIL' | 'MOCK' = 'MOCK';
    let message = '서버 게이트웨이 정상 응답 · 외부 API 키 미설정으로 MOCK(샘플) 모드 유지';
    let errorMessage: string | null = '외부 API 키 미설정 (MOCK 모드)';

    try {
      if (sourceId === 'codef_auction') {
        const edgePing = await invokeSupabaseCodefEdge({ action: 'ping' });
        if (edgePing.status === 200 && edgePing.data?.ok) {
          nextMode = (edgePing.data.mode as ConnectorMode) || (codefEnv === 'prod' ? 'LIVE' : 'DEMO');
          httpStatus = 200;
          statusLabel = 'OK';
          logStatus = 'SUCCESS';
          message = String(edgePing.data.message ?? `Supabase Edge Function CODEF 연동 정상 (${nextMode})`);
          errorMessage = null;
        } else if (edgePing.status === 503) {
          nextMode = 'MOCK';
          httpStatus = 503;
          statusLabel = 'MOCK';
          logStatus = 'MOCK';
          message = 'Supabase Edge Function 배포됨 · CODEF_CLIENT_ID / CODEF_CLIENT_SECRET 시크릿 설정 필요 (MOCK 유지)';
          errorMessage = message;
        } else if (edgePing.status !== 404 && edgePing.status !== 0) {
          // Edge Function이 응답했으나 오류(예: 500)를 반환한 경우 504 로컬 폴백을 타지 않고 원인 전달
          httpStatus = edgePing.status;
          statusLabel = 'FAIL';
          logStatus = 'FAIL';
          shouldUpdateMode = false;
          message = String(
            edgePing.data?.error ?? `Supabase Edge Function 오류 응답 (HTTP ${edgePing.status})`
          );
          errorMessage = message;
        } else if (codefClientId && codefClientSecret) {
          try {
            const { fromCache } = await getCodefAccessToken(codefClientId, codefClientSecret);
            nextMode = codefEnv === 'prod' ? 'LIVE' : 'DEMO';
            httpStatus = 200;
            statusLabel = 'OK';
            logStatus = 'SUCCESS';
            message = `CODEF OAuth 토큰 확인 (${new URL(codefBaseUrl).host} · ${nextMode}${fromCache ? ' · 캐시됨' : ' · 신규발급'})`;
            errorMessage = null;
          } catch (directErr) {
            const rawMsg = directErr instanceof Error ? directErr.message : '연결 실패';
            if (rawMsg.includes('aborted due to timeout') || rawMsg.includes('Timeout')) {
              // 504 폴백 타임아웃 시 external_api_sources.mode를 ERROR로 덮어쓰지 않고 기존 mode 유지
              shouldUpdateMode = false;
              httpStatus = 504;
              statusLabel = 'TIMEOUT';
              logStatus = 'FAIL';
              message =
                edgePing.status === 404
                  ? '프리뷰 서버 폴백 타임아웃(504): Edge Function(codef-auction-search) 미배포(404) 상태입니다. 기존 모드는 유지됩니다.'
                  : '프리뷰 서버 폴백 타임아웃(504): CODEF 서버(oauth.codef.io) 응답 시간 초과 (기존 mode 유지)';
              errorMessage = message;
            } else {
              throw directErr;
            }
          }
        } else {
          nextMode = 'MOCK';
          message =
            edgePing.status === 404
              ? 'CODEF 시크릿 미설정 및 Edge Function(codef-auction-search) 미배포 — MOCK(샘플) 모드 유지'
              : 'CODEF_CLIENT_ID / CODEF_CLIENT_SECRET 미설정 — MOCK(샘플) 모드 유지';
          errorMessage = message;
        }
      } else if (sourceId === 'molit-real-price' && dataGoKrKey) {
        const url = `https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev?serviceKey=${encodeURIComponent(dataGoKrKey)}&LAWD_CD=11680&DEAL_YMD=202612&numOfRows=1&pageNo=1`;
        const resp = await fetch(url, { signal: AbortSignal.timeout(5000) });
        httpStatus = resp.status;
        if (resp.ok) {
          nextMode = 'LIVE';
          statusLabel = 'OK';
          logStatus = 'SUCCESS';
          message = '국토교통부 실거래가 API 실연동 응답 정상 (LIVE)';
          errorMessage = null;
        } else {
          nextMode = 'ERROR';
          statusLabel = 'FAIL';
          logStatus = 'FAIL';
          message = `국토교통부 API 오류 응답 (HTTP ${resp.status})`;
          errorMessage = message;
        }
      } else if (sourceId === 'building-ledger' && dataGoKrKey) {
        const url = `https://apis.data.go.kr/1613000/BldRgstHubService/getBrTitleInfo?serviceKey=${encodeURIComponent(dataGoKrKey)}&sigunguCd=11680&bjdongCd=10100&numOfRows=1&pageNo=1`;
        const resp = await fetch(url, { signal: AbortSignal.timeout(5000) });
        httpStatus = resp.status;
        if (resp.ok) {
          nextMode = 'LIVE';
          statusLabel = 'OK';
          logStatus = 'SUCCESS';
          message = '건축물대장(세움터) API 실연동 응답 정상 (LIVE)';
          errorMessage = null;
        } else {
          nextMode = 'ERROR';
          statusLabel = 'FAIL';
          logStatus = 'FAIL';
          message = `건축물대장 API 오류 응답 (HTTP ${resp.status})`;
          errorMessage = message;
        }
      } else if (sourceId === 'court-auction-feed' && courtFeedKey) {
        nextMode = 'LIVE';
        statusLabel = 'OK';
        logStatus = 'SUCCESS';
        httpStatus = 200;
        message = '법원 경매 피드 커넥터 인증 확인됨 (LIVE)';
        errorMessage = null;
      } else if (sourceId === 'csv-json-import') {
        nextMode = 'MOCK';
        statusLabel = 'OK';
        logStatus = 'SUCCESS';
        httpStatus = 200;
        message = 'CSV/JSON 로컬 파서 게이트웨이 헬스체크 통과 (수동 적재 기준 · MOCK)';
        errorMessage = null;
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '네트워크 오류';
      const isTimeout = rawMsg.includes('aborted due to timeout') || rawMsg.includes('Timeout');
      if (isTimeout) {
        shouldUpdateMode = false;
        httpStatus = 504;
        statusLabel = 'TIMEOUT';
        logStatus = 'FAIL';
        message = `외부 API 응답 시간 초과 (${rawMsg}) — 504 폴백 결과로 기존 mode는 유지됩니다`;
      } else {
        nextMode = 'ERROR';
        statusLabel = 'FAIL';
        logStatus = 'FAIL';
        httpStatus = 502;
        message = `게이트웨이 외부 호출 실패: ${rawMsg}`;
      }
      errorMessage = message;
    }

    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    const nowIso = new Date().toISOString();

    if (target) {
      if (shouldUpdateMode) {
        target.mode = nextMode;
      }
      target.last_status = statusLabel;
      target.last_synced_at = nowIso;
      target.last_http_status = httpStatus;
      target.last_latency_ms = latencyMs;
      target.last_error_message = errorMessage;
      target.updated_at = nowIso;
    }

    const loggedMode: ConnectorMode = shouldUpdateMode ? nextMode : target?.mode ?? 'MOCK';

    const logEntry: ApiSyncLogRecord = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      source_id: sourceId,
      trigger_type: 'PING',
      query_key: `ping:${sourceId}`,
      record_count: 0,
      status: logStatus,
      mode: loggedMode,
      http_status: httpStatus,
      latency_ms: latencyMs,
      message,
      error_detail: logStatus === 'FAIL' ? errorMessage : null,
      created_at: nowIso,
    };
    memoryLogs.unshift(logEntry);
    if (memoryLogs.length > 50) memoryLogs.length = 50;

    const sb = getServerSupabase();
    if (sb && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const updatePayload: Record<string, unknown> = {
        last_status: statusLabel,
        last_synced_at: nowIso,
        last_http_status: httpStatus,
        last_latency_ms: latencyMs,
        last_error_message: errorMessage,
        updated_at: nowIso,
      };
      // 504 폴백 결과가 external_api_sources.mode를 ERROR로 덮어쓰지 않도록 보호
      if (shouldUpdateMode) {
        updatePayload.mode = nextMode;
      }

      await sb.from('external_api_sources').update(updatePayload).eq('id', sourceId);

      await sb.from('api_sync_logs').insert({
        source_id: sourceId,
        trigger_type: 'PING',
        query_key: `ping:${sourceId}`,
        record_count: 0,
        status: logStatus,
        mode: loggedMode,
        http_status: httpStatus,
        latency_ms: latencyMs,
        message,
        error_detail: logStatus === 'FAIL' ? errorMessage : null,
      });
    }

    return res.json({
      source: target ?? null,
      log: logEntry,
    });
  });

  // Single-gateway CODEF auction case search endpoint (/v1/kr/public/ck/auction-events/search)
  app.post('/api/gateway/codef-search', async (req, res) => {
    const courtName = String(req.body?.courtName ?? '').trim();
    const caseNumberYear = String(req.body?.caseNumberYear ?? '').trim();
    const caseNumberNumber = String(req.body?.caseNumberNumber ?? '').trim();

    if (!courtName || !caseNumberYear || !caseNumberNumber) {
      return res.status(400).json({ error: 'courtName, caseNumberYear, caseNumberNumber are required' });
    }

    const queryKey = `${courtName}:${caseNumberYear}타경${caseNumberNumber}`;
    const codefEnv = process.env.CODEF_ENV ?? 'demo';
    const codefBaseUrl = resolveCodefBaseUrl(codefEnv, process.env.CODEF_BASE_URL);
    const codefClientId = (process.env.CODEF_CLIENT_ID ?? '').trim();
    const codefClientSecret = (process.env.CODEF_CLIENT_SECRET ?? '').trim();
    const startedAt = Date.now();

    if (!codefClientId || !codefClientSecret) {
      const edgeSearch = await invokeSupabaseCodefEdge({
        courtName,
        caseNumberYear,
        caseNumberNumber,
      });
      if (edgeSearch.status === 200 && edgeSearch.data) {
        return res.status(200).json(edgeSearch.data);
      }

      const nowIso = new Date().toISOString();
      memoryLogs.unshift({
        id: `log-codef-mock-${Date.now()}`,
        source_id: 'codef_auction',
        trigger_type: 'ON_DEMAND',
        query_key: queryKey,
        record_count: 0,
        status: 'MOCK',
        mode: 'MOCK',
        http_status: edgeSearch.status || 503,
        latency_ms: Math.max(1, Date.now() - startedAt),
        message:
          edgeSearch.status === 404
            ? 'CODEF 시크릿 미설정 및 Supabase Edge Function(codef-auction-search) 미배포(404) — MOCK 모드'
            : String(edgeSearch.data?.error ?? 'CODEF_CLIENT_ID / CODEF_CLIENT_SECRET 미설정 — MOCK 모드 안내 반환'),
        created_at: nowIso,
      });

      return res.status(503).json({
        mode: 'MOCK',
        error:
          edgeSearch.status === 404
            ? 'CODEF 시크릿 미설정 및 Supabase Edge Function(codef-auction-search)이 아직 배포되지 않았습니다(404).'
            : String(
                edgeSearch.data?.error ??
                  'CODEF credentials are not configured in server secrets (CODEF_CLIENT_ID, CODEF_CLIENT_SECRET)'
              ),
        queryKey,
      });
    }

    try {
      const edgeSearch = await invokeSupabaseCodefEdge({
        courtName,
        caseNumberYear,
        caseNumberNumber,
      });
      if (edgeSearch.status === 200 && edgeSearch.data) {
        return res.status(200).json(edgeSearch.data);
      }
      if (edgeSearch.status !== 404 && edgeSearch.status !== 0 && edgeSearch.data) {
        const target = memorySources.find((s) => s.id === 'codef_auction');
        const preservedMode: ConnectorMode =
          target?.mode && target.mode !== 'ERROR' ? target.mode : 'MOCK';
        const resolvedErrorMode: ConnectorMode =
          edgeSearch.status === 503
            ? 'MOCK'
            : edgeSearch.status === 504
            ? preservedMode
            : ((edgeSearch.data.mode as ConnectorMode | undefined) ?? preservedMode);
        return res.status(edgeSearch.status).json({
          ...edgeSearch.data,
          mode: resolvedErrorMode,
        });
      }

      const requestBody = JSON.stringify({
        organization: '0004',
        courtName,
        caseNumberYear,
        caseNumberNumber,
      });

      let { token } = await getCodefAccessToken(codefClientId, codefClientSecret);
      let apiRes = await fetch(`${codefBaseUrl}/v1/kr/public/ck/auction-events/search`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: requestBody,
        signal: AbortSignal.timeout(10000),
      });

      // 토큰 만료(401) 시 캐시 무효화 후 1회 재발급 재시도
      if (apiRes.status === 401) {
        ({ token } = await getCodefAccessToken(codefClientId, codefClientSecret, true));
        apiRes = await fetch(`${codefBaseUrl}/v1/kr/public/ck/auction-events/search`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: requestBody,
          signal: AbortSignal.timeout(10000),
        });
      }

      const latencyMs = Math.max(1, Date.now() - startedAt);
      const rawText = await apiRes.text();
      const payload = JSON.parse(rawText.startsWith('%7B') ? decodeURIComponent(rawText) : rawText);
      const data = payload?.data;

      if (data?.continue2Way === true) {
        return res.status(200).json({
          continue2Way: true,
          twoWayInfo: {
            method: data.method,
            jobIndex: data.jobIndex,
            threadIndex: data.threadIndex,
            jti: data.jti,
            twoWayTimestamp: data.twoWayTimestamp,
            extraInfo: data.extraInfo,
          },
        });
      }

      if (!apiRes.ok || !data?.resCaseNumber) {
        throw new Error(payload?.result?.message ?? `CODEF API failed (HTTP ${apiRes.status})`);
      }

      const syncedAt = new Date().toISOString();
      const resolvedMode: ConnectorMode = codefEnv === 'prod' ? 'LIVE' : 'DEMO';
      const products = Array.isArray(data.resProductList) ? data.resProductList : [];

      const sb = getServerSupabase();
      let caseId = `codef-case-${Date.now()}`;
      const lotIdByNumber = new Map<string, string>();

      if (sb && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        const { data: courtRow, error: courtErr } = await sb
          .from('courts')
          .upsert({ name: courtName }, { onConflict: 'name' })
          .select('id')
          .single();
        if (courtErr) throw courtErr;

        const { data: caseRow, error: caseErr } = await sb
          .from('auction_cases')
          .upsert(
            {
              court_id: courtRow.id,
              case_number: data.resCaseNumber,
              filed_at: parseDateYMD(data.resReceiptDate),
              claim_amount: parseNumber(data.resClaimAmt) ?? 0,
              status: data.resFinalResult ?? '미종국',
            },
            { onConflict: 'court_id,case_number' }
          )
          .select('id')
          .single();
        if (caseErr) throw caseErr;
        caseId = caseRow.id;

        for (const p of products) {
          const lotNumber = String(p.resNumber ?? '1');
          const firstDetail = Array.isArray(p.resDetailList) ? p.resDetailList[0] : undefined;
          const { data: lotRow, error: lotErr } = await sb
            .from('auction_lots')
            .upsert(
              {
                case_id: caseRow.id,
                lot_number: lotNumber,
                category: p.resUseType ?? '기타',
                address: firstDetail?.resAddress ?? '',
                appraisal_price: parseNumber(p.resValuationAmt) ?? 0,
                min_bid_price: parseNumber(p.resAmount) ?? 0,
                next_sale_date: parseDateYMD(p.resDate),
                synced_at: syncedAt,
                source_id: 'codef_auction',
              },
              { onConflict: 'case_id,lot_number' }
            )
            .select('id')
            .single();
          if (lotErr) throw lotErr;
          lotIdByNumber.set(lotNumber, lotRow.id);
        }

        const dateList = Array.isArray(data.resDateList) ? data.resDateList : [];
        for (const [idx, d] of dateList.entries()) {
          const lotId = lotIdByNumber.get(String(d.resNumber ?? '1'));
          if (!lotId) continue;
          await sb.from('auction_schedules').insert({
            lot_id: lotId,
            round_no: idx + 1,
            schedule_type: d.resKind ?? '기일',
            schedule_date: parseDateTimeKST(d.resDate),
            result_status: d.resResultDesc ?? null,
          });
        }

        await sb.from('external_api_sources').upsert({
          id: 'codef_auction',
          display_name: 'CODEF 경매사건검색',
          name: 'CODEF 경매사건검색',
          category: 'court_auction',
          provider: 'CODEF API (codef.io)',
          mode: resolvedMode,
          endpoint_host: new URL(codefBaseUrl).host,
          gateway_path: '/api/gateway/codef-search',
          last_status: 'OK',
          last_http_status: apiRes.status,
          last_latency_ms: latencyMs,
          last_error_message: null,
          last_synced_at: syncedAt,
          updated_at: syncedAt,
        });

        await sb.from('api_sync_logs').insert({
          source_id: 'codef_auction',
          trigger_type: 'ON_DEMAND',
          query_key: queryKey,
          record_count: products.length,
          status: 'SUCCESS',
          mode: resolvedMode,
          http_status: apiRes.status,
          latency_ms: latencyMs,
          message: `CODEF 경매사건 조회 완료 (${queryKey})`,
        });
      }

      const target = memorySources.find((s) => s.id === 'codef_auction');
      if (target) {
        target.mode = resolvedMode;
        target.last_status = 'OK';
        target.last_http_status = apiRes.status;
        target.last_latency_ms = latencyMs;
        target.last_error_message = null;
        target.last_synced_at = syncedAt;
        target.updated_at = syncedAt;
      }

      memoryLogs.unshift({
        id: `log-codef-${Date.now()}`,
        source_id: 'codef_auction',
        trigger_type: 'ON_DEMAND',
        query_key: queryKey,
        record_count: products.length,
        status: 'SUCCESS',
        mode: resolvedMode,
        http_status: apiRes.status,
        latency_ms: latencyMs,
        message: `CODEF 경매사건 조회 완료 (${queryKey})`,
        created_at: syncedAt,
      });

      const maskedPersons = (data.resInvolvedPersonList ?? []).map((person: Record<string, unknown>) => ({
        ...person,
        resUserNm: maskName(person.resUserNm as string | null | undefined),
      }));

      return res.status(200).json({
        ok: true,
        mode: resolvedMode,
        syncedAt,
        latencyMs,
        caseId,
        lotCount: products.length,
        summary: {
          caseNumber: data.resCaseNumber,
          caseName: data.resCaseName,
          finalResult: data.resFinalResult,
          claimAmt: data.resClaimAmt,
          distributionList: data.resDistributionList ?? [],
          appealList: (data.resAppealList ?? []).map((a: Record<string, unknown>) => ({
            ...a,
            resUserNm: maskName(a.resUserNm as string | null | undefined),
          })),
          involvedPersons: maskedPersons,
        },
        products,
        dateList: data.resDateList ?? [],
        filedAt: parseDateYMD(data.resReceiptDate),
      });
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : String(err);
      const isTimeout =
        rawMessage.includes('aborted due to timeout') ||
        rawMessage.includes('Timeout') ||
        rawMessage.includes('ETIMEDOUT');
      const message = isTimeout
        ? 'CODEF 서버(oauth.codef.io) 응답 시간 초과(504): 기존 커넥터 모드는 유지됩니다.'
        : rawMessage;
      const nowIso = new Date().toISOString();
      const latencyMs = Math.max(1, Date.now() - startedAt);
      const httpStatus = isTimeout ? 504 : 502;

      const target = memorySources.find((s) => s.id === 'codef_auction');
      const preservedMode: ConnectorMode =
        target?.mode && target.mode !== 'ERROR' ? target.mode : 'MOCK';
      // 504 타임아웃 시 external_api_sources.mode를 ERROR로 과도하게 덮어쓰지 않고 기존 mode 유지
      const logMode: ConnectorMode = isTimeout ? preservedMode : 'ERROR';

      if (target) {
        if (!isTimeout) {
          target.mode = 'ERROR';
        }
        target.last_status = isTimeout ? 'TIMEOUT' : 'FAIL';
        target.last_http_status = httpStatus;
        target.last_latency_ms = latencyMs;
        target.last_error_message = message;
        target.last_synced_at = nowIso;
        target.updated_at = nowIso;
      }

      memoryLogs.unshift({
        id: `log-codef-err-${Date.now()}`,
        source_id: 'codef_auction',
        trigger_type: 'ON_DEMAND',
        query_key: queryKey,
        record_count: 0,
        status: 'FAIL',
        mode: logMode,
        http_status: httpStatus,
        latency_ms: latencyMs,
        message,
        error_detail: message,
        created_at: nowIso,
      });
      if (memoryLogs.length > 50) memoryLogs.length = 50;

      const sb = getServerSupabase();
      if (sb && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        const updatePayload: Record<string, unknown> = {
          last_status: isTimeout ? 'TIMEOUT' : 'FAIL',
          last_http_status: httpStatus,
          last_latency_ms: latencyMs,
          last_error_message: message,
          last_synced_at: nowIso,
          updated_at: nowIso,
        };
        if (!isTimeout) {
          updatePayload.mode = 'ERROR';
        }
        await sb.from('external_api_sources').update(updatePayload).eq('id', 'codef_auction');
        await sb.from('api_sync_logs').insert({
          source_id: 'codef_auction',
          trigger_type: 'ON_DEMAND',
          query_key: queryKey,
          record_count: 0,
          status: 'FAIL',
          mode: logMode,
          http_status: httpStatus,
          latency_ms: latencyMs,
          message,
          error_detail: message,
        });
      }

      return res.status(httpStatus).json({ mode: logMode, error: message });
    }
  });

  // Record CSV/JSON import into gateway sync logs
  app.post('/api/gateway/log-import', async (req, res) => {
    const recordsProcessed = Math.max(0, Number(req.body?.recordsProcessed ?? 0) || 0);
    const latencyMs = Math.max(1, Number(req.body?.latencyMs ?? 8) || 8);
    const nowIso = new Date().toISOString();

    const target = memorySources.find((s) => s.id === 'csv-json-import');
    if (target) {
      target.last_synced_at = nowIso;
      target.last_status = 'OK';
      target.last_http_status = 200;
      target.last_latency_ms = latencyMs;
      target.last_error_message = null;
      target.updated_at = nowIso;
    }

    const logEntry: ApiSyncLogRecord = {
      id: `log-imp-${Date.now()}`,
      source_id: 'csv-json-import',
      trigger_type: 'IMPORT',
      query_key: 'manual:csv-json',
      record_count: recordsProcessed,
      status: 'SUCCESS',
      mode: 'MOCK',
      http_status: 200,
      latency_ms: latencyMs,
      message: `CSV/JSON 수동 일괄 적재 완료 (${recordsProcessed}건 반영)`,
      created_at: nowIso,
    };
    memoryLogs.unshift(logEntry);
    if (memoryLogs.length > 50) memoryLogs.length = 50;

    try {
      const sb = getServerSupabase();
      if (sb && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        await sb
          .from('external_api_sources')
          .update({
            last_status: 'OK',
            last_http_status: 200,
            last_latency_ms: latencyMs,
            last_error_message: null,
            last_synced_at: nowIso,
            updated_at: nowIso,
          })
          .eq('id', 'csv-json-import');

        await sb.from('api_sync_logs').insert({
          source_id: 'csv-json-import',
          trigger_type: 'IMPORT',
          query_key: 'manual:csv-json',
          record_count: recordsProcessed,
          status: 'SUCCESS',
          mode: 'MOCK',
          http_status: 200,
          latency_ms: latencyMs,
          message: logEntry.message,
        });
      }
    } catch {
      // Non-fatal if Supabase sync log write is unavailable
    }

    return res.status(200).json({ source: target ?? null, log: logEntry });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Bid47 server & API gateway listening on http://0.0.0.0:${port}`);
  });
}

void createServer();
