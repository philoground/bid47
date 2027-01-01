-- Bid47 (비드47) Supabase PostgreSQL Schema & RLS Policies
-- Benchmark: Auction1 & H-Auction + CODEF / MOLIT / Building Ledger Gateway

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. 관할 법원 (courts)
CREATE TABLE IF NOT EXISTS public.courts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  region TEXT NOT NULL DEFAULT '미상',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. 경매 사건 (auction_cases)
CREATE TABLE IF NOT EXISTS public.auction_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  court_id UUID NOT NULL REFERENCES public.courts(id) ON DELETE RESTRICT,
  case_number TEXT NOT NULL,
  filed_at DATE,
  claim_amount BIGINT DEFAULT 0,
  status TEXT NOT NULL DEFAULT '진행중',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (court_id, case_number)
);

-- 3. 경매 물건 (auction_lots)
CREATE TABLE IF NOT EXISTS public.auction_lots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.auction_cases(id) ON DELETE CASCADE,
  lot_number TEXT NOT NULL DEFAULT '1',
  category TEXT NOT NULL DEFAULT '기타',
  address TEXT NOT NULL DEFAULT '',
  road_address TEXT NOT NULL DEFAULT '',
  sigungu_code TEXT NOT NULL DEFAULT '',
  area_land NUMERIC(12, 2) NOT NULL DEFAULT 0,
  area_building NUMERIC(12, 2) NOT NULL DEFAULT 0,
  appraisal_price BIGINT DEFAULT 0,
  min_bid_price BIGINT DEFAULT 0,
  deposit_rate INTEGER NOT NULL DEFAULT 10,
  fail_count INTEGER NOT NULL DEFAULT 0,
  next_sale_date DATE,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- 건축물대장 요약 및 출처 메타데이터
  main_purpose TEXT,
  approval_date DATE,
  is_violating_building BOOLEAN NOT NULL DEFAULT FALSE,
  structure_type TEXT,
  floor_info TEXT,
  source_ref_url TEXT,
  source_id TEXT NOT NULL DEFAULT 'court-auction-feed',
  UNIQUE (case_id, lot_number)
);

-- 4. 기일 및 입찰 이력 (auction_schedules)
CREATE TABLE IF NOT EXISTS public.auction_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_id UUID NOT NULL REFERENCES public.auction_lots(id) ON DELETE CASCADE,
  round_no INTEGER NOT NULL,
  schedule_type TEXT NOT NULL DEFAULT '매각기일',
  schedule_date TIMESTAMPTZ,
  result_status TEXT,
  winning_price BIGINT,
  bidder_count INTEGER
);

-- 5. 권리분석 및 임차 요약 (rights_notes)
CREATE TABLE IF NOT EXISTS public.rights_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_id UUID NOT NULL UNIQUE REFERENCES public.auction_lots(id) ON DELETE CASCADE,
  base_right_summary TEXT NOT NULL,
  tenant_summary TEXT NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('낮음', '보통', '주의', '고위험')),
  analyst_memo TEXT NOT NULL
);

-- 6. 주변 시세 및 낙찰 사례 (market_comps)
CREATE TABLE IF NOT EXISTS public.market_comps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_id UUID NOT NULL REFERENCES public.auction_lots(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('국토부실거래', '인근낙찰사례', '호가시세')),
  trade_date DATE NOT NULL,
  price BIGINT NOT NULL,
  area_m2 NUMERIC(10, 2) NOT NULL,
  note TEXT
);

-- 7. 사용자 관심물건 (watchlist_items)
CREATE TABLE IF NOT EXISTS public.watchlist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lot_id UUID NOT NULL REFERENCES public.auction_lots(id) ON DELETE CASCADE,
  memo TEXT NOT NULL DEFAULT '',
  notify_on_change BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, lot_id)
);

-- 8. 외부 API 커넥터 상태 (external_api_sources) - CODEF Edge Function 및 단일 게이트웨이 호환
CREATE TABLE IF NOT EXISTS public.external_api_sources (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  name TEXT,
  category TEXT NOT NULL DEFAULT 'court_auction',
  provider TEXT NOT NULL DEFAULT '외부 API',
  mode TEXT NOT NULL DEFAULT 'MOCK' CHECK (mode IN ('MOCK', 'DEMO', 'LIVE', 'ERROR', 'DISABLED')),
  endpoint_host TEXT NOT NULL DEFAULT 'localhost',
  gateway_path TEXT NOT NULL DEFAULT '/api/gateway/ping',
  last_status TEXT NOT NULL DEFAULT 'MOCK',
  last_synced_at TIMESTAMPTZ,
  last_http_status INTEGER,
  last_latency_ms INTEGER,
  last_error_message TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. 외부 API 동기화 및 연결 테스트 로그 (api_sync_logs)
CREATE TABLE IF NOT EXISTS public.api_sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id TEXT NOT NULL REFERENCES public.external_api_sources(id) ON DELETE CASCADE,
  trigger_type TEXT NOT NULL DEFAULT 'ON_DEMAND' CHECK (trigger_type IN ('PING', 'ON_DEMAND', 'BATCH', 'IMPORT')),
  query_key TEXT NOT NULL DEFAULT '-',
  record_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'SUCCESS' CHECK (status IN ('SUCCESS', 'FAIL', 'MOCK')),
  mode TEXT NOT NULL DEFAULT 'MOCK' CHECK (mode IN ('MOCK', 'DEMO', 'LIVE', 'ERROR', 'DISABLED')),
  http_status INTEGER,
  latency_ms INTEGER,
  message TEXT,
  error_detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 인덱스 최적화
CREATE INDEX IF NOT EXISTS idx_auction_cases_court_status ON public.auction_cases(court_id, status);
CREATE INDEX IF NOT EXISTS idx_auction_cases_case_number ON public.auction_cases(case_number);
CREATE INDEX IF NOT EXISTS idx_auction_lots_case_id ON public.auction_lots(case_id);
CREATE INDEX IF NOT EXISTS idx_auction_lots_category ON public.auction_lots(category);
CREATE INDEX IF NOT EXISTS idx_auction_lots_next_sale_date ON public.auction_lots(next_sale_date);
CREATE INDEX IF NOT EXISTS idx_auction_lots_min_bid_price ON public.auction_lots(min_bid_price);
CREATE INDEX IF NOT EXISTS idx_auction_lots_sigungu_code ON public.auction_lots(sigungu_code);
CREATE INDEX IF NOT EXISTS idx_auction_schedules_lot_round ON public.auction_schedules(lot_id, round_no);
CREATE INDEX IF NOT EXISTS idx_market_comps_lot_date ON public.market_comps(lot_id, trade_date DESC);
CREATE INDEX IF NOT EXISTS idx_watchlist_user_lot ON public.watchlist_items(user_id, lot_id);
CREATE INDEX IF NOT EXISTS idx_api_sync_logs_source_created ON public.api_sync_logs(source_id, created_at DESC);

-- Row Level Security (RLS) 설정
ALTER TABLE public.courts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rights_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_comps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watchlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_api_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_sync_logs ENABLE ROW LEVEL SECURITY;

-- 공시 경매 데이터 및 외부 커넥터 상태는 전체 읽기 허용 (쓰기는 Edge Function / 서비스 롤에서 제어)
CREATE POLICY "Public read courts" ON public.courts FOR SELECT USING (true);
CREATE POLICY "Public read auction_cases" ON public.auction_cases FOR SELECT USING (true);
CREATE POLICY "Public read auction_lots" ON public.auction_lots FOR SELECT USING (true);
CREATE POLICY "Public read auction_schedules" ON public.auction_schedules FOR SELECT USING (true);
CREATE POLICY "Public read rights_notes" ON public.rights_notes FOR SELECT USING (true);
CREATE POLICY "Public read market_comps" ON public.market_comps FOR SELECT USING (true);
CREATE POLICY "Public read external_api_sources" ON public.external_api_sources FOR SELECT USING (true);
CREATE POLICY "Public read api_sync_logs" ON public.api_sync_logs FOR SELECT USING (true);

-- 테스트/어댑터 임포트를 위해 인증된 사용자의 경매 데이터 업서트 허용 (프로덕션에서는 admin role 체크 권장)
CREATE POLICY "Authenticated insert courts" ON public.courts FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated insert cases" ON public.auction_cases FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated insert lots" ON public.auction_lots FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated insert schedules" ON public.auction_schedules FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated insert rights" ON public.rights_notes FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated insert comps" ON public.market_comps FOR INSERT TO authenticated WITH CHECK (true);

-- 관심물건(watchlist_items)은 본인 데이터만 조회/등록/수정/삭제 가능
CREATE POLICY "Users read own watchlist"
  ON public.watchlist_items FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own watchlist"
  ON public.watchlist_items FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own watchlist"
  ON public.watchlist_items FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own watchlist"
  ON public.watchlist_items FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- PostgREST(anon / authenticated) 테이블 접근 권한 명시 (permission denied 방지)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT ON
  public.courts,
  public.auction_cases,
  public.auction_lots,
  public.auction_schedules,
  public.rights_notes,
  public.market_comps,
  public.external_api_sources,
  public.api_sync_logs
TO anon, authenticated;

GRANT INSERT, UPDATE ON
  public.courts,
  public.auction_cases,
  public.auction_lots,
  public.auction_schedules,
  public.rights_notes,
  public.market_comps
TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.watchlist_items TO authenticated;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Supabase API 스키마 캐시 즉시 갱신
NOTIFY pgrst, 'reload schema';
