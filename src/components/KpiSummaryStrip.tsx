import React from 'react';
import type { AuctionKpis } from '../types/auction';

interface KpiSummaryStripProps {
  kpis: AuctionKpis;
  onQuickFilterTodayOrWeek: () => void;
  onQuickFilterWatchlist: () => void;
  onQuickReset: () => void;
}

export const KpiSummaryStrip: React.FC<KpiSummaryStripProps> = ({
  kpis,
  onQuickFilterTodayOrWeek,
  onQuickFilterWatchlist,
  onQuickReset,
}) => {
  return (
    <section aria-label="핵심 경매 지표" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <button
        type="button"
        onClick={onQuickReset}
        className="group rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-slate-900"
      >
        <p className="text-xs font-medium text-slate-500">전체 등록 물건</p>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
            {kpis.totalLots.toLocaleString('ko-KR')}건
          </span>
          <span className="text-xs text-slate-500 group-hover:text-slate-800">전체 보기</span>
        </div>
      </button>

      <button
        type="button"
        onClick={onQuickFilterTodayOrWeek}
        className="group rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-slate-900"
      >
        <p className="text-xs font-medium text-slate-500">오늘 · 이번주 매각기일</p>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
            {kpis.upcomingWeekLots.toLocaleString('ko-KR')}건
          </span>
          <span className="font-mono text-xs font-medium text-amber-700 tabular-nums">
            오늘 {kpis.todayLots}건
          </span>
        </div>
      </button>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs font-medium text-slate-500">평균 낙찰가율</p>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
            {kpis.avgWinningRate.toFixed(1)}%
          </span>
          <span className="text-xs text-slate-500 tabular-nums">
            매각 사례 {kpis.soldSampleCount}건 기준
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={onQuickFilterWatchlist}
        className="group rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-slate-900"
      >
        <p className="text-xs font-medium text-slate-500">내 관심물건</p>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
            {kpis.watchlistCount.toLocaleString('ko-KR')}건
          </span>
          <span className="text-xs text-slate-500 group-hover:text-slate-800">관심목록 이동</span>
        </div>
      </button>
    </section>
  );
};
