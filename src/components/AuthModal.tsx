import { LogOut, X } from 'lucide-react';
import React, { useState } from 'react';
import type { UserProfile } from '../types/auction';

interface AuthModalProps {
  isOpen: boolean;
  backendMode: 'supabase' | 'demo';
  user: UserProfile | null;
  onClose: () => void;
  onSignIn: (email: string, password: string) => Promise<{ error: string | null }>;
  onSignUp: (email: string, password: string) => Promise<{ error: string | null; message?: string }>;
  onSignInDemo: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  backendMode,
  user,
  onClose,
  onSignIn,
  onSignUp,
  onSignInDemo,
  onSignOut,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      if (mode === 'login') {
        const res = await onSignIn(email, password);
        if (res.error) setErrorMsg(res.error);
        else onClose();
      } else {
        const res = await onSignUp(email, password);
        if (res.error) setErrorMsg(res.error);
        else if (res.message) setInfoMsg(res.message);
        else onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="계정 및 인증"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-950">
              {user ? '내 계정 정보' : 'Bid47 로그인'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {backendMode === 'supabase' ? 'Supabase Auth 연동 모드' : '로컬 데모 모드 (즉시 체험 지원)'}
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

        <div className="p-5">
          {user ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5">
                <p className="text-slate-500">로그인 계정</p>
                <p className="text-sm font-semibold text-slate-950">{user.email}</p>
                <p className="text-slate-600">
                  인증 방식: {user.mode === 'supabase' ? 'Supabase Auth' : 'Demo Session'}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await onSignOut();
                  onClose();
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                로그아웃
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold ${
                    mode === 'login' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  이메일 로그인
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold ${
                    mode === 'signup' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  회원가입
                </button>
              </div>

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700">
                  이메일
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.kr"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700">
                  비밀번호
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="6자 이상 입력"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              {errorMsg && <p className="text-xs font-medium text-red-600">{errorMsg}</p>}
              {infoMsg && <p className="text-xs font-medium text-emerald-700">{infoMsg}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-slate-950 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {submitting ? '처리 중...' : mode === 'login' ? '로그인' : '이메일로 회원가입'}
              </button>

              {backendMode === 'demo' && (
                <div className="border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={async () => {
                      await onSignInDemo();
                      onClose();
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    데모 투자자 계정으로 즉시 로그인 (analyst@bid47.kr)
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
