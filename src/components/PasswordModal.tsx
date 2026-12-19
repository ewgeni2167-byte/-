import { useState, type FormEvent } from 'react';
import { KeyRound, X } from 'lucide-react';
import type { WorkspaceUser } from '../types';
import { Avatar } from './Avatar';

interface PasswordModalProps {
  targetUser: WorkspaceUser;
  onClose: () => void;
  onConfirm: (password: string) => Promise<void>;
}

export function PasswordModal({ targetUser, onClose, onConfirm }: PasswordModalProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Введите пароль администратора.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onConfirm(password);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Неверный пароль.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Пароль для ${targetUser.name}`}
    >
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Вход администратора</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="flex items-center gap-3">
            <Avatar
              name={targetUser.name}
              initials={targetUser.initials}
              avatarUrl={targetUser.avatarUrl}
              color={targetUser.color}
              size="md"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{targetUser.name}</p>
              <p className="truncate text-xs text-slate-500">{targetUser.title}</p>
            </div>
          </div>

          <div>
            <label
              htmlFor="switch-admin-password"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Пароль
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="switch-admin-password"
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

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
            >
              {submitting ? 'Проверяем...' : 'Войти'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
