import { useEffect, useState, type FormEvent } from 'react';
import {
  Ban,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  Lock,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Shield,
  X,
} from 'lucide-react';
import type {
  AccentColorId,
  InviteLink,
  TaskItem,
  UserRole,
  WorkspaceUser,
} from '../types';
import { ACCENT_PALETTES, ROLE_DESCRIPTIONS, ROLE_LABELS } from '../types';
import {
  buildInviteUrl,
  formatShortDateRu,
  getRolePermissions,
  validateInviteStatus,
} from '../utils/crmLogic';
import { Avatar } from './Avatar';

interface AccessTeamViewProps {
  workspaceName: string;
  brandSubtitle: string;
  accentColor: AccentColorId;
  users: WorkspaceUser[];
  tasks: TaskItem[];
  invites: InviteLink[];
  onlineUserIds: string[];
  currentUser: WorkspaceUser;
  onUpdateSettings: (payload: {
    workspaceName: string;
    brandSubtitle: string;
    accentColor: AccentColorId;
  }) => Promise<void>;
  onChangePassword: (payload: {
    currentPassword: string;
    newPassword: string;
    targetUserId: string;
  }) => Promise<void>;
  onCreateInvite: (payload: {
    label: string;
    role: UserRole;
    pin: string;
    expiresInDays: number | null;
    maxUses: number | null;
  }) => Promise<void>;
  onToggleInviteRevoke: (invite: InviteLink) => Promise<void>;
  onChangeUserRole: (userId: string, role: UserRole) => Promise<void>;
  onUpdateUser: (
    userId: string,
    patch: { name?: string; title?: string; role?: UserRole },
  ) => Promise<void>;
  onPreviewInviteLink: (token: string) => void;
}

export function AccessTeamView({
  workspaceName,
  brandSubtitle,
  accentColor,
  users,
  tasks,
  invites,
  onlineUserIds,
  currentUser,
  onUpdateSettings,
  onChangePassword,
  onCreateInvite,
  onToggleInviteRevoke,
  onChangeUserRole,
  onUpdateUser,
  onPreviewInviteLink,
}: AccessTeamViewProps) {
  const perms = getRolePermissions(currentUser.role);
  const onlineSet = new Set(onlineUserIds);

  // Appearance settings state
  const [nameDraft, setNameDraft] = useState(workspaceName);
  const [subtitleDraft, setSubtitleDraft] = useState(brandSubtitle);
  const [colorDraft, setColorDraft] = useState<AccentColorId>(accentColor);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');
  const [settingsError, setSettingsError] = useState('');

  useEffect(() => {
    setNameDraft(workspaceName);
    setSubtitleDraft(brandSubtitle);
    setColorDraft(accentColor);
  }, [workspaceName, brandSubtitle, accentColor]);

  // Admin password change state
  const adminUsers = users.filter((u) => u.active && u.role === 'admin');
  const [pwTargetId, setPwTargetId] = useState(currentUser.id);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState('');
  const [pwError, setPwError] = useState('');

  // Invite form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [label, setLabel] = useState('');
  const [role, setRole] = useState<UserRole>('manager');
  const [pin, setPin] = useState('');
  const [expiresInDays, setExpiresInDays] = useState<string>('14');
  const [maxUses, setMaxUses] = useState<string>('5');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Team member inline rename/edit state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserTitle, setEditUserTitle] = useState('');
  const [editUserSaving, setEditUserSaving] = useState(false);
  const [editUserError, setEditUserError] = useState('');

  const startEditUser = (user: WorkspaceUser) => {
    setEditingUserId(user.id);
    setEditUserName(user.name);
    setEditUserTitle(user.title);
    setEditUserError('');
  };

  const cancelEditUser = () => {
    setEditingUserId(null);
    setEditUserName('');
    setEditUserTitle('');
    setEditUserError('');
  };

  const handleSaveUserEdit = async (e: FormEvent, userId: string) => {
    e.preventDefault();
    const cleanName = editUserName.trim();
    if (cleanName.length < 2) {
      setEditUserError('Имя должно содержать минимум 2 символа.');
      return;
    }
    setEditUserError('');
    setEditUserSaving(true);
    try {
      await onUpdateUser(userId, {
        name: cleanName,
        title: editUserTitle.trim() || 'Участник команды',
      });
      cancelEditUser();
    } catch (err) {
      setEditUserError(err instanceof Error ? err.message : 'Не удалось сохранить изменения.');
    } finally {
      setEditUserSaving(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) {
      setSettingsError('Название не может быть пустым.');
      return;
    }
    setSettingsError('');
    setSettingsMessage('');
    setSavingSettings(true);
    try {
      await onUpdateSettings({
        workspaceName: nameDraft.trim(),
        brandSubtitle: subtitleDraft.trim(),
        accentColor: colorDraft,
      });
      setSettingsMessage('Оформление сохранено и применено для всех участников.');
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Не удалось сохранить оформление.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSavePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      setPwError('Введите ваш текущий пароль администратора.');
      return;
    }
    if (newPassword.trim().length < 4) {
      setPwError('Новый пароль должен быть минимум 4 символа.');
      return;
    }
    setPwError('');
    setPwMessage('');
    setPwSaving(true);
    try {
      await onChangePassword({
        currentPassword,
        newPassword: newPassword.trim(),
        targetUserId: pwTargetId,
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwMessage('Пароль успешно обновлён.');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Не удалось сменить пароль.');
    } finally {
      setPwSaving(false);
    }
  };

  const handleCopy = async (invite: InviteLink) => {
    const url = buildInviteUrl(origin, invite.token);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(invite.id);
      setTimeout(() => setCopiedId((prev) => (prev === invite.id ? null : prev)), 2000);
    } catch {
      setCopiedId(invite.id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) {
      setError('Укажите название ссылки (например, «Сменный менеджер»).');
      return;
    }
    const cleanPin = role === 'admin' ? pin.trim() : '';
    if (cleanPin && (cleanPin.length < 4 || cleanPin.length > 12)) {
      setError('PIN-код должен быть от 4 до 12 символов.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onCreateInvite({
        label: label.trim(),
        role,
        pin: cleanPin,
        expiresInDays: expiresInDays === 'never' ? null : Number(expiresInDays),
        maxUses: maxUses.trim() ? Number(maxUses) : null,
      });
      setLabel('');
      setPin('');
      setShowCreateForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать ссылку.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="custom-scroll h-full overflow-y-auto bg-[#F6F7F9] px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Доступ, пароли и оформление
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              Администраторы входят по паролю, а менеджеры и наблюдатели переходят по готовой
              ссылке без пароля. Здесь же можно менять название и основной цвет интерфейса.
            </p>
          </div>
          {perms.canManageAccess && (
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-hover"
            >
              <Plus className="h-4 w-4" />
              {showCreateForm ? 'Скрыть форму' : 'Создать ссылку'}
            </button>
          )}
        </div>

        {/* Create invite form */}
        {showCreateForm && perms.canManageAccess && (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-brand-soft-border bg-white p-5"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Link2 className="h-4 w-4 text-brand" />
              <span>Новая ссылка доступа</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="inv-label" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Для кого ссылка
                </label>
                <input
                  id="inv-label"
                  type="text"
                  autoFocus
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Например: Ночной менеджер"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                />
              </div>

              <div>
                <label htmlFor="inv-role" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Вариант доступа
                </label>
                <select
                  id="inv-role"
                  value={role}
                  onChange={(e) => {
                    const next = e.target.value as UserRole;
                    setRole(next);
                    if (next !== 'admin') setPin('');
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                >
                  {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                      {r === 'admin' ? ' (с PIN-кодом)' : ' (без пароля)'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {role === 'admin' ? (
                <div>
                  <label htmlFor="inv-pin" className="mb-1.5 block text-xs font-medium text-slate-700">
                    PIN-код администратора
                  </label>
                  <input
                    id="inv-pin"
                    type="text"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="4–12 символов"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                  />
                </div>
              ) : (
                <div className="flex items-end">
                  <div className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    Вход по ссылке <strong className="font-semibold text-slate-800">без пароля</strong>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="inv-exp" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Срок действия
                </label>
                <select
                  id="inv-exp"
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                >
                  <option value="1">1 день</option>
                  <option value="7">7 дней</option>
                  <option value="14">14 дней</option>
                  <option value="30">30 дней</option>
                  <option value="never">Бессрочно</option>
                </select>
              </div>

              <div>
                <label htmlFor="inv-uses" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Лимит переходов
                </label>
                <input
                  id="inv-uses"
                  type="number"
                  min={1}
                  max={500}
                  value={maxUses}
                  onChange={(e) => setMaxUses(e.target.value)}
                  placeholder="Без лимита"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                />
              </div>
            </div>

            {error && <p className="text-xs font-medium text-red-700">{error}</p>}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                {saving ? 'Создаём...' : 'Сгенерировать ссылку'}
              </button>
            </div>
          </form>
        )}

        {/* Appearance & Branding + Admin Password settings */}
        {perms.canManageAdmins && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Appearance settings */}
            <form
              onSubmit={handleSaveSettings}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Palette className="h-4 w-4 text-brand" />
                  <span>Название и оформление</span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="brand-name-input" className="mb-1.5 block text-xs font-medium text-slate-700">
                      Название системы
                    </label>
                    <input
                      id="brand-name-input"
                      type="text"
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      placeholder="Юнис"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                    />
                  </div>
                  <div>
                    <label htmlFor="brand-sub-input" className="mb-1.5 block text-xs font-medium text-slate-700">
                      Подпись (на входе)
                    </label>
                    <input
                      id="brand-sub-input"
                      type="text"
                      value={subtitleDraft}
                      onChange={(e) => setSubtitleDraft(e.target.value)}
                      placeholder="Команда продаж"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                    />
                  </div>
                </div>

                <div>
                  <span className="mb-2 block text-xs font-medium text-slate-700">
                    Основной цвет интерфейса
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {(Object.keys(ACCENT_PALETTES) as AccentColorId[]).map((id) => {
                      const p = ACCENT_PALETTES[id];
                      const active = colorDraft === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setColorDraft(id)}
                          aria-pressed={active}
                          className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-slate-900 bg-slate-50 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full ring-1 ring-black/10"
                            style={{ backgroundColor: p.brand }}
                            aria-hidden="true"
                          />
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {settingsError && <p className="text-xs font-medium text-red-700">{settingsError}</p>}
                {settingsMessage && <p className="text-xs font-medium text-emerald-700">{settingsMessage}</p>}
              </div>

              <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
                >
                  {savingSettings ? 'Сохраняем...' : 'Сохранить оформление'}
                </button>
              </div>
            </form>

            {/* Admin password settings */}
            <form
              onSubmit={handleSavePassword}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <KeyRound className="h-4 w-4 text-brand" />
                  <span>Пароли администраторов</span>
                </div>

                <div>
                  <label htmlFor="pw-target" className="mb-1.5 block text-xs font-medium text-slate-700">
                    Для какого администратора
                  </label>
                  <select
                    id="pw-target"
                    value={pwTargetId}
                    onChange={(e) => setPwTargetId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                  >
                    {adminUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pw-current" className="mb-1.5 block text-xs font-medium text-slate-700">
                      Ваш текущий пароль
                    </label>
                    <input
                      id="pw-current"
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                    />
                  </div>
                  <div>
                    <label htmlFor="pw-new" className="mb-1.5 block text-xs font-medium text-slate-700">
                      Новый пароль
                    </label>
                    <input
                      id="pw-new"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Минимум 4 символа"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                    />
                  </div>
                </div>

                {pwError && <p className="text-xs font-medium text-red-700">{pwError}</p>}
                {pwMessage && <p className="text-xs font-medium text-emerald-700">{pwMessage}</p>}
              </div>

              <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
                >
                  {pwSaving ? 'Обновляем...' : 'Сменить пароль'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Active invite links */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Ссылки для входа</h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              Всего: {invites.length}
            </span>
          </div>

          {!perms.canManageAccess && (
            <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-5 py-2.5 text-xs text-slate-600">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              <span>Создавать и отзывать ссылки может только администратор.</span>
            </div>
          )}

          <div className="divide-y divide-slate-100">
            {invites.map((invite) => {
              const status = validateInviteStatus(invite);
              const url = buildInviteUrl(origin, invite.token);
              return (
                <div
                  key={invite.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{invite.label}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-xs font-medium text-slate-700">
                        {ROLE_LABELS[invite.role]}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span
                        className={`text-xs font-medium ${
                          status.valid ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {status.valid ? 'Активна' : status.reason === 'revoked' ? 'Отозвана' : 'Неактивна'}
                      </span>
                    </div>

                    <p className="truncate font-mono text-[11px] text-slate-500">{url}</p>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                      <span>
                        Переходов: {invite.usedCount}
                        {invite.maxUses !== null ? ` / ${invite.maxUses}` : ' (без лимита)'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {invite.expiresAt
                          ? `До ${formatShortDateRu(invite.expiresAt.slice(0, 10))}`
                          : 'Бессрочная'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-slate-700">
                        {invite.hasPin ? (
                          <>
                            <Lock className="h-3 w-3" />
                            С PIN-кодом
                          </>
                        ) : (
                          'Без пароля'
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(invite)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      {copiedId === invite.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Скопировано
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Копировать
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onPreviewInviteLink(invite.token)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-brand-soft-border hover:bg-brand-soft hover:text-brand-text"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Проверить вход
                    </button>

                    {perms.canManageAccess && (
                      <button
                        type="button"
                        onClick={() => void onToggleInviteRevoke(invite)}
                        aria-label={invite.revoked ? `Восстановить ссылку ${invite.label}` : `Отозвать ссылку ${invite.label}`}
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          invite.revoked
                            ? 'border-slate-200 text-slate-700 hover:bg-slate-50'
                            : 'border-slate-200 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700'
                        }`}
                      >
                        {invite.revoked ? (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" />
                            Вернуть
                          </>
                        ) : (
                          <>
                            <Ban className="h-3.5 w-3.5" />
                            Отозвать
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Team list */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Участники пространства</h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {users.length} чел. · {onlineUserIds.length} в сети
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {users.map((user) => {
              const openTasks = tasks.filter(
                (t) => t.assigneeId === user.id && t.status !== 'done',
              ).length;
              const isOnline = onlineSet.has(user.id);
              const isEditing = editingUserId === user.id;
              return (
                <div key={user.id} className="px-5 py-3.5">
                  {isEditing ? (
                    <form
                      onSubmit={(e) => void handleSaveUserEdit(e, user.id)}
                      className="space-y-3 rounded-lg border border-brand-soft-border bg-brand-soft/40 p-3.5"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`edit-name-${user.id}`}
                            className="mb-1 block text-[11px] font-medium text-slate-700"
                          >
                            Имя и фамилия
                          </label>
                          <input
                            id={`edit-name-${user.id}`}
                            type="text"
                            autoFocus
                            value={editUserName}
                            onChange={(e) => setEditUserName(e.target.value)}
                            placeholder="Например: Ирина Смирнова"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`edit-title-${user.id}`}
                            className="mb-1 block text-[11px] font-medium text-slate-700"
                          >
                            Должность / подпись
                          </label>
                          <input
                            id={`edit-title-${user.id}`}
                            type="text"
                            value={editUserTitle}
                            onChange={(e) => setEditUserTitle(e.target.value)}
                            placeholder="Например: Руководитель отдела"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                          />
                        </div>
                      </div>
                      {editUserError && (
                        <p className="text-xs font-medium text-red-700">{editUserError}</p>
                      )}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={cancelEditUser}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          Отмена
                        </button>
                        <button
                          type="submit"
                          disabled={editUserSaving}
                          className="inline-flex items-center gap-1 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {editUserSaving ? 'Сохраняем...' : 'Сохранить'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar
                          name={user.name}
                          initials={user.initials}
                          avatarUrl={user.avatarUrl}
                          color={user.color}
                          size="md"
                          showPresence
                          isOnline={isOnline}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
                            {user.id === currentUser.id && (
                              <span className="text-[11px] font-medium text-brand">это вы</span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            {user.title}
                            <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                            <span className="tabular-nums">Задач в работе: {openTasks}</span>
                            <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                            <span>{user.hasPassword ? 'Вход по паролю' : 'По ссылке без пароля'}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {perms.canManageAdmins && (
                          <button
                            type="button"
                            onClick={() => startEditUser(user)}
                            aria-label={`Переименовать ${user.name}`}
                            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-brand-soft-border hover:bg-brand-soft hover:text-brand-text"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Изменить
                          </button>
                        )}
                        <select
                          aria-label={`Роль участника ${user.name}`}
                          disabled={!perms.canManageAdmins}
                          value={user.role}
                          onChange={(e) => void onChangeUserRole(user.id, e.target.value as UserRole)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-brand disabled:bg-slate-50 disabled:text-slate-500"
                        >
                          {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Permission matrix */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3.5">
            <Shield className="h-4 w-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-900">Варианты доступа и права</h2>
          </div>
          <div className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0">
            {(['admin', 'manager', 'viewer'] as UserRole[]).map((r) => (
              <div key={r} className="p-5">
                <h3 className="text-sm font-semibold text-slate-900">{ROLE_LABELS[r]}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {ROLE_DESCRIPTIONS[r]}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
