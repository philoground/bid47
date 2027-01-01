export type CaseStatus = '진행중' | '유찰' | '매각완료' | '변경/연기' | '취하';

export type PropertyCategory = '아파트' | '빌라' | '상가' | '토지' | '공장';

export type ScheduleType = '매각기일' | '매각결정기일' | '배당종기일' | '기일변경';

export type ScheduleResultStatus = '진행예정' | '유찰' | '매각' | '변경' | '최고가매각허가';

export type RiskLevel = '낮음' | '보통' | '주의' | '고위험';

export type CompSourceType = '국토부실거래' | '인근낙찰사례' | '호가시세';

export type SortOption = 'sale_date_asc' | 'min_bid_asc' | 'fail_count_desc' | 'appraisal_desc';

export type SalePeriodFilter = 'all' | 'today' | 'week' | 'month';

export interface Court {
  id: string;
  name: string;
  region: string;
}

export interface AuctionCase {
  id: string;
  court_id: string;
  case_number: string;
  filed_at: string;
  claim_amount: number;
  status: CaseStatus;
}

export interface AuctionLot {
  id: string;
  case_id: string;
  lot_number: number;
  category: PropertyCategory;
  address: string;
  road_address: string;
  sigungu_code: string;
  area_land: number;
  area_building: number;
  appraisal_price: number;
  min_bid_price: number;
  deposit_rate: number;
  fail_count: number;
  next_sale_date: string | null;
  synced_at: string;
  main_purpose?: string | null;
  approval_date?: string | null;
  is_violating_building?: boolean;
  structure_type?: string | null;
  floor_info?: string | null;
  source_ref_url?: string | null;
  source_id?: string;
}

export interface AuctionSchedule {
  id: string;
  lot_id: string;
  round_no: number;
  schedule_type: ScheduleType;
  schedule_date: string;
  result_status: ScheduleResultStatus;
  winning_price: number | null;
  bidder_count: number | null;
}

export interface RightsNote {
  id: string;
  lot_id: string;
  base_right_summary: string;
  tenant_summary: string;
  risk_level: RiskLevel;
  analyst_memo: string;
}

export interface MarketComp {
  id: string;
  lot_id: string;
  source_type: CompSourceType;
  trade_date: string;
  price: number;
  area_m2: number;
  note: string;
}

export interface WatchlistItem {
  id: string;
  user_id: string;
  lot_id: string;
  memo: string;
  notify_on_change: boolean;
  created_at: string;
}

export interface AuctionLotDetail extends AuctionLot {
  court: Court;
  auction_case: AuctionCase;
  schedules: AuctionSchedule[];
  rights_note: RightsNote | null;
  market_comps: MarketComp[];
}

export interface LotQueryFilters {
  search: string;
  status: '전체' | CaseStatus;
  courtId: string;
  categories: PropertyCategory[];
  minPrice: number | null;
  maxPrice: number | null;
  minAppraisal: number | null;
  maxAppraisal: number | null;
  minFailCount: number | null;
  salePeriod: SalePeriodFilter;
  sortBy: SortOption;
  onlyTodayOrWeek?: boolean;
  onlyWatchlist?: boolean;
}

export interface AuctionKpis {
  totalLots: number;
  upcomingWeekLots: number;
  todayLots: number;
  avgWinningRate: number;
  soldSampleCount: number;
  watchlistCount: number;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  mode: 'supabase' | 'demo';
}

export interface ImportValidationResult {
  importedCount: number;
  skippedCount: number;
  errors: string[];
  lots: AuctionLotDetail[];
}

export type ConnectorMode = 'MOCK' | 'DEMO' | 'LIVE' | 'ERROR' | 'DISABLED';

export interface ExternalApiSource {
  id: string;
  display_name?: string;
  name?: string;
  category?: string;
  provider?: string;
  mode: ConnectorMode;
  endpoint_host?: string;
  gateway_path: string;
  last_status?: string;
  last_synced_at: string | null;
  last_http_status: number | null;
  last_latency_ms: number | null;
  last_error_message: string | null;
  updated_at: string;
}

export interface ApiSyncLog {
  id: string;
  source_id: string;
  trigger_type?: 'PING' | 'ON_DEMAND' | 'BATCH' | 'IMPORT';
  action?: 'PING' | 'SYNC' | 'IMPORT';
  query_key?: string;
  record_count?: number;
  records_processed?: number;
  status?: 'SUCCESS' | 'FAIL' | 'MOCK';
  mode: ConnectorMode;
  http_status: number | null;
  latency_ms: number | null;
  message: string | null;
  error_detail?: string | null;
  created_at: string;
}

export interface CodefCaseSearchRequest {
  courtName: string;
  caseNumberYear: string;
  caseNumberNumber: string;
}

export interface CodefCaseSearchResponse {
  ok?: boolean;
  mode?: ConnectorMode;
  syncedAt?: string;
  latencyMs?: number;
  caseId?: string;
  lotCount?: number;
  continue2Way?: boolean;
  twoWayInfo?: Record<string, unknown>;
  error?: string;
  summary?: {
    caseNumber: string;
    caseName?: string;
    finalResult?: string;
    claimAmt?: string;
    distributionList?: Array<Record<string, unknown>>;
    appealList?: Array<Record<string, unknown>>;
    involvedPersons?: Array<Record<string, unknown>>;
  };
}
