import { LayoutGrid, List, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import React, { useState } from 'react';
import type {
  CaseStatus,
  Court,
  LotQueryFilters,
  PropertyCategory,
  SalePeriodFilter,
  SortOption,
} from '../types/auction';

interface SearchFilterBarProps {
  filters: LotQueryFilters;
  courts: Court[];
  viewMode: 'table' | 'cards';
  totalMatched: number;
  onChangeFilters: (next: LotQueryFilters) => void;
  onResetFilters: () => void;
  onChangeViewMode: (mode: 'table' | 'cards') => void;
}

const STATUS_OPTIONS: Array<'전체' | CaseStatus> = ['전체', '진행중', '유찰', '매각완료'];
const CATEGORY_OPTIONS: PropertyCategory[] = ['아파트', '빌라', '상가', '토지', '공장'];

const MIN_BID_PRESETS = [
  { label: '전체', value: null },
  { label: '3억 이하', value: 300_000_000 },
  { label: '5억 이하', value: 500_000_000 },
  { label: '10억 이하', value: 1_000_000_000 },
  { label: '20억 이하', value: 2_000_000_000 },
];

const APPRAISAL_MIN_PRESETS = [
  { label: '하한 전체', value: null },
  { label: '3억 이상', value: 300_000_000 },
  { label: '5억 이상', value: 500_000_000 },
  { label: '10억 이상', value: 1_000_000_000 },
  { label: '20억 이상', value: 2_000_000_000 },
];

export const SearchFilterBar: React.FC<SearchFilterBarProps> = ({
  filters,
  courts,
  viewMode,
  totalMatched,
  onChangeFilters,
  onResetFilters,
  onChangeViewMode,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(true);

  const toggleCategory = (cat: PropertyCategory) => {
    const exists = filters.categories.includes(cat);
    const next = exists
      ? filters.categories.filter((c) => c !== cat)
      : [...filters.categories, cat];
    onChangeFilters({ ...filters, categories: next });
  };

  return (
    <section
      aria-label="경매 물건 검색 및 필터"
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
    >
      {/* Top search + status row */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
            placeholder="사건번호(예: 2026타경104821), 소재지, 도로명, 법원명으로 즉시 검색..."
            className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status segmented control */}
          <div className="flex items-center rounded-lg bg-slate-100 p-1" role="group" aria-label="진행상태 필터">
            {STATUS_OPTIONS.map((status) => {
              const active = filters.status === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, status })}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {status}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors ${
              showAdvanced
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            상세조건
          </button>
        </div>
      </div>

      {/* Detailed filter grid */}
      {showAdvanced && (
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-5">
          {/* 관할법원 */}
          <div>
            <label htmlFor="filter-court" className="block text-xs font-medium text-slate-600">
              관할법원
            </label>
            <select
              id="filter-court"
              value={filters.courtId}
              onChange={(e) => onChangeFilters({ ...filters, courtId: e.target.value })}
              className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value="all">전체 법원</option>
              {courts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* 감정가 하한 */}
          <div>
            <label htmlFor="filter-appraisal" className="block text-xs font-medium text-slate-600">
              감정가 범위
            </label>
            <select
              id="filter-appraisal"
              value={filters.minAppraisal ?? ''}
              onChange={(e) =>
                onChangeFilters({
                  ...filters,
                  minAppraisal: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
            >
              {APPRAISAL_MIN_PRESETS.map((p) => (
                <option key={p.label} value={p.value ?? ''}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {/* 최저가 상한 */}
          <div>
            <label htmlFor="filter-minbid" className="block text-xs font-medium text-slate-600">
              최저가 상한
            </label>
            <select
              id="filter-minbid"
              value={filters.maxPrice ?? ''}
              onChange={(e) =>
                onChangeFilters({
                  ...filters,
                  maxPrice: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
            >
              {MIN_BID_PRESETS.map((p) => (
                <option key={p.label} value={p.value ?? ''}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {/* 유찰횟수 */}
          <div>
            <label htmlFor="filter-failcount" className="block text-xs font-medium text-slate-600">
              유찰횟수
            </label>
            <select
              id="filter-failcount"
              value={filters.minFailCount ?? ''}
              onChange={(e) =>
                onChangeFilters({
                  ...filters,
                  minFailCount: e.target.value === '' ? null : Number(e.target.value),
                })
              }
              className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
            >
              <option value="">전체 회차</option>
              <option value="0">0회 이상 (전체)</option>
              <option value="1">1회 이상 유찰</option>
              <option value="2">2회 이상 유찰</option>
            </select>
          </div>

          {/* 매각기일 기간 */}
          <div>
            <label htmlFor="filter-period" className="block text-xs font-medium text-slate-600">
              매각기일 기간
            </label>
            <select
              id="filter-period"
              value={filters.salePeriod}
              onChange={(e) =>
                onChangeFilters({
                  ...filters,
                  salePeriod: e.target.value as SalePeriodFilter,
                  onlyTodayOrWeek: false,
                })
              }
              className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value="all">전체 기일</option>
              <option value="today">오늘 매각기일</option>
              <option value="week">이번 주 (7일 이내)</option>
              <option value="month">1개월 이내</option>
            </select>
          </div>
        </div>
      )}

      {/* Property categories + View & Sort toolbar */}
      <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="물건 종별 필터">
          <span className="mr-1 text-xs font-medium text-slate-500">물건종별</span>
          {CATEGORY_OPTIONS.map((cat) => {
            const active = filters.categories.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggleCategory(cat)}
                className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white'
                }`}
              >
                {cat}
              </button>
            );
          })}

          <button
            type="button"
            onClick={onResetFilters}
            className="ml-1 inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            초기화
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <span className="font-mono text-xs text-slate-600 tabular-nums">
            검색결과 <strong className="font-semibold text-slate-950">{totalMatched}</strong>건
          </span>

          <select
            aria-label="정렬 기준"
            value={filters.sortBy}
            onChange={(e) => onChangeFilters({ ...filters, sortBy: e.target.value as SortOption })}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="sale_date_asc">기일 임박순</option>
            <option value="min_bid_asc">최저가 낮은순</option>
            <option value="fail_count_desc">유찰 많은순</option>
            <option value="appraisal_desc">감정가 높은순</option>
          </select>

          <div className="flex items-center rounded-lg bg-slate-100 p-0.5" role="group" aria-label="보기 방식">
            <button
              type="button"
              onClick={() => onChangeViewMode('table')}
              title="리스트 뷰"
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'table' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">리스트</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('cards')}
              title="요약 카드 뷰"
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'cards' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">카드</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
