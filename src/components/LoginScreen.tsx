import { useState, type FormEvent } from 'react';
import { ArrowRight, KeyRound, Link2, Lock } from 'lucide-react';
import { apiRequest } from '../api';
import type { SessionInfo, UserRole } from '../types';
import { ROLE_LABELS } from '../types';
import { extractInviteToken } from '../utils/crmLogic';
import { Avatar } from './Avatar';

export interface PublicProfileSummary {
  id: string;
  name: string;
  title: string;
  role: UserRole;
  avatarUrl: string | null;
  initials: string;
  color: string;
  hasPassword: boolean;
}

interface LoginScreenProps {
  workspaceName: string;
  brandSubtitle: string;
  profiles: PublicProfileSummary[];
  onAuthenticated: (session: SessionInfo) => void;
  onOpenInviteToken: (token: string) => void;
}

export function LoginScreen({
  workspaceName,
  brandSubtitle,
  profiles,
  onAuthenticated,
  onOpenInviteToken,
}: LoginScreenProps) {
  const [selectedId, setSelectedId] = useState<string>(profiles[0]?.id ?? '');
  const [password, setPassword] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [mode, setMode] = useState<'admin' | 'invite'>('admin');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedProfile = profiles.find((p) => p.id === selectedId) ?? profiles[0] ?? null;

  const handleAdminSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProfile) return;
    if (!password.trim()) {
      setError('Введите пароль администратора.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const session = await apiRequest<SessionInfo>(
        '/api/auth/select-profile',
        {
          method: 'POST',
          body: JSON.stringify({
            userId: selectedProfile.id,
            password,
          }),
        },
        null,
      );
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось войти.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleInviteSubmit = (e: FormEvent) => {
    e.preventDefault();
    const token = extractInviteToken(inviteInput);
    if (!token) {
      setError('Вставьте пригласительную ссылку или код доступа.');
      return;
    }
    setError('');
    onOpenInviteToken(token);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9] px-4 py-10">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-[#0F172A] px-6 py-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xl font-bold tracking-tight">{workspaceName}</span>
            <span className="h-2.5 w-2.5 rounded-full bg-brand" aria-hidden="true" />
          </div>
          <p className="mt-1 text-xs text-slate-300">
            {brandSubtitle || 'Единый чат, задачи и календарь'}
          </p>
        </div>

        <div className="p-6">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('admin');
                setError('');
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === 'admin'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Администратор
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('invite');
                setError('');
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === 'invite'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              По ссылке (без пароля)
            </button>
          </div>

          {mode === 'admin' ? (
            <form onSubmit={handleAdminSubmit} className="space-y-4">
              <div>
                <p className="mb-2 text-xs font-medium text-slate-700">Выберите профиль</p>
                <div className="space-y-1.5">
                  {profiles.map((profile) => {
                    const active = selectedProfile?.id === profile.id;
                    return (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(profile.id);
                          setError('');
                        }}
                        className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-brand bg-brand-soft'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <Avatar
                          name={profile.name}
                          initials={profile.initials}
                          avatarUrl={profile.avatarUrl}
                          color={profile.color}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {profile.name}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {ROLE_LABELS[profile.role]} · {profile.title}
                          </p>
                        </div>
                        <Lock
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active ? 'text-brand' : 'text-slate-400'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-login-password"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Пароль администратора
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="admin-login-password"
                    type="password"
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Введите пароль"
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                  />
                </div>
              </div>

              {error && <p className="text-xs font-medium text-red-700">{error}</p>}

              <button
                type="submit"
                disabled={submitting || !selectedProfile}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
              >
                <span>{submitting ? 'Проверяем пароль...' : 'Войти'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleInviteSubmit} className="space-y-4">
              <p className="text-xs leading-relaxed text-slate-600">
                Сотрудники и наблюдатели входят без пароля — просто вставьте ссылку приглашения
                от администратора или откройте её напрямую в браузере.
              </p>

              <div>
                <label
                  htmlFor="guest-invite-input"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Ссылка или код доступа
                </label>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="guest-invite-input"
                    type="text"
                    autoFocus
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value)}
                    placeholder="https://.../?invite=mgr-shift-741"
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 font-mono text-xs text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                  />
                </div>
              </div>

              {error && <p className="text-xs font-medium text-red-700">{error}</p>}

              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover"
              >
                <span>Перейти по ссылке</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
