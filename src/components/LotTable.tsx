import { AlertTriangle, CheckCircle2, ShieldAlert, Star } from 'lucide-react';
import React from 'react';
import type { AuctionLotDetail, RiskLevel } from '../types/auction';
import {
  formatArea,
  formatDateShort,
  formatKRWCompact,
  formatRatePercent,
  getDDayInfo,
} from '../utils/format';

interface LotTableProps {
  lots: AuctionLotDetail[];
  watchlistIds: Set<string>;
  selectedLotId: string | null;
  loading: boolean;
  onSelectLot: (lot: AuctionLotDetail) => void;
  onToggleWatchlist: (lot: AuctionLotDetail) => void;
  onResetFilters: () => void;
}

function renderRiskLabel(risk: RiskLevel | undefined) {
  switch (risk) {
    case '고위험':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          고위험
        </span>
      );
    case '주의':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          주의
        </span>
      );
    case '보통':
      return <span className="text-xs font-medium text-slate-700">보통</span>;
    case '낮음':
    default:
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          낮음
        </span>
      );
  }
}

export const LotTable: React.FC<LotTableProps> = ({
  lots,
  watchlistIds,
  selectedLotId,
  loading,
  onSelectLot,
  onToggleWatchlist,
  onResetFilters,
}) => {
  if (loading) {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-4 px-5 py-4">
              <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
              <div className="h-4 flex-1 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (lots.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <p className="text-sm font-semibold text-slate-900">조건에 일치하는 경매 물건이 없습니다.</p>
        <p className="mt-1 text-xs text-slate-500">
          검색어 또는 상세 필터 조건을 완화하여 다시 조회해 주세요.
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="mt-4 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50"
        >
          필터 초기화
        </button>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="py-3 pl-4 pr-3">사건번호 · 법원</th>
              <th className="px-3 py-3">종별 · 소재지 · 면적</th>
              <th className="px-3 py-3 text-right">감정가</th>
              <th className="px-3 py-3 text-right">최저매각가격</th>
              <th className="px-3 py-3 text-right">최저가율</th>
              <th className="px-3 py-3 text-center">유찰 · 상태</th>
              <th className="px-3 py-3 text-right">매각기일</th>
              <th className="px-3 py-3">권리리스크</th>
              <th className="py-3 pl-2 pr-4 text-center">관심</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {lots.map((lot) => {
              const isSelected = selectedLotId === lot.id;
              const isWatched = watchlistIds.has(lot.id);
              const dday = getDDayInfo(lot.next_sale_date);
              const soldSchedule = lot.schedules.find(
                (s) => s.result_status === '매각' && s.winning_price
              );

              return (
                <tr
                  key={lot.id}
                  onClick={() => onSelectLot(lot)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? 'bg-slate-100/80' : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="py-3.5 pl-4 pr-3 align-top">
                    <div className="font-mono text-xs font-semibold text-slate-950 tabular-nums">
                      {lot.auction_case.case_number}
                      <span className="ml-1 font-normal text-slate-500">[{lot.lot_number}]</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">{lot.court.name}</div>
                  </td>

                  <td className="max-w-[340px] px-3 py-3.5 align-top">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <span className="font-semibold text-slate-800">{lot.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {lot.area_building > 0
                          ? `건물 ${formatArea(lot.area_building)}`
                          : `토지 ${formatArea(lot.area_land)}`}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate font-medium text-slate-900" title={lot.address}>
                      {lot.address}
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-3 py-3.5 text-right align-top font-mono text-xs font-medium text-slate-600 tabular-nums">
                    {formatKRWCompact(lot.appraisal_price)}
                  </td>

                  <td className="whitespace-nowrap px-3 py-3.5 text-right align-top font-mono text-sm font-semibold text-slate-950 tabular-nums">
                    {formatKRWCompact(lot.min_bid_price)}
                    {soldSchedule?.winning_price && (
                      <div className="mt-0.5 text-[11px] font-medium text-emerald-700">
                        낙찰 {formatKRWCompact(soldSchedule.winning_price)}
                      </div>
                    )}
                  </td>

                  <td className="whitespace-nowrap px-3 py-3.5 text-right align-top font-mono text-xs font-semibold text-slate-800 tabular-nums">
                    {formatRatePercent(lot.min_bid_price, lot.appraisal_price)}
                  </td>

                  <td className="whitespace-nowrap px-3 py-3.5 text-center align-top">
                    <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      유찰 {lot.fail_count}회
                    </div>
                    <div
                      className={`mt-0.5 text-xs font-medium ${
                        lot.auction_case.status === '매각완료'
                          ? 'text-emerald-700'
                          : lot.auction_case.status === '유찰'
                          ? 'text-amber-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {lot.auction_case.status}
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-3 py-3.5 text-right align-top font-mono text-xs tabular-nums">
                    <div className="font-medium text-slate-900">{formatDateShort(lot.next_sale_date)}</div>
                    <div
                      className={`mt-0.5 font-semibold ${
                        dday.isUrgent ? 'text-amber-700' : 'text-slate-500'
                      }`}
                    >
                      {lot.auction_case.status === '매각완료' ? '매각종결' : dday.label}
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-3 py-3.5 align-top">
                    {renderRiskLabel(lot.rights_note?.risk_level)}
                  </td>

                  <td
                    className="py-3.5 pl-2 pr-4 text-center align-top"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleWatchlist(lot);
                    }}
                  >
                    <button
                      type="button"
                      aria-label={isWatched ? '관심물건 해제' : '관심물건 등록'}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                        isWatched
                          ? 'bg-amber-50 text-amber-500 hover:bg-amber-100'
                          : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                      }`}
                    >
                      <Star className={`h-4 w-4 ${isWatched ? 'fill-current' : ''}`} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
