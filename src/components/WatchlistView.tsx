import { Bell, BellOff, Star, Trash2 } from 'lucide-react';
import React from 'react';
import type { AuctionLotDetail, UserProfile, WatchlistItem } from '../types/auction';
import { formatDateShort, formatKRWCompact, formatRatePercent, getDDayInfo } from '../utils/format';

interface WatchlistViewProps {
  user: UserProfile | null;
  lots: AuctionLotDetail[];
  watchlistItems: WatchlistItem[];
  onSelectLot: (lot: AuctionLotDetail) => void;
  onToggleNotify: (lotId: string, memo: string, nextNotify: boolean) => Promise<void>;
  onRemoveWatchlist: (lotId: string) => Promise<void>;
  onOpenAuth: () => void;
  onGoSearch: () => void;
}

export const WatchlistView: React.FC<WatchlistViewProps> = ({
  user,
  lots,
  watchlistItems,
  onSelectLot,
  onToggleNotify,
  onRemoveWatchlist,
  onOpenAuth,
  onGoSearch,
}) => {
  if (!user) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <p className="text-sm font-semibold text-slate-950">로그인 후 관심물건을 관리할 수 있습니다.</p>
        <p className="mt-1 text-xs text-slate-500">
          Supabase 계정 로그인 또는 데모 계정으로 관심물건 메모와 기일 변경 알림을 사용해 보세요.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-4 rounded-lg bg-slate-950 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          로그인 / 데모 시작
        </button>
      </div>
    );
  }

  const lotMap = new Map(lots.map((l) => [l.id, l]));
  const joined = watchlistItems
    .map((item) => ({ item, lot: lotMap.get(item.lot_id) }))
    .filter((entry): entry is { item: WatchlistItem; lot: AuctionLotDetail } => Boolean(entry.lot));

  if (joined.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <p className="text-sm font-semibold text-slate-950">등록된 관심물건이 없습니다.</p>
        <p className="mt-1 text-xs text-slate-500">
          물건 검색 목록에서 별 아이콘을 클릭해 관심물건으로 등록하고 입찰 메모를 관리하세요.
        </p>
        <button
          type="button"
          onClick={onGoSearch}
          className="mt-4 rounded-lg bg-slate-950 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          물건 검색으로 이동
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-950">내 관심물건 및 알림 설정</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            계정: {user.email} · 등록 {joined.length}건 · 기일 변경 및 유찰 상태 알림을 물건별로 제어합니다.
          </p>
        </div>
      </div>

      <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {joined.map(({ item, lot }) => {
          const dday = getDDayInfo(lot.next_sale_date);
          return (
            <div
              key={item.id}
              className="flex flex-col gap-4 p-5 transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
            >
              <div
                onClick={() => onSelectLot(lot)}
                className="min-w-0 flex-1 cursor-pointer"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-950 tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                    {lot.auction_case.case_number}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{lot.court.name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{lot.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-amber-700 tabular-nums">
                    {formatDateShort(lot.next_sale_date)} ({dday.label})
                  </span>
                </div>
                <h3 className="mt-1 text-sm font-semibold text-slate-950">{lot.address}</h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-4 font-mono text-xs text-slate-600 tabular-nums">
                  <span>감정가 {formatKRWCompact(lot.appraisal_price)}</span>
                  <span className="font-semibold text-slate-950">
                    최저가 {formatKRWCompact(lot.min_bid_price)} ({formatRatePercent(lot.min_bid_price, lot.appraisal_price)})
                  </span>
                  <span>유찰 {lot.fail_count}회</span>
                </div>
                {item.memo && (
                  <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    {item.memo}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleNotify(lot.id, item.memo, !item.notify_on_change)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    item.notify_on_change
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {item.notify_on_change ? (
                    <>
                      <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                      상태알림 켜짐
                    </>
                  ) : (
                    <>
                      <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                      알림 꺼짐
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onRemoveWatchlist(lot.id)}
                  aria-label="관심물건 삭제"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
