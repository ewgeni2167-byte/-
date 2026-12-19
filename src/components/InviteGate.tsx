import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, KeyRound, Lock, ShieldCheck, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../api';
import type { AccentColorId, SessionInfo, UserRole } from '../types';
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '../types';
import { formatShortDateRu } from '../utils/crmLogic';

interface InviteGateProps {
  token: string;
  onThemeSync?: (settings: { workspaceName: string; brandSubtitle: string; accentColor: AccentColorId }) => void;
  onJoined: (session: SessionInfo) => void;
  onCancel: () => void;
}

interface CheckedInvite {
  id: string;
  label: string;
  role: UserRole;
  hasPin: boolean;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
}

export function InviteGate({ token, onThemeSync, onJoined, onCancel }: InviteGateProps) {
  const [loading, setLoading] = useState(true);
  const [workspaceName, setWorkspaceName] = useState('Юнис');
  const [invite, setInvite] = useState<CheckedInvite | null>(null);
  const [invalidMessage, setInvalidMessage] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setInvalidMessage('');
    apiRequest<{
      valid: boolean;
      workspaceName: string;
      brandSubtitle?: string;
      accentColor?: AccentColorId;
      invite: CheckedInvite;
    }>(
      `/api/invites/check/${encodeURIComponent(token)}`,
      {},
      null,
    )
      .then((res) => {
        if (!active) return;
        setWorkspaceName(res.workspaceName);
        if (res.accentColor && onThemeSync) {
          onThemeSync({
            workspaceName: res.workspaceName,
            brandSubtitle: res.brandSubtitle ?? 'Команда продаж',
            accentColor: res.accentColor,
          });
        }
        setInvite(res.invite);
      })
      .catch((err) => {
        if (!active) return;
        setInvalidMessage(err instanceof Error ? err.message : 'Ссылка недействительна.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, onThemeSync]);

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Введите ваше имя (минимум 2 символа).');
      return;
    }
    if (invite?.hasPin && !pin.trim()) {
      setError('Для этой ссылки требуется код доступа (PIN).');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const session = await apiRequest<SessionInfo>(
        '/api/invites/join',
        {
          method: 'POST',
          body: JSON.stringify({
            token,
            name: name.trim(),
            pin: pin.trim(),
          }),
        },
        null,
      );
      onJoined(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось войти по ссылке.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9] px-4 py-10">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-[#0F172A] px-6 py-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <span className="text-lg font-bold tracking-tight">{workspaceName}</span>
            <span className="h-2.5 w-2.5 rounded-full bg-brand" aria-hidden="true" />
          </div>
          <p className="mt-1 text-xs text-slate-300">
            Вход в рабочее пространство по пригласительной ссылке
          </p>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="space-y-3 py-6">
              <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
              <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
              <div className="h-10 w-full animate-pulse rounded bg-slate-100" />
            </div>
          ) : invalidMessage || !invite ? (
            <div className="space-y-4 py-2">
              <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50/70 p-4">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h1 className="text-sm font-semibold text-red-900">Ссылка недоступна</h1>
                  <p className="mt-1 text-xs leading-relaxed text-red-700">
                    {invalidMessage || 'Проверьте адрес или запросите новую ссылку у администратора.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Вернуться ко входу
              </button>
            </div>
          ) : (
            <form onSubmit={handleJoin} className="space-y-4">
              <div>
                <h1 className="text-base font-semibold text-slate-900">{workspaceName}</h1>
                <p className="mt-1 text-xs text-slate-500">{invite.label}</p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-brand" />
                  <span>Уровень доступа: {ROLE_LABELS[invite.role]}</span>
                </div>
                <p className="mt-1 leading-relaxed text-slate-600">
                  {ROLE_DESCRIPTIONS[invite.role]}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] tabular-nums text-slate-500">
                  <span>
                    Переходов: {invite.usedCount}
                    {invite.maxUses !== null ? ` / ${invite.maxUses}` : ''}
                  </span>
                  {invite.expiresAt && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>До {formatShortDateRu(invite.expiresAt.slice(0, 10))}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-slate-700">
                    {invite.hasPin ? (
                      <>
                        <Lock className="h-3 w-3" />
                        Защищена PIN-кодом
                      </>
                    ) : (
                      'Вход без пароля'
                    )}
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="invite-name" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Ваше имя
                </label>
                <input
                  id="invite-name"
                  type="text"
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Например: Наталья Орлова"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                />
              </div>

              {invite.hasPin && (
                <div>
                  <label htmlFor="invite-pin" className="mb-1.5 block text-xs font-medium text-slate-700">
                    Код доступа (PIN)
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="invite-pin"
                      type="password"
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="Введите PIN-код"
                      className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 font-mono text-sm tracking-widest text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                    />
                  </div>
                </div>
              )}

              {error && <p className="text-xs font-medium text-red-700">{error}</p>}

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
                >
                  {submitting ? 'Выполняем вход...' : 'Войти по ссылке'}
                </button>
                <button
                  type="button"
                  onClick={onCancel}
                  className="w-full rounded-lg px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  Отмена — вернуться ко входу
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
