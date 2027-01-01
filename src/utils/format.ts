import type { PropertyCategory } from '../types/auction';

const CATEGORY_IMAGE_MAP: Record<PropertyCategory, string> = {
  아파트: '/src/assets/images/auction_apartment_seoul_1798808581496.jpg',
  빌라: '/src/assets/images/auction_villa_multi_1798808582186.jpg',
  상가: '/src/assets/images/auction_retail_building_1798808582801.jpg',
  토지: '/src/assets/images/auction_land_parcel_1798808583100.jpg',
  공장: '/src/assets/images/auction_factory_warehouse_1798808584658.jpg',
};

export function getCategoryImage(category: PropertyCategory): string {
  return CATEGORY_IMAGE_MAP[category] ?? CATEGORY_IMAGE_MAP['아파트'];
}

export function formatKRWCompact(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(amount)) return '-';
  if (amount === 0) return '0원';

  const eok = Math.floor(amount / 100_000_000);
  const man = Math.round((amount % 100_000_000) / 10_000);

  if (eok > 0 && man > 0) {
    return `${eok.toLocaleString('ko-KR')}억 ${man.toLocaleString('ko-KR')}만`;
  }
  if (eok > 0) {
    return `${eok.toLocaleString('ko-KR')}억`;
  }
  return `${Math.round(amount / 10_000).toLocaleString('ko-KR')}만`;
}

export function formatKRWExact(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(amount)) return '-';
  return `${amount.toLocaleString('ko-KR')}원`;
}

export function formatArea(m2: number): string {
  if (!m2 || m2 <= 0) return '-';
  const pyeong = m2 * 0.3025;
  return `${m2.toFixed(2)}㎡ (${pyeong.toFixed(1)}평)`;
}

export function formatRatePercent(numerator: number, denominator: number): string {
  if (!denominator || denominator <= 0) return '-';
  return `${((numerator / denominator) * 100).toFixed(1)}%`;
}

export function formatDateShort(dateStr: string | null | undefined): string {
  if (!dateStr) return '미정';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr.slice(0, 10);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd}`;
}

export function formatDateTimeKR(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd} ${hh}:${min}`;
}

export function formatSyncAge(syncedAt: string): string {
  const synced = new Date(syncedAt);
  if (Number.isNaN(synced.getTime())) return '기준일 미상';
  const yyyy = synced.getFullYear();
  const mm = String(synced.getMonth() + 1).padStart(2, '0');
  const dd = String(synced.getDate()).padStart(2, '0');
  const hh = String(synced.getHours()).padStart(2, '0');
  const min = String(synced.getMinutes()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd} ${hh}:${min}`;
}

export function getReferenceToday(): Date {
  // Use current runtime date normalized to start of day
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function getDDayInfo(dateStr: string | null | undefined): {
  label: string;
  days: number | null;
  isUrgent: boolean;
  isPast: boolean;
} {
  if (!dateStr) {
    return { label: '기일미정', days: null, isUrgent: false, isPast: false };
  }
  const parsed = new Date(dateStr.slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(parsed.getTime())) {
    return { label: '기일미정', days: null, isUrgent: false, isPast: false };
  }
  const today = getReferenceToday();
  const diffDays = Math.round((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return { label: '오늘', days: 0, isUrgent: true, isPast: false };
  }
  if (diffDays > 0 && diffDays <= 7) {
    return { label: `D-${diffDays}`, days: diffDays, isUrgent: true, isPast: false };
  }
  if (diffDays > 7) {
    return { label: `D-${diffDays}`, days: diffDays, isUrgent: false, isPast: false };
  }
  return { label: `종료`, days: diffDays, isUrgent: false, isPast: true };
}
