import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const CODEF_ENV = Deno.env.get("CODEF_ENV") ?? "demo";
const CODEF_BASE_URL =
  Deno.env.get("CODEF_BASE_URL") ??
  (CODEF_ENV === "prod"
    ? "https://api.codef.io"
    : CODEF_ENV === "sandbox"
    ? "https://sandbox.codef.io"
    : "https://development.codef.io");
const CODEF_OAUTH_URL = Deno.env.get("CODEF_OAUTH_URL") ?? "https://oauth.codef.io/oauth/token";
const CODEF_CLIENT_ID = Deno.env.get("CODEF_CLIENT_ID") ?? "";
const CODEF_CLIENT_SECRET = Deno.env.get("CODEF_CLIENT_SECRET") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

function parseNumber(val?: string | number | null): number | null {
  if (val === undefined || val === null || val === "") return null;
  const cleaned = String(val).replace(/[^0-9.-]/g, "");
  return cleaned ? Number(cleaned) : null;
}

function parseDateYMD(val?: string | null): string | null {
  if (!val) return null;
  const digits = val.replace(/[^0-9]/g, "");
  if (digits.length < 8) return null;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
}

function parseDateTimeKST(val?: string | null): string | null {
  if (!val) return null;
  const digits = val.replace(/[^0-9]/g, "");
  if (digits.length < 8) return null;
  const date = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  const time =
    digits.length >= 12 ? `${digits.slice(8, 10)}:${digits.slice(10, 12)}:00` : "00:00:00";
  return `${date}T${time}+09:00`;
}

function maskName(name?: string | null): string {
  if (!name) return "";
  const trimmed = name.trim();
  if (trimmed.length <= 1) return trimmed;
  if (trimmed.length === 2) return `${trimmed[0]}*`;
  return `${trimmed[0]}${"*".repeat(trimmed.length - 2)}${trimmed[trimmed.length - 1]}`;
}

let cachedCodefToken: { token: string; expiresAt: number } | null = null;

async function getCodefAccessToken(forceRefresh = false): Promise<{ token: string; fromCache: boolean }> {
  if (!forceRefresh && cachedCodefToken && Date.now() < cachedCodefToken.expiresAt) {
    return { token: cachedCodefToken.token, fromCache: true };
  }

  const credentials = btoa(`${CODEF_CLIENT_ID}:${CODEF_CLIENT_SECRET}`);
  const res = await fetch(CODEF_OAUTH_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: "grant_type=client_credentials&scope=read",
  });

  if (!res.ok) {
    throw new Error(`CODEF OAuth token error: HTTP ${res.status}`);
  }
  const json = await res.json();
  const expiresInSec = Number(json.expires_in ?? 604800);
  cachedCodefToken = {
    token: json.access_token,
    // 5분 버퍼를 두어 만료 직전 토큰 재발급
    expiresAt: Date.now() + Math.max(60, expiresInSec - 300) * 1000,
  };
  return { token: cachedCodefToken.token, fromCache: false };
}

async function callCodefSearch(
  body: Record<string, unknown>,
  forceRefreshToken = false,
): Promise<Response> {
  const { token } = await getCodefAccessToken(forceRefreshToken);
  const res = await fetch(`${CODEF_BASE_URL}/v1/kr/public/ck/auction-events/search`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (res.status === 401 && !forceRefreshToken) {
    return callCodefSearch(body, true);
  }
  return res;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const startedAt = Date.now();
  let queryKey = "";

  try {
    const body = await req.json();

    if (body?.action === "ping") {
      queryKey = "ping:codef_auction";
      if (!CODEF_CLIENT_ID || !CODEF_CLIENT_SECRET) {
        return new Response(
          JSON.stringify({
            ok: false,
            mode: "MOCK",
            error: "CODEF_CLIENT_ID / CODEF_CLIENT_SECRET Edge Function 시크릿이 미설정 상태입니다.",
          }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const { fromCache } = await getCodefAccessToken();
      const latencyMs = Math.max(1, Date.now() - startedAt);
      const resolvedMode = CODEF_ENV === "prod" ? "LIVE" : "DEMO";
      const syncedAt = new Date().toISOString();
      const message = `Edge Function CODEF OAuth 확인 (${new URL(CODEF_BASE_URL).host} · ${resolvedMode}${fromCache ? " · 캐시됨" : " · 신규발급"})`;

      await supabase.from("external_api_sources").upsert({
        id: "codef_auction",
        display_name: "CODEF 경매사건검색",
        name: "CODEF 경매사건검색",
        category: "court_auction",
        provider: "CODEF API (codef.io)",
        mode: resolvedMode,
        endpoint_host: new URL(CODEF_BASE_URL).host,
        gateway_path: "/functions/v1/codef-auction-search",
        last_status: "OK",
        last_http_status: 200,
        last_latency_ms: latencyMs,
        last_error_message: null,
        last_synced_at: syncedAt,
        updated_at: syncedAt,
      });

      await supabase.from("api_sync_logs").insert({
        source_id: "codef_auction",
        trigger_type: "PING",
        query_key: queryKey,
        record_count: 0,
        status: "SUCCESS",
        mode: resolvedMode,
        http_status: 200,
        latency_ms: latencyMs,
        message,
      });

      return new Response(
        JSON.stringify({ ok: true, mode: resolvedMode, latencyMs, syncedAt, message }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { courtName, caseNumberYear, caseNumberNumber } = body;
    if (!courtName || !caseNumberYear || !caseNumberNumber) {
      return new Response(
        JSON.stringify({ error: "courtName, caseNumberYear, caseNumberNumber are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    queryKey = `${courtName}:${caseNumberYear}타경${caseNumberNumber}`;

    if (!CODEF_CLIENT_ID || !CODEF_CLIENT_SECRET) {
      return new Response(
        JSON.stringify({ error: "CODEF credentials are not configured in Edge Function secrets" }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const apiRes = await callCodefSearch({
      organization: "0004",
      courtName,
      caseNumberYear: String(caseNumberYear),
      caseNumberNumber: String(caseNumberNumber),
    });

    const latencyMs = Date.now() - startedAt;
    const rawText = await apiRes.text();
    // CODEF는 URL-encoded JSON으로 응답하는 경우가 있어 안전하게 디코딩
    const payload = JSON.parse(rawText.startsWith("%7B") ? decodeURIComponent(rawText) : rawText);

    const data = payload?.data;
    if (data?.continue2Way === true) {
      return new Response(
        JSON.stringify({
          continue2Way: true,
          twoWayInfo: {
            method: data.method,
            jobIndex: data.jobIndex,
            threadIndex: data.threadIndex,
            jti: data.jti,
            twoWayTimestamp: data.twoWayTimestamp,
            extraInfo: data.extraInfo,
          },
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (!apiRes.ok || !data?.resCaseNumber) {
      throw new Error(payload?.result?.message ?? `CODEF API failed (HTTP ${apiRes.status})`);
    }

    // 1. 관할 법원 확보 (없으면 생성)
    const { data: courtRow, error: courtErr } = await supabase
      .from("courts")
      .upsert({ name: courtName }, { onConflict: "name" })
      .select("id")
      .single();
    if (courtErr) throw courtErr;

    // 2. 사건(auction_cases) Upsert
    const { data: caseRow, error: caseErr } = await supabase
      .from("auction_cases")
      .upsert(
        {
          court_id: courtRow.id,
          case_number: data.resCaseNumber,
          filed_at: parseDateYMD(data.resReceiptDate),
          claim_amount: parseNumber(data.resClaimAmt),
          status: data.resFinalResult ?? "미종국",
        },
        { onConflict: "court_id,case_number" },
      )
      .select("id")
      .single();
    if (caseErr) throw caseErr;

    // 3. 물건(auction_lots) Upsert
    const syncedAt = new Date().toISOString();
    const products = Array.isArray(data.resProductList) ? data.resProductList : [];
    const lotIdByNumber = new Map<string, string>();

    for (const p of products) {
      const lotNumber = String(p.resNumber ?? "1");
      const firstDetail = Array.isArray(p.resDetailList) ? p.resDetailList[0] : undefined;

      const { data: lotRow, error: lotErr } = await supabase
        .from("auction_lots")
        .upsert(
          {
            case_id: caseRow.id,
            lot_number: lotNumber,
            category: p.resUseType ?? "기타",
            address: firstDetail?.resAddress ?? "",
            appraisal_price: parseNumber(p.resValuationAmt),
            min_bid_price: parseNumber(p.resAmount),
            next_sale_date: parseDateYMD(p.resDate),
            synced_at: syncedAt,
            source_id: "codef_auction",
          },
          { onConflict: "case_id,lot_number" },
        )
        .select("id")
        .single();
      if (lotErr) throw lotErr;
      lotIdByNumber.set(lotNumber, lotRow.id);
    }

    // 4. 기일(auction_schedules) 갱신
    const dateList = Array.isArray(data.resDateList) ? data.resDateList : [];
    for (const [idx, d] of dateList.entries()) {
      const lotId = lotIdByNumber.get(String(d.resNumber ?? "1"));
      if (!lotId) continue;

      await supabase.from("auction_schedules").insert({
        lot_id: lotId,
        round_no: idx + 1,
        schedule_type: d.resKind ?? "기일",
        schedule_date: parseDateTimeKST(d.resDate),
        result_status: d.resResultDesc ?? null,
      });
    }

    // 5. 연동 상태·로그 기록
    const resolvedMode = CODEF_ENV === "prod" ? "LIVE" : "DEMO";
    await supabase.from("external_api_sources").upsert({
      id: "codef_auction",
      display_name: "CODEF 경매사건검색",
      name: "CODEF 경매사건검색",
      category: "court_auction",
      provider: "CODEF API (codef.io)",
      mode: resolvedMode,
      endpoint_host: new URL(CODEF_BASE_URL).host,
      gateway_path: "/functions/v1/codef-auction-search",
      last_status: "OK",
      last_http_status: apiRes.status,
      last_latency_ms: latencyMs,
      last_error_message: null,
      last_synced_at: syncedAt,
      updated_at: syncedAt,
    });

    await supabase.from("api_sync_logs").insert({
      source_id: "codef_auction",
      trigger_type: "ON_DEMAND",
      query_key: queryKey,
      record_count: products.length,
      status: "SUCCESS",
      mode: resolvedMode,
      http_status: apiRes.status,
      latency_ms: latencyMs,
      message: `CODEF 경매사건 조회 완료 (${queryKey})`,
    });

    // 프론트엔드 반환 시 당사자 성명 마스킹
    const maskedPersons = (data.resInvolvedPersonList ?? []).map((person: Record<string, unknown>) => ({
      ...person,
      resUserNm: maskName(person.resUserNm as string | null | undefined),
    }));

    return new Response(
      JSON.stringify({
        ok: true,
        mode: resolvedMode,
        syncedAt,
        latencyMs,
        caseId: caseRow.id,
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
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await supabase.from("api_sync_logs").insert({
      source_id: "codef_auction",
      trigger_type: "ON_DEMAND",
      query_key: queryKey || "unknown",
      record_count: 0,
      status: "FAIL",
      mode: "ERROR",
      error_detail: message,
      message,
    });

    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
