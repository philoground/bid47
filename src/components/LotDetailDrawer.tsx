import {
  AlertTriangle,
  Bell,
  Building2,
  Calculator,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Scale,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import type { AuctionLotDetail, ExternalApiSource, RiskLevel, WatchlistItem } from '../types/auction';
import {
  formatArea,
  formatDateShort,
  formatDateTimeKR,
  formatKRWCompact,
  formatKRWExact,
  formatRatePercent,
  formatSyncAge,
  getCategoryImage,
} from '../utils/format';

export type DetailTab = 'overview' | 'rights' | 'comps' | 'building';

interface LotDetailDrawerProps {
  lot: AuctionLotDetail | null;
  watchlistItem: WatchlistItem | undefined;
  externalSources: ExternalApiSource[];
  isSignedIn: boolean;
  onClose: () => void;
  onSaveWatchlist: (lotId: string, memo: string, notifyOnChange: boolean) => Promise<void>;
  onRemoveWatchlist: (lotId: string) => Promise<void>;
  onOpenImportModal: () => void;
  onRequireAuth: () => void;
}

const TabProvenanceFooter: React.FC<{
  sourceId: string;
  syncedAt: string;
  externalSources: ExternalApiSource[];
}> = ({ sourceId, syncedAt, externalSources }) => {
  const source = externalSources.find((s) => s.id === sourceId);
  const mode = source?.mode ?? 'MOCK';
  const effectiveSyncedAt = source?.last_synced_at || syncedAt;

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono font-semibold text-slate-800">
          출처: {sourceId}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">
          기준시각: {formatSyncAge(effectiveSyncedAt)}
        </span>
      </div>
      {mode === 'LIVE' ? (
        <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
          실연동 데이터 (LIVE)
        </span>
      ) : mode === 'DEMO' ? (
        <span className="inline-flex items-center rounded border border-sky-200 bg-sky-50 px-2 py-0.5 font-semibold text-sky-700">
          테스트 연동 (DEMO)
        </span>
      ) : (
        <span className="inline-flex items-center rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
          샘플 데이터 ({mode})
        </span>
      )}
    </div>
  );
};

function RiskBadge({ risk }: { risk: RiskLevel }) {
  if (risk === '고위험') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
        권리 리스크: 고위험
      </span>
    );
  }
  if (risk === '주의') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        권리 리스크: 주의
      </span>
    );
  }
  if (risk === '보통') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">
        권리 리스크: 보통
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      권리 리스크: 낮음
    </span>
  );
}

export const LotDetailDrawer: React.FC<LotDetailDrawerProps> = ({
  lot,
  watchlistItem,
  externalSources,
  isSignedIn,
  onClose,
  onSaveWatchlist,
  onRemoveWatchlist,
  onOpenImportModal,
  onRequireAuth,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [memoInput, setMemoInput] = useState('');
  const [notifyInput, setNotifyInput] = useState(true);
  const [savingWatchlist, setSavingWatchlist] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  // 간이 예상 낙찰가·명도비 시뮬레이션 상태
  const [bidRatePercent, setBidRatePercent] = useState(85);
  const [evictionCostManwon, setEvictionCostManwon] = useState(500);
  const [assumedCostManwon, setAssumedCostManwon] = useState(0);
  const [taxRatePercent, setTaxRatePercent] = useState(1.3);

  useEffect(() => {
    if (!lot) return;
    setActiveTab('overview');
    setMemoInput(watchlistItem?.memo ?? '');
    setNotifyInput(watchlistItem?.notify_on_change ?? true);
    setSaveFeedback(null);

    const minRate = lot.appraisal_price > 0
      ? Math.round((lot.min_bid_price / lot.appraisal_price) * 100)
      : 80;
    setBidRatePercent(Math.min(115, Math.max(minRate + 4, 50)));
    setEvictionCostManwon(lot.category === '상가' || lot.category === '공장' ? 1000 : 400);
    setAssumedCostManwon(lot.rights_note?.risk_level === '고위험' ? 5000 : 0);
    setTaxRatePercent(lot.category === '상가' || lot.category === '토지' || lot.category === '공장' ? 4.6 : 1.3);
  }, [lot, watchlistItem]);

  const simulation = useMemo(() => {
    if (!lot) return null;
    const expectedBid = Math.round((lot.appraisal_price * bidRatePercent) / 100);
    const depositAmount = Math.round((lot.min_bid_price * lot.deposit_rate) / 100);
    const acquisitionTax = Math.round((expectedBid * taxRatePercent) / 100);
    const evictionCost = evictionCostManwon * 10_000;
    const assumedCost = assumedCostManwon * 10_000;
    const totalCost = expectedBid + acquisitionTax + evictionCost + assumedCost;

    const realComps = lot.market_comps.filter((c) => c.source_type === '국토부실거래');
    const benchmarkPrice =
      realComps.length > 0
        ? Math.round(realComps.reduce((sum, c) => sum + c.price, 0) / realComps.length)
        : lot.appraisal_price;

    const marginVsBenchmark = benchmarkPrice - totalCost;
    const marginRate = benchmarkPrice > 0 ? (marginVsBenchmark / benchmarkPrice) * 100 : 0;

    return {
      expectedBid,
      depositAmount,
      acquisitionTax,
      evictionCost,
      assumedCost,
      totalCost,
      benchmarkPrice,
      marginVsBenchmark,
      marginRate,
    };
  }, [lot, bidRatePercent, evictionCostManwon, assumedCostManwon, taxRatePercent]);

  const chartBars = useMemo(() => {
    if (!lot) return [];
    const realTrades = lot.market_comps.filter((c) => c.source_type === '국토부실거래');
    const avgRealTrade =
      realTrades.length > 0
        ? Math.round(realTrades.reduce((acc, c) => acc + c.price, 0) / realTrades.length)
        : null;
    const auctionComps = lot.market_comps.filter((c) => c.source_type === '인근낙찰사례');
    const avgAuctionComp =
      auctionComps.length > 0
        ? Math.round(auctionComps.reduce((acc, c) => acc + c.price, 0) / auctionComps.length)
        : null;

    const items = [
      { label: '법원 감정가', price: lot.appraisal_price, tone: 'bg-slate-400' },
      { label: '현재 최저가', price: lot.min_bid_price, tone: 'bg-slate-950' },
    ];
    if (avgRealTrade) {
      items.push({ label: '국토부 실거래 평균', price: avgRealTrade, tone: 'bg-sky-700' });
    }
    if (avgAuctionComp) {
      items.push({ label: '인근 낙찰사례 평균', price: avgAuctionComp, tone: 'bg-emerald-700' });
    }
    const maxPrice = Math.max(...items.map((i) => i.price), 1);
    return items.map((item) => ({
      ...item,
      widthPercent: Math.max(8, Math.round((item.price / maxPrice) * 100)),
    }));
  }, [lot]);

  if (!lot) return null;

  const isWatched = Boolean(watchlistItem);

  const handleWatchlistSave = async () => {
    if (!isSignedIn) {
      onRequireAuth();
      return;
    }
    setSavingWatchlist(true);
    setSaveFeedback(null);
    try {
      await onSaveWatchlist(lot.id, memoInput, notifyInput);
      setSaveFeedback('관심물건 메모 및 알림 설정이 저장되었습니다.');
    } catch (err) {
      setSaveFeedback(err instanceof Error ? err.message : '저장 중 오류가 발생했습니다.');
    } finally {
      setSavingWatchlist(false);
    }
  };

  const handleWatchlistRemove = async () => {
    if (!isSignedIn) {
      onRequireAuth();
      return;
    }
    setSavingWatchlist(true);
    try {
      await onRemoveWatchlist(lot.id);
      setSaveFeedback('관심물건에서 해제되었습니다.');
    } finally {
      setSavingWatchlist(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/40 backdrop-blur-[1px]" role="dialog" aria-modal="true" aria-label="물건 상세 분석">
      <div className="flex h-full w-full max-w-3xl flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Top Drawer Header */}
        <div className="border-b border-slate-200 bg-slate-950 px-5 py-4 text-white">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="font-mono font-semibold text-white tabular-nums">
                  {lot.auction_case.case_number} [{lot.lot_number}]
                </span>
                <span aria-hidden="true">·</span>
                <span>{lot.court.name}</span>
                <span aria-hidden="true">·</span>
                <span>{lot.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">기준일 {formatSyncAge(lot.synced_at)}</span>
              </div>
              <h2 className="mt-1.5 text-base font-semibold leading-snug text-white sm:text-lg">
                {lot.address}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="상세창 닫기"
              className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Provenance & Court Original Confirmation Bar */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5 text-xs">
            <div className="flex items-center gap-3 text-slate-300">
              <span className="inline-flex items-center gap-1 font-medium text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                대법원 원문 확인 필요
              </span>
              <span className="font-mono tabular-nums">
                청구금액 {formatKRWCompact(lot.auction_case.claim_amount)}
              </span>
            </div>
            <a
              href={lot.source_ref_url || 'https://www.courtauction.go.kr'}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-slate-200 hover:text-white hover:underline"
            >
              대한민국 법원경매정보 열람
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* 4 Auction1/H-Auction Style Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-5" role="tablist">
          {(
            [
              { id: 'overview', label: '개요·기일' },
              { id: 'rights', label: '권리·배당' },
              { id: 'comps', label: '시세·비교' },
              { id: 'building', label: '건축·공부' },
            ] as Array<{ id: DetailTab; label: string }>
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative whitespace-nowrap px-4 py-3 text-xs font-semibold transition-colors sm:text-sm ${
                  active ? 'text-slate-950' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {tab.label}
                {active && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-950" />}
              </button>
            );
          })}
        </div>

        {/* Drawer Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Mandatory Legal Disclaimer */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
            <strong className="font-semibold text-slate-800">투자 유의 고지:</strong> 본 화면의 권리분석 요약, 예상 배당·명도 시뮬레이션 및 시세 비교 정보는 투자 판단을 돕기 위한 <strong className="font-semibold text-slate-800">참고용 정보이며 법률·감정평가 자문이 아닙니다.</strong> 입찰 전 대법원 매각물건명세서·등기사항전부증명서 원문을 직접 확인하시기 바랍니다.
          </div>

          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Key Financial Grid + Thumbnail */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-[4/3]">
                  <img
                    src={getCategoryImage(lot.category)}
                    alt={`${lot.category} 전경`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:col-span-2">
                  <div>
                    <span className="text-xs text-slate-500">감정평가액</span>
                    <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                      {formatKRWCompact(lot.appraisal_price)}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {formatKRWExact(lot.appraisal_price)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">최저매각가격 ({formatRatePercent(lot.min_bid_price, lot.appraisal_price)})</span>
                    <p className="mt-0.5 font-mono text-base font-bold text-slate-950 tabular-nums">
                      {formatKRWCompact(lot.min_bid_price)}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                      입찰보증금({lot.deposit_rate}%) {formatKRWCompact(Math.round((lot.min_bid_price * lot.deposit_rate) / 100))}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">토지 / 건물 면적</span>
                    <p className="mt-0.5 font-mono text-xs font-medium text-slate-800 tabular-nums">
                      대지 {formatArea(lot.area_land)}
                    </p>
                    <p className="font-mono text-xs font-medium text-slate-800 tabular-nums">
                      건물 {formatArea(lot.area_building)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">매각기일 · 진행상태</span>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-950 tabular-nums">
                      {formatDateShort(lot.next_sale_date)}
                    </p>
                    <p className="text-xs font-medium text-amber-700">
                      {lot.auction_case.status} (유찰 {lot.fail_count}회)
                    </p>
                  </div>
                </div>
              </div>

              {/* 사건 기본정보 테이블 */}
              <div>
                <h3 className="text-sm font-semibold text-slate-950">사건 기본정보</h3>
                <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg border border-slate-200 p-4 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-slate-500">도로명 주소</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">{lot.road_address}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">사건접수일</dt>
                    <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                      {formatDateShort(lot.auction_case.filed_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">시군구 코드</dt>
                    <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                      {lot.sigungu_code}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* 기일 및 입찰 이력 타임라인 */}
              <div>
                <h3 className="text-sm font-semibold text-slate-950">기일 및 입찰 이력 타임라인</h3>
                <div className="mt-2.5 overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">회차</th>
                        <th className="px-3.5 py-2.5 font-semibold">기일구분</th>
                        <th className="px-3.5 py-2.5 font-semibold">일시</th>
                        <th className="px-3.5 py-2.5 font-semibold">진행결과</th>
                        <th className="px-3.5 py-2.5 text-right font-semibold">낙찰가 / 응찰자</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {lot.schedules.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-3.5 py-4 text-center text-slate-500">
                            등록된 기일 이력이 없습니다.
                          </td>
                        </tr>
                      ) : (
                        lot.schedules.map((sch) => (
                          <tr key={sch.id}>
                            <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900 tabular-nums">
                              {sch.round_no}회차
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-700">{sch.schedule_type}</td>
                            <td className="px-3.5 py-2.5 font-mono text-slate-700 tabular-nums">
                              {formatDateTimeKR(sch.schedule_date)}
                            </td>
                            <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                              <span
                                className={
                                  sch.result_status === '매각'
                                    ? 'text-emerald-700'
                                    : sch.result_status === '유찰'
                                    ? 'text-amber-700'
                                    : 'text-slate-900'
                                }
                              >
                                {sch.result_status}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono text-slate-800 tabular-nums">
                              {sch.winning_price
                                ? `${formatKRWCompact(sch.winning_price)} (${sch.bidder_count ?? 0}명)`
                                : sch.bidder_count != null
                                ? `응찰 ${sch.bidder_count}명`
                                : '-'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 관심물건 등록 및 메모 저장 */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Star
                      className={`h-4 w-4 ${isWatched ? 'fill-amber-400 text-amber-500' : 'text-slate-500'}`}
                      aria-hidden="true"
                    />
                    <h3 className="text-sm font-semibold text-slate-950">관심물건 메모 및 알림 설정</h3>
                  </div>
                  {isWatched && (
                    <button
                      type="button"
                      disabled={savingWatchlist}
                      onClick={handleWatchlistRemove}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      관심 해제
                    </button>
                  )}
                </div>

                <textarea
                  rows={3}
                  value={memoInput}
                  onChange={(e) => setMemoInput(e.target.value)}
                  placeholder="입찰 상한가, 임장 메모, 명도 협의 전략 등을 기록해 두세요..."
                  className="mt-3 w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={notifyInput}
                      onChange={(e) => setNotifyInput(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-slate-950 focus:ring-slate-900"
                    />
                    <Bell className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    기일 변경·유찰·상태 변동 시 알림 받기
                  </label>

                  <button
                    type="button"
                    disabled={savingWatchlist}
                    onClick={handleWatchlistSave}
                    className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
                  >
                    {savingWatchlist ? '저장 중...' : isWatched ? '관심 메모 수정' : '관심물건 등록 & 저장'}
                  </button>
                </div>
                {saveFeedback && (
                  <p className="mt-2 text-xs font-medium text-emerald-700">{saveFeedback}</p>
                )}
              </div>

              <TabProvenanceFooter
                sourceId={lot.source_id || 'court-auction-feed'}
                syncedAt={lot.synced_at}
                externalSources={externalSources}
              />
            </div>
          )}

          {activeTab === 'rights' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Scale className="h-4 w-4 text-slate-700" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-slate-950">권리분석 및 임차인 현황 요약</h3>
                </div>
                <RiskBadge risk={lot.rights_note?.risk_level ?? '보통'} />
              </div>

              <div className="space-y-3 rounded-lg border border-slate-200 p-4 text-xs leading-relaxed">
                <div>
                  <span className="font-semibold text-slate-500">말소기준권리</span>
                  <p className="mt-1 font-medium text-slate-950">
                    {lot.rights_note?.base_right_summary ?? '말소기준권리 정보 미등록'}
                  </p>
                </div>
                <div className="border-t border-slate-100 pt-3">
                  <span className="font-semibold text-slate-500">임차인 및 점유 현황</span>
                  <p className="mt-1 text-slate-900">
                    {lot.rights_note?.tenant_summary ?? '임차인 정보 미등록'}
                  </p>
                </div>
                <div className="border-t border-slate-100 pt-3">
                  <span className="font-semibold text-slate-500">검토 코멘트</span>
                  <p className="mt-1 text-slate-700">
                    {lot.rights_note?.analyst_memo ?? '현장 임장 및 문건송달내역 확인 권장'}
                  </p>
                </div>
              </div>

              {/* 간이 예상 낙찰가·명도비 계산기 */}
              {simulation && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2">
                    <Calculator className="h-4 w-4 text-slate-800" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-slate-950">
                      간이 예상 낙찰가 · 명도비 시뮬레이션
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    입력값 기반 시뮬레이션이며 실제 배당표 및 세율은 법무사·세무사 확인이 필요합니다.
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="sim-bid-rate" className="font-medium text-slate-700">
                          예상 응찰가율 (감정가 대비)
                        </label>
                        <span className="font-mono font-semibold text-slate-950 tabular-nums">
                          {bidRatePercent}%
                        </span>
                      </div>
                      <input
                        id="sim-bid-rate"
                        type="range"
                        min={40}
                        max={120}
                        step={1}
                        value={bidRatePercent}
                        onChange={(e) => setBidRatePercent(Number(e.target.value))}
                        className="mt-2 w-full accent-slate-950"
                      />
                    </div>

                    <div>
                      <label htmlFor="sim-tax-rate" className="block text-xs font-medium text-slate-700">
                        취득세·등기비율 (%)
                      </label>
                      <input
                        id="sim-tax-rate"
                        type="number"
                        step={0.1}
                        min={0.5}
                        max={15}
                        value={taxRatePercent}
                        onChange={(e) => setTaxRatePercent(Math.max(0, Number(e.target.value)))}
                        className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="sim-eviction" className="block text-xs font-medium text-slate-700">
                        예상 명도비·이사비 (만원)
                      </label>
                      <input
                        id="sim-eviction"
                        type="number"
                        step={50}
                        min={0}
                        value={evictionCostManwon}
                        onChange={(e) => setEvictionCostManwon(Math.max(0, Number(e.target.value)))}
                        className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="sim-assumed" className="block text-xs font-medium text-slate-700">
                        인수 보증금·체납관리비 등 (만원)
                      </label>
                      <input
                        id="sim-assumed"
                        type="number"
                        step={100}
                        min={0}
                        value={assumedCostManwon}
                        onChange={(e) => setAssumedCostManwon(Math.max(0, Number(e.target.value)))}
                        className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-4">
                    <div>
                      <span className="text-[11px] text-slate-500">예상 입찰가</span>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-slate-950 tabular-nums">
                        {formatKRWCompact(simulation.expectedBid)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">취득세·제비용</span>
                      <p className="mt-0.5 font-mono text-sm font-medium text-slate-800 tabular-nums">
                        {formatKRWCompact(simulation.acquisitionTax + simulation.evictionCost + simulation.assumedCost)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">총 취득 원가</span>
                      <p className="mt-0.5 font-mono text-sm font-bold text-slate-950 tabular-nums">
                        {formatKRWCompact(simulation.totalCost)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">기준 시세 대비 차익</span>
                      <p
                        className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                          simulation.marginVsBenchmark >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {simulation.marginVsBenchmark >= 0 ? '+' : ''}
                        {formatKRWCompact(simulation.marginVsBenchmark)} ({simulation.marginRate.toFixed(1)}%)
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <TabProvenanceFooter
                sourceId={lot.source_id || 'court-auction-feed'}
                syncedAt={lot.synced_at}
                externalSources={externalSources}
              />
            </div>
          )}

          {activeTab === 'comps' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-slate-950">감정가 · 최저가 · 주변 시세 비교</h3>
                <div className="mt-3 space-y-3 rounded-lg border border-slate-200 p-4">
                  {chartBars.map((bar) => (
                    <div key={bar.label}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{bar.label}</span>
                        <span className="font-mono font-semibold text-slate-950 tabular-nums">
                          {formatKRWCompact(bar.price)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${bar.tone}`}
                          style={{ width: `${bar.widthPercent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-950">주변 실거래가 및 인근 낙찰 사례</h3>
                <div className="mt-2.5 overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">구분</th>
                        <th className="px-3.5 py-2.5 font-semibold">거래/낙찰일</th>
                        <th className="px-3.5 py-2.5 text-right font-semibold">면적</th>
                        <th className="px-3.5 py-2.5 text-right font-semibold">금액</th>
                        <th className="px-3.5 py-2.5 font-semibold">비고</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {lot.market_comps.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-3.5 py-6 text-center text-slate-500">
                            연동된 주변 실거래 및 낙찰 사례가 없습니다. 국토부 실거래가 어댑터 연동 시 자동 수집됩니다.
                          </td>
                        </tr>
                      ) : (
                        lot.market_comps.map((comp) => (
                          <tr key={comp.id}>
                            <td className="px-3.5 py-2.5 font-medium text-slate-900">{comp.source_type}</td>
                            <td className="px-3.5 py-2.5 font-mono text-slate-700 tabular-nums">
                              {formatDateShort(comp.trade_date)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                              {comp.area_m2.toFixed(2)}㎡
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-slate-950 tabular-nums">
                              {formatKRWCompact(comp.price)}
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-600">{comp.note}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <TabProvenanceFooter
                sourceId="molit-real-price"
                syncedAt={lot.synced_at}
                externalSources={externalSources}
              />
            </div>
          )}

          {activeTab === 'building' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-slate-700" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-slate-950">건축물대장 및 공부 요약</h3>
                </div>
                {lot.is_violating_building ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    위반건축물 등재
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    위반건축물 해당없음
                  </span>
                )}
              </div>

              <dl className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 p-4 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-slate-500">주용도</dt>
                  <dd className="mt-1 font-semibold text-slate-950">{lot.main_purpose || '-'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">사용승인일</dt>
                  <dd className="mt-1 font-mono font-semibold text-slate-950 tabular-nums">
                    {lot.approval_date ? formatDateShort(lot.approval_date) : '해당없음 (토지 등)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">주구조</dt>
                  <dd className="mt-1 font-medium text-slate-900">{lot.structure_type || '-'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">층수 및 공부 특이사항</dt>
                  <dd className="mt-1 font-medium text-slate-900">{lot.floor_info || '-'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">대지권 / 토지면적</dt>
                  <dd className="mt-1 font-mono font-medium text-slate-900 tabular-nums">
                    {formatArea(lot.area_land)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">전유 / 건물면적</dt>
                  <dd className="mt-1 font-mono font-medium text-slate-900 tabular-nums">
                    {formatArea(lot.area_building)}
                  </dd>
                </div>
              </dl>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-950">관리자 · 테스트용 외부 피드 적재</h4>
                    <p className="mt-1 text-xs text-slate-600">
                      건축물대장·공공데이터 CSV 또는 JSON 파일을 임포트하여 물건 목록을 즉시 확장할 수 있습니다.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenImportModal}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                    CSV/JSON 임포트
                  </button>
                </div>
              </div>

              <TabProvenanceFooter
                sourceId="building-ledger"
                syncedAt={lot.synced_at}
                externalSources={externalSources}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
