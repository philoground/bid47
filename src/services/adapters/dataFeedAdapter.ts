import { SEED_COURTS } from '../../data/seedData';
import type {
  AuctionLotDetail,
  CaseStatus,
  ImportValidationResult,
  MarketComp,
  PropertyCategory,
  RiskLevel,
} from '../../types/auction';

/**
 * 외부 데이터 피드(공공데이터포털 국토부 실거래가, 건축물대장, CSV/JSON 일괄 적재)를
 * Bid47 표준 경매 데이터 모델로 변환하기 위한 어댑터 인터페이스.
 */
export interface AuctionDataFeedAdapter<TRawInput = unknown> {
  readonly adapterId: string;
  readonly displayName: string;
  readonly description: string;
  normalize(raw: TRawInput): Promise<ImportValidationResult>;
}

export interface MolitTradeRecord {
  dealYear: string;
  dealMonth: string;
  dealDay: string;
  dealAmountManwon: number;
  excluUseAr: number;
  aptDong?: string;
  floor?: string;
  umdNm: string;
}

export interface BuildingLedgerSummary {
  mainPurpsCdNm: string;
  useAprDay: string | null;
  strctCdNm: string;
  grndFlrCnt: number;
  ugrndFlrCnt: number;
  violBldYn: boolean;
}

/**
 * 국토교통부 실거래가 API 응답을 Bid47 market_comps 모델로 정규화하는 어댑터
 */
export class MolitRealPriceAdapter {
  readonly adapterId = 'molit-real-price';
  readonly displayName = '국토교통부 실거래가 공개시스템 어댑터';
  readonly endpointHint = 'apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev';

  normalizeTrades(lotId: string, records: MolitTradeRecord[]): MarketComp[] {
    return records.map((rec, index) => {
      const mm = rec.dealMonth.padStart(2, '0');
      const dd = rec.dealDay.padStart(2, '0');
      return {
        id: `molit-${lotId}-${index}-${Date.now()}`,
        lot_id: lotId,
        source_type: '국토부실거래',
        trade_date: `${rec.dealYear}-${mm}-${dd}`,
        price: Math.round(rec.dealAmountManwon * 10_000),
        area_m2: rec.excluUseAr,
        note: `${rec.umdNm}${rec.floor ? ` ${rec.floor}층` : ''} 국토부 실거래`,
      };
    });
  }
}

/**
 * 건축물대장 표제부/총괄표제부 API 응답 정규화 어댑터
 */
export class BuildingLedgerAdapter {
  readonly adapterId = 'building-ledger';
  readonly displayName = '건축물대장(세움터) 표제부 어댑터';
  readonly endpointHint = 'apis.data.go.kr/1613000/BldRgstHubService';

  formatFloorSummary(summary: BuildingLedgerSummary): string {
    const parts: string[] = [];
    if (summary.grndFlrCnt > 0) parts.push(`지상 ${summary.grndFlrCnt}층`);
    if (summary.ugrndFlrCnt > 0) parts.push(`지하 ${summary.ugrndFlrCnt}층`);
    return parts.join(' / ') || '층수 정보 미상';
  }
}

const VALID_CATEGORIES: PropertyCategory[] = ['아파트', '빌라', '상가', '토지', '공장'];
const VALID_STATUSES: CaseStatus[] = ['진행중', '유찰', '매각완료', '변경/연기', '취하'];
const VALID_RISKS: RiskLevel[] = ['낮음', '보통', '주의', '고위험'];

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * CSV 또는 JSON 텍스트를 Bid47 AuctionLotDetail[] 로 검증·파싱하는 어댑터
 */
export class CsvJsonImportAdapter implements AuctionDataFeedAdapter<string> {
  readonly adapterId = 'csv-json-import';
  readonly displayName = 'CSV / JSON 경매 데이터 임포트 어댑터';
  readonly description = '외부 크롤링 피드, 엑셀 CSV 또는 JSON 배열을 Bid47 표준 스키마로 검증 적재합니다.';

  async normalize(rawText: string): Promise<ImportValidationResult> {
    const trimmed = rawText.trim();
    if (!trimmed) {
      return {
        importedCount: 0,
        skippedCount: 0,
        errors: ['입력된 CSV 또는 JSON 데이터가 비어 있습니다.'],
        lots: [],
      };
    }

    let rawRecords: Array<Record<string, unknown>> = [];

    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        rawRecords = Array.isArray(parsed) ? parsed : [parsed];
      } catch (err) {
        return {
          importedCount: 0,
          skippedCount: 0,
          errors: [`JSON 파싱 실패: ${err instanceof Error ? err.message : '형식 오류'}`],
          lots: [],
        };
      }
    } else {
      const lines = trimmed
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);
      if (lines.length < 2) {
        return {
          importedCount: 0,
          skippedCount: 0,
          errors: ['CSV에는 헤더 행과 최소 1개 이상의 데이터 행이 필요합니다.'],
          lots: [],
        };
      }
      const headers = splitCsvLine(lines[0]);
      for (let i = 1; i < lines.length; i++) {
        const values = splitCsvLine(lines[i]);
        const row: Record<string, string> = {};
        headers.forEach((h, idx) => {
          row[h] = values[idx] ?? '';
        });
        rawRecords.push(row);
      }
    }

    const lots: AuctionLotDetail[] = [];
    const errors: string[] = [];
    let skippedCount = 0;
    const nowIso = new Date().toISOString();

    rawRecords.forEach((rec, idx) => {
      const rowNum = idx + 1;
      const caseNumber = String(rec.case_number ?? '').trim();
      const address = String(rec.address ?? '').trim();
      const courtName = String(rec.court_name ?? '서울중앙지방법원').trim();
      const rawCategory = String(rec.category ?? '아파트').trim() as PropertyCategory;
      const category: PropertyCategory = VALID_CATEGORIES.includes(rawCategory) ? rawCategory : '아파트';
      const rawStatus = String(rec.status ?? '진행중').trim() as CaseStatus;
      const status: CaseStatus = VALID_STATUSES.includes(rawStatus) ? rawStatus : '진행중';
      const appraisalPrice = Number(rec.appraisal_price ?? 0);
      const minBidPrice = Number(rec.min_bid_price ?? 0);

      if (!caseNumber || !address || !appraisalPrice || appraisalPrice <= 0) {
        skippedCount++;
        errors.push(`${rowNum}행: 사건번호(case_number), 소재지(address), 감정가(appraisal_price)는 필수입니다.`);
        return;
      }

      const matchedCourt =
        SEED_COURTS.find((c) => c.name === courtName || c.name.includes(courtName)) ?? {
          id: `court-custom-${courtName}`,
          name: courtName,
          region: courtName.slice(0, 2),
        };

      const uid = `imported-${Date.now()}-${rowNum}`;
      const nextSaleDate = rec.next_sale_date ? String(rec.next_sale_date).slice(0, 10) : null;
      const failCount = Math.max(0, Number(rec.fail_count ?? 0) || 0);
      const riskRaw = String(rec.risk_level ?? '보통').trim() as RiskLevel;
      const riskLevel: RiskLevel = VALID_RISKS.includes(riskRaw) ? riskRaw : '보통';

      lots.push({
        id: uid,
        case_id: `case-${uid}`,
        lot_number: Math.max(1, Number(rec.lot_number ?? 1) || 1),
        category,
        address,
        road_address: String(rec.road_address ?? address),
        sigungu_code: String(rec.sigungu_code ?? '11680'),
        area_land: Number(rec.area_land ?? 0) || 0,
        area_building: Number(rec.area_building ?? 0) || 0,
        appraisal_price: appraisalPrice,
        min_bid_price: minBidPrice > 0 ? minBidPrice : appraisalPrice,
        deposit_rate: Number(rec.deposit_rate ?? 10) || 10,
        fail_count: failCount,
        next_sale_date: nextSaleDate,
        synced_at: nowIso,
        main_purpose: rec.main_purpose ? String(rec.main_purpose) : `${category} (외부 임포트)`,
        approval_date: rec.approval_date ? String(rec.approval_date) : null,
        is_violating_building: String(rec.is_violating_building ?? 'false').toLowerCase() === 'true',
        structure_type: rec.structure_type ? String(rec.structure_type) : '철근콘크리트구조',
        floor_info: rec.floor_info ? String(rec.floor_info) : '-',
        source_ref_url: 'https://www.courtauction.go.kr',
        source_id: 'csv-json-import',
        court: matchedCourt,
        auction_case: {
          id: `case-${uid}`,
          court_id: matchedCourt.id,
          case_number: caseNumber,
          filed_at: String(rec.filed_at ?? nowIso.slice(0, 10)),
          claim_amount: Number(rec.claim_amount ?? Math.round(appraisalPrice * 0.6)) || 0,
          status,
        },
        schedules: nextSaleDate
          ? [
              {
                id: `sched-${uid}`,
                lot_id: uid,
                round_no: failCount + 1,
                schedule_type: '매각기일',
                schedule_date: `${nextSaleDate}T10:00:00+09:00`,
                result_status: status === '매각완료' ? '매각' : '진행예정',
                winning_price: null,
                bidder_count: null,
              },
            ]
          : [],
        rights_note: {
          id: `right-${uid}`,
          lot_id: uid,
          base_right_summary: String(rec.base_right_summary ?? '말소기준권리 원문 확인 필요 (임포트 데이터)'),
          tenant_summary: String(rec.tenant_summary ?? '전입세대 및 임차현황 매각물건명세서 확인 필요'),
          risk_level: riskLevel,
          analyst_memo: String(rec.analyst_memo ?? '외부 피드/CSV를 통해 적재된 물건입니다. 등기부등본 및 현장 확인을 권장합니다.'),
        },
        market_comps: [],
      });
    });

    return {
      importedCount: lots.length,
      skippedCount,
      errors,
      lots,
    };
  }
}

export const csvJsonImportAdapter = new CsvJsonImportAdapter();
export const molitRealPriceAdapter = new MolitRealPriceAdapter();
export const buildingLedgerAdapter = new BuildingLedgerAdapter();
