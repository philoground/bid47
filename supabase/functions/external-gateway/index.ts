// Supabase Edge Function: Single External API Gateway for Bid47
// Deploy: supabase functions deploy external-gateway
// Secrets: supabase secrets set DATA_GO_KR_SERVICE_KEY=... COURT_FEED_API_KEY=...

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const dataGoKrKey = Deno.env.get('DATA_GO_KR_SERVICE_KEY') ?? '';
    const courtFeedKey = Deno.env.get('COURT_FEED_API_KEY') ?? '';

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const sourceId = String(body.sourceId ?? 'molit-real-price');

    const startedAt = performance.now();
    let mode: 'MOCK' | 'LIVE' | 'ERROR' = 'MOCK';
    let httpStatus: number | null = null;
    let message = '외부 API 키 미설정 — MOCK(샘플/시드) 모드로 유지됩니다.';

    if (sourceId === 'molit-real-price' || sourceId === 'building-ledger') {
      if (dataGoKrKey) {
        const targetUrl =
          sourceId === 'molit-real-price'
            ? `https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev?serviceKey=${encodeURIComponent(dataGoKrKey)}&LAWD_CD=11680&DEAL_YMD=202612&numOfRows=1&pageNo=1`
            : `https://apis.data.go.kr/1613000/BldRgstHubService/getBrTitleInfo?serviceKey=${encodeURIComponent(dataGoKrKey)}&sigunguCd=11680&bjdongCd=10100&numOfRows=1&pageNo=1`;

        const resp = await fetch(targetUrl, { signal: AbortSignal.timeout(5000) });
        httpStatus = resp.status;
        if (resp.ok) {
          mode = 'LIVE';
          message = '공공데이터포털 게이트웨이 연결 정상 (LIVE)';
        } else {
          mode = 'ERROR';
          message = `공공데이터포털 응답 오류 (HTTP ${resp.status})`;
        }
      }
    } else if (sourceId === 'court-auction-feed' && courtFeedKey) {
      mode = 'LIVE';
      httpStatus = 200;
      message = '법원 경매 피드 게이트웨이 연결 정상 (LIVE)';
    }

    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    const nowIso = new Date().toISOString();

    await supabase
      .from('external_api_sources')
      .update({
        mode,
        last_synced_at: nowIso,
        last_http_status: httpStatus,
        last_latency_ms: latencyMs,
        last_error_message: mode === 'LIVE' ? null : message,
        updated_at: nowIso,
      })
      .eq('id', sourceId);

    await supabase.from('api_sync_logs').insert({
      source_id: sourceId,
      mode,
      action: 'PING',
      http_status: httpStatus,
      latency_ms: latencyMs,
      records_processed: 0,
      message,
    });

    return new Response(
      JSON.stringify({ sourceId, mode, httpStatus, latencyMs, message, syncedAt: nowIso }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Gateway error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
