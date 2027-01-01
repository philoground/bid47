import { Building2, Star } from 'lucide-react';
import React, { useState } from 'react';
import type { AuctionLotDetail } from '../types/auction';
import {
  formatArea,
  formatDateShort,
  formatKRWCompact,
  formatRatePercent,
  getCategoryImage,
  getDDayInfo,
} from '../utils/format';

interface LotCardGridProps {
  lots: AuctionLotDetail[];
  watchlistIds: Set<string>;
  loading: boolean;
  onSelectLot: (lot: AuctionLotDetail) => void;
  onToggleWatchlist: (lot: AuctionLotDetail) => void;
  onResetFilters: () => void;
}

const LotImage: React.FC<{ lot: AuctionLotDetail }> = ({ lot }) => {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 text-slate-500">
        <Building2 className="h-7 w-7 text-slate-400" aria-hidden="true" />
        <span className="mt-1.5 text-xs font-medium">{lot.category}</span>
      </div>
    );
  }

  return (
    <img
      src={getCategoryImage(lot.category)}
      alt={`${lot.category} ${lot.address}`}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
    />
  );
};

export const LotCardGrid: React.FC<LotCardGridProps> = ({
  lots,
  watchlistIds,
  loading,
  onSelectLot,
  onToggleWatchlist,
  onResetFilters,
}) => {
  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
        ))}
      </div>
    );
  }

  if (lots.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <p className="text-sm font-semibold text-slate-900">조건에 일치하는 경매 물건이 없습니다.</p>
        <p className="mt-1 text-xs text-slate-500">
          필터 조건을 초기화하거나 다른 검색어를 입력해 주세요.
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
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {lots.map((lot) => {
        const isWatched = watchlistIds.has(lot.id);
        const dday = getDDayInfo(lot.next_sale_date);

        return (
          <article
            key={lot.id}
            onClick={() => onSelectLot(lot)}
            className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300"
          >
            <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
              <LotImage lot={lot} />
              <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/75 to-transparent" />
              <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-xs text-white">
                <span className="font-mono font-semibold tabular-nums">
                  {lot.auction_case.case_number} · {lot.category}
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {lot.auction_case.status === '매각완료' ? '매각종결' : dday.label}
                </span>
              </div>
            </div>

            <div className="flex flex-1 flex-col justify-between p-4">
              <div>
                {/* Clean unboxed metadata line */}
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="truncate">
                    {lot.court.name} · {lot.auction_case.status} · 유찰 {lot.fail_count}회
                  </span>
                  <button
                    type="button"
                    aria-label={isWatched ? '관심물건 해제' : '관심물건 등록'}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleWatchlist(lot);
                    }}
                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                      isWatched
                        ? 'bg-amber-50 text-amber-500'
                        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                    }`}
                  >
                    <Star className={`h-4 w-4 ${isWatched ? 'fill-current' : ''}`} />
                  </button>
                </div>

                <h3 className="mt-1.5 line-clamp-2 text-sm font-semibold leading-snug text-slate-950">
                  {lot.address}
                </h3>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {lot.area_building > 0
                    ? `건물 ${formatArea(lot.area_building)}`
                    : `토지 ${formatArea(lot.area_land)}`}
                </p>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                <div>
                  <span className="block text-[11px] text-slate-500">감정가</span>
                  <span className="mt-0.5 block font-mono text-xs font-medium text-slate-700 tabular-nums">
                    {formatKRWCompact(lot.appraisal_price)}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">최저가</span>
                  <span className="mt-0.5 block font-mono text-xs font-semibold text-slate-950 tabular-nums">
                    {formatKRWCompact(lot.min_bid_price)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="block text-[11px] text-slate-500">매각기일</span>
                  <span className="mt-0.5 block font-mono text-xs font-medium text-slate-900 tabular-nums">
                    {formatDateShort(lot.next_sale_date)} ({formatRatePercent(lot.min_bid_price, lot.appraisal_price)})
                  </span>
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
};
