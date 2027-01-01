import { FileUp, Upload, X } from 'lucide-react';
import React, { useState } from 'react';
import type { ImportValidationResult } from '../types/auction';

interface DataImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportRawText: (rawText: string) => Promise<ImportValidationResult>;
}

const SAMPLE_CSV = `case_number,court_name,category,address,road_address,area_land,area_building,appraisal_price,min_bid_price,fail_count,next_sale_date,status,risk_level,base_right_summary,tenant_summary
2026타경130912,서울중앙지방법원,아파트,서울특별시 서초구 잠원동 70 신반포4지구 103동 902호,서울특별시 서초구 신반포로 270,38.2,84.95,3100000000,2480000000,1,2027-01-08,유찰,낮음,2020-02-11 우리은행 근저당권,후순위 임차인 1세대(대항력 없음)
2026타경55801,수원지방법원 성남지원,상가,경기도 성남시 분당구 서현동 266-1 퍼스트타워 105호,경기도 성남시 분당구 황새울로 312,15.4,54.20,920000000,644000000,1,2027-01-10,유찰,보통,2021-05-03 신한은행 근저당권,공실 상태(체납관리비 180만원 확인)`;

export const DataImportModal: React.FC<DataImportModalProps> = ({
  isOpen,
  onClose,
  onImportRawText,
}) => {
  const [rawText, setRawText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ImportValidationResult | null>(null);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    setResult(null);
  };

  const handleImport = async () => {
    setSubmitting(true);
    try {
      const res = await onImportRawText(rawText);
      setResult(res);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="CSV 및 JSON 경매 데이터 임포트"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-950">CSV / JSON 경매 물건 일괄 임포트</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              외부 피드 또는 테스트용 CSV/JSON 데이터를 검증하여 Bid47 목록에 즉시 반영합니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              CSV / JSON 파일 선택
              <input
                type="file"
                accept=".csv,.json,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                setRawText(SAMPLE_CSV);
                setResult(null);
              }}
              className="text-xs font-semibold text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline"
            >
              샘플 CSV 2건 채우기
            </button>
          </div>

          <textarea
            rows={8}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="CSV 헤더(case_number,court_name,category,address,appraisal_price,min_bid_price...) 또는 JSON 배열을 붙여넣으세요."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
          />

          {result && (
            <div
              className={`rounded-lg border p-3 text-xs ${
                result.importedCount > 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              <p className="font-semibold">
                적재 완료: {result.importedCount}건 · 건너뜀: {result.skippedCount}건
              </p>
              {result.errors.length > 0 && (
                <ul className="mt-1 list-disc pl-4 space-y-0.5">
                  {result.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            닫기
          </button>
          <button
            type="button"
            disabled={submitting || !rawText.trim()}
            onClick={handleImport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            {submitting ? '검증 및 적재 중...' : '데이터 검증 및 적재'}
          </button>
        </div>
      </div>
    </div>
  );
};
