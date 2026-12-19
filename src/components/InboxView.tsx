import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  Circle,
  Flame,
  PanelRightClose,
  PanelRightOpen,
  Pin,
  Plus,
  Search,
  Send,
  StickyNote,
  Phone,
  Lock,
} from 'lucide-react';
import type {
  CalendarReminder,
  ChatChannel,
  ChatMessage,
  DialogItem,
  DialogStatus,
  TaskItem,
  WorkspaceUser,
} from '../types';
import { CHANNEL_LABELS, DIALOG_STATUS_LABELS, PRIORITY_LABELS, REMINDER_TYPE_LABELS } from '../types';
import {
  classifyTaskBucket,
  filterAndSortDialogs,
  formatMessageTime,
  formatShortDateRu,
  getInitials,
  getRolePermissions,
  getTaskVisualState,
  isBurningTask,
} from '../utils/crmLogic';
import { Avatar } from './Avatar';

interface InboxViewProps {
  dialogs: DialogItem[];
  messages: ChatMessage[];
  tasks: TaskItem[];
  reminders: CalendarReminder[];
  users: WorkspaceUser[];
  onlineUserIds: string[];
  currentUser: WorkspaceUser;
  selectedDialogId: string | null;
  onSelectDialog: (dialogId: string) => void;
  onSendMessage: (dialogId: string, text: string, isInternalNote: boolean) => Promise<void>;
  onUpdateDialog: (dialogId: string, patch: Partial<DialogItem>) => Promise<void>;
  onToggleTaskDone: (task: TaskItem) => Promise<void>;
  onOpenNewDialog: () => void;
  onOpenNewTask: (dialogId: string) => void;
  onOpenNewReminder: (dialogId: string) => void;
}

const CHANNEL_FILTERS: Array<{ value: ChatChannel | 'all'; label: string }> = [
  { value: 'all', label: 'Все' },
  { value: 'telegram', label: 'Telegram' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'vk', label: 'ВК' },
  { value: 'internal', label: 'Команда' },
];

export function InboxView({
  dialogs,
  messages,
  tasks,
  reminders,
  users,
  onlineUserIds,
  currentUser,
  selectedDialogId,
  onSelectDialog,
  onSendMessage,
  onUpdateDialog,
  onToggleTaskDone,
  onOpenNewDialog,
  onOpenNewTask,
  onOpenNewReminder,
}: InboxViewProps) {
  const perms = getRolePermissions(currentUser.role);
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<ChatChannel | 'all'>('all');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [draft, setDraft] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [sending, setSending] = useState(false);
  const [showInspector, setShowInspector] = useState(true);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteDirty, setNoteDirty] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const onlineSet = useMemo(() => new Set(onlineUserIds), [onlineUserIds]);

  const filteredDialogs = useMemo(
    () =>
      filterAndSortDialogs(dialogs, {
        query: search,
        channel: channelFilter,
        onlyUnread,
      }),
    [dialogs, search, channelFilter, onlyUnread],
  );

  const activeDialog = useMemo(
    () => dialogs.find((d) => d.id === selectedDialogId) ?? filteredDialogs[0] ?? null,
    [dialogs, selectedDialogId, filteredDialogs],
  );

  const activeMessages = useMemo(
    () =>
      activeDialog
        ? messages
            .filter((m) => m.dialogId === activeDialog.id)
            .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        : [],
    [messages, activeDialog],
  );

  const linkedTasks = useMemo(
    () => (activeDialog ? tasks.filter((t) => t.dialogId === activeDialog.id) : []),
    [tasks, activeDialog],
  );

  const linkedReminders = useMemo(
    () =>
      activeDialog
        ? reminders.filter((r) => r.dialogId === activeDialog.id && !r.completed)
        : [],
    [reminders, activeDialog],
  );

  useEffect(() => {
    setNoteDraft(activeDialog?.note ?? '');
    setNoteDirty(false);
  }, [activeDialog?.id, activeDialog?.note]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeDialog?.id, activeMessages.length]);

  const handleSelect = (id: string) => {
    onSelectDialog(id);
    setMobileShowThread(true);
  };

  const handleSend = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!activeDialog || !perms.canSendMessages) return;
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await onSendMessage(activeDialog.id, text, isInternalNote);
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  const handleSaveNote = async () => {
    if (!activeDialog || !perms.canEditDialogs || !noteDirty) return;
    await onUpdateDialog(activeDialog.id, { note: noteDraft.trim() });
    setNoteDirty(false);
  };

  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-white">
      {/* Left pane: Unified dialogs list */}
      <section
        aria-label="Список диалогов"
        className={`flex h-full w-full flex-col border-r border-slate-200 bg-white md:w-[300px] md:shrink-0 lg:w-[320px] ${
          mobileShowThread ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="space-y-3 border-b border-slate-200 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Поиск по диалогам"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск клиента или текста"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 outline-none transition-colors focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand-ring"
              />
            </div>
            {perms.canEditDialogs && (
              <button
                type="button"
                onClick={onOpenNewDialog}
                aria-label="Новый диалог"
                title="Новый диалог"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-brand-soft-border hover:bg-brand-soft hover:text-brand-text"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {CHANNEL_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setChannelFilter(f.value)}
                className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                  channelFilter === f.value
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="tabular-nums">Диалогов: {filteredDialogs.length}</span>
            <button
              type="button"
              onClick={() => setOnlyUnread((v) => !v)}
              className={`font-medium transition-colors ${
                onlyUnread ? 'text-brand' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {onlyUnread ? 'Только непрочитанные ✓' : 'Только непрочитанные'}
            </button>
          </div>
        </div>

        <div className="custom-scroll flex-1 divide-y divide-slate-100 overflow-y-auto">
          {filteredDialogs.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">Диалоги не найдены</p>
              <p className="mt-1 text-xs text-slate-500">
                Попробуйте изменить фильтр или строку поиска.
              </p>
            </div>
          ) : (
            filteredDialogs.map((dialog) => {
              const isSelected = activeDialog?.id === dialog.id;
              const assignee = userMap.get(dialog.assigneeId);
              return (
                <button
                  key={dialog.id}
                  type="button"
                  onClick={() => handleSelect(dialog.id)}
                  className={`flex w-full items-start gap-3 px-3.5 py-3 text-left transition-colors ${
                    isSelected ? 'bg-brand-soft' : 'hover:bg-slate-50'
                  }`}
                >
                  <Avatar
                    name={dialog.contactName}
                    initials={getInitials(dialog.contactName)}
                    color={dialog.channel === 'internal' ? '#0F172A' : '#334155'}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1 truncate text-xs font-semibold text-slate-900">
                        {dialog.pinned && <Pin className="h-3 w-3 shrink-0 text-slate-400" />}
                        <span className="truncate">{dialog.contactName}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400">
                        {formatMessageTime(dialog.lastMessageAt)}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span>{CHANNEL_LABELS[dialog.channel]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{assignee?.name.split(' ')[0] ?? 'Не назначен'}</span>
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-2">
                      <p
                        className={`truncate text-xs ${
                          dialog.unreadCount > 0 ? 'font-medium text-slate-900' : 'text-slate-500'
                        }`}
                      >
                        {dialog.lastMessageText}
                      </p>
                      {dialog.unreadCount > 0 && (
                        <span className="shrink-0 rounded-full bg-brand px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-white">
                          {dialog.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Center pane: Active chat thread */}
      <section
        aria-label="Переписка"
        className={`flex h-full min-w-0 flex-1 flex-col bg-[#F6F7F9] ${
          !mobileShowThread ? 'hidden md:flex' : 'flex'
        }`}
      >
        {!activeDialog ? (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <p className="text-sm font-semibold text-slate-800">Выберите диалог</p>
            <p className="mt-1 text-xs text-slate-500">
              Все каналы клиентов и внутренний чат команды собраны здесь.
            </p>
          </div>
        ) : (
          <>
            {/* Thread header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Назад к списку диалогов"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 md:hidden"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-slate-900">
                    {activeDialog.contactName}
                  </h2>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span>{CHANNEL_LABELS[activeDialog.channel]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{activeDialog.contactSubtitle}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Ответственный за диалог"
                  value={activeDialog.assigneeId}
                  disabled={!perms.canEditDialogs}
                  onChange={(e) => onUpdateDialog(activeDialog.id, { assigneeId: e.target.value })}
                  className="hidden rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-brand disabled:bg-slate-50 disabled:text-slate-500 sm:block"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Статус диалога"
                  value={activeDialog.status}
                  disabled={!perms.canEditDialogs}
                  onChange={(e) =>
                    onUpdateDialog(activeDialog.id, { status: e.target.value as DialogStatus })
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-brand disabled:bg-slate-50 disabled:text-slate-500"
                >
                  {(Object.keys(DIALOG_STATUS_LABELS) as DialogStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {DIALOG_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>

                {perms.canEditDialogs && (
                  <button
                    type="button"
                    onClick={() => onUpdateDialog(activeDialog.id, { pinned: !activeDialog.pinned })}
                    aria-label={activeDialog.pinned ? 'Открепить диалог' : 'Закрепить диалог'}
                    title={activeDialog.pinned ? 'Открепить диалог' : 'Закрепить диалог'}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                      activeDialog.pinned
                        ? 'border-brand-soft-border bg-brand-soft text-brand-text'
                        : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowInspector((v) => !v)}
                  aria-label={showInspector ? 'Скрыть карточку клиента' : 'Показать карточку клиента'}
                  title={showInspector ? 'Скрыть карточку клиента' : 'Показать карточку клиента'}
                  className="hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 lg:inline-flex"
                >
                  {showInspector ? (
                    <PanelRightClose className="h-4 w-4" />
                  ) : (
                    <PanelRightOpen className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Message stream */}
            <div ref={scrollRef} className="custom-scroll flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {activeMessages.map((msg) => {
                const isOwn = msg.senderType === 'admin' && msg.senderId === currentUser.id;
                const isNote = Boolean(msg.isInternalNote);
                const senderUser = userMap.get(msg.senderId);

                if (isNote) {
                  return (
                    <div key={msg.id} className="mx-auto max-w-xl">
                      <div className="rounded-lg border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-950">
                        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-amber-800">
                          <StickyNote className="h-3.5 w-3.5" />
                          <span>Внутренняя заметка</span>
                          <span aria-hidden="true">·</span>
                          <span>{msg.senderName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatMessageTime(msg.createdAt)}</span>
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className={`flex items-end gap-2 ${isOwn ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isOwn && (
                      <Avatar
                        name={msg.senderName}
                        initials={senderUser?.initials ?? getInitials(msg.senderName)}
                        avatarUrl={senderUser?.avatarUrl}
                        color={msg.senderType === 'client' ? '#475569' : senderUser?.color ?? '#DC2626'}
                        size="xs"
                      />
                    )}
                    <div
                      className={`max-w-[78%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[68%] ${
                        isOwn
                          ? 'bg-brand text-white'
                          : 'border border-slate-200 bg-white text-slate-900'
                      }`}
                    >
                      <div
                        className={`mb-0.5 flex items-center gap-1.5 text-[11px] ${
                          isOwn ? 'text-white/80' : 'text-slate-500'
                        }`}
                      >
                        <span className="font-medium">{msg.senderName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatMessageTime(msg.createdAt)}</span>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-[13px]">{msg.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Composer */}
            <div className="border-t border-slate-200 bg-white p-3">
              {!perms.canSendMessages ? (
                <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                  <span>Режим «Только просмотр» — отправка сообщений отключена для вашей ссылки доступа.</span>
                </div>
              ) : (
                <form onSubmit={handleSend} className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                      <button
                        type="button"
                        onClick={() => setIsInternalNote(false)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          !isInternalNote
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Ответ в чат
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsInternalNote(true)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          isInternalNote
                            ? 'bg-amber-100 text-amber-900'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Заметка команде
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenNewTask(activeDialog.id)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Задача
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenNewReminder(activeDialog.id)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        В календарь
                      </button>
                    </div>
                  </div>

                  <div className="flex items-end gap-2">
                    <textarea
                      rows={2}
                      aria-label={isInternalNote ? 'Текст заметки для команды' : 'Текст сообщения'}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSend();
                        }
                      }}
                      placeholder={
                        isInternalNote
                          ? 'Внутренняя заметка для администраторов...'
                          : 'Напишите сообщение (Enter — отправить)...'
                      }
                      className={`flex-1 resize-none rounded-lg border px-3 py-2 text-sm text-slate-900 outline-none transition-colors ${
                        isInternalNote
                          ? 'border-amber-300 bg-amber-50/40 focus:border-amber-500 focus:ring-2 focus:ring-amber-100'
                          : 'border-slate-300 bg-white focus:border-brand focus:ring-2 focus:ring-brand-ring'
                      }`}
                    />
                    <button
                      type="submit"
                      disabled={!draft.trim() || sending}
                      aria-label={isInternalNote ? 'Сохранить заметку' : 'Отправить сообщение'}
                      className={`inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
                        isInternalNote
                          ? 'bg-amber-600 hover:bg-amber-700'
                          : 'bg-brand hover:bg-brand-hover'
                      }`}
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{isInternalNote ? 'Заметить' : 'Отправить'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </>
        )}
      </section>

      {/* Right pane: Context inspector (contact note, linked tasks, calendar reminders) */}
      {activeDialog && showInspector && (
        <aside
          aria-label="Детали диалога и задачи"
          className="custom-scroll hidden h-full w-[290px] shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white lg:flex"
        >
          <div className="border-b border-slate-200 p-4">
            <h3 className="text-xs font-semibold text-slate-900">Карточка контакта</h3>
            <p className="mt-2 text-sm font-semibold text-slate-900">{activeDialog.contactName}</p>
            <p className="text-xs text-slate-500">{activeDialog.contactSubtitle}</p>
            {activeDialog.phone && (
              <div className="mt-2 flex items-center gap-1.5 font-mono text-xs tabular-nums text-slate-700">
                <Phone className="h-3.5 w-3.5 text-slate-400" />
                <span>{activeDialog.phone}</span>
              </div>
            )}

            <div className="mt-3">
              <label htmlFor="contact-note" className="mb-1 block text-[11px] font-medium text-slate-600">
                Постоянная заметка
              </label>
              <textarea
                id="contact-note"
                rows={3}
                disabled={!perms.canEditDialogs}
                value={noteDraft}
                onChange={(e) => {
                  setNoteDraft(e.target.value);
                  setNoteDirty(true);
                }}
                onBlur={() => void handleSaveNote()}
                placeholder="Договорённости, условия доставки..."
                className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs leading-relaxed text-slate-800 outline-none focus:border-brand focus:bg-white disabled:opacity-70"
              />
              {noteDirty && perms.canEditDialogs && (
                <button
                  type="button"
                  onClick={() => void handleSaveNote()}
                  className="mt-1.5 text-[11px] font-semibold text-brand hover:text-brand-text"
                >
                  Сохранить заметку
                </button>
              )}
            </div>
          </div>

          <div className="border-b border-slate-200 p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                Задачи <span className="font-mono font-normal tabular-nums text-slate-400">{linkedTasks.length}</span>
              </h3>
              {perms.canManageTasks && (
                <button
                  type="button"
                  onClick={() => onOpenNewTask(activeDialog.id)}
                  className="text-[11px] font-semibold text-brand hover:text-brand-text"
                >
                  + Назначить
                </button>
              )}
            </div>
            {linkedTasks.length === 0 ? (
              <p className="text-xs text-slate-500">К этому чату ещё не привязаны задачи.</p>
            ) : (
              <div className="space-y-2.5">
                {linkedTasks.map((task) => {
                  const bucket = classifyTaskBucket(task);
                  const visualState = getTaskVisualState(task);
                  const burning = isBurningTask(task);
                  const assignee = userMap.get(task.assigneeId);
                  const cardTone =
                    visualState === 'done'
                      ? 'border-l-emerald-500 bg-emerald-50/60 border-emerald-200/70'
                      : visualState === 'missed'
                        ? 'border-l-red-600 bg-red-50/70 border-red-200/80'
                        : 'border-l-sky-500 bg-sky-50/55 border-sky-200/70';
                  return (
                    <div
                      key={task.id}
                      className={`flex items-start gap-2 rounded-lg border border-l-4 p-2.5 text-xs ${cardTone}`}
                    >
                      <button
                        type="button"
                        disabled={!perms.canManageTasks}
                        onClick={() => void onToggleTaskDone(task)}
                        aria-label={task.status === 'done' ? `Вернуть задачу ${task.title}` : `Выполнить задачу ${task.title}`}
                        className="mt-0.5 shrink-0 text-slate-400 transition-colors hover:text-brand disabled:opacity-50"
                      >
                        {task.status === 'done' ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Circle className={`h-4 w-4 ${visualState === 'missed' ? 'text-red-500' : 'text-sky-600'}`} />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-1">
                          {burning && (
                            <Flame
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-orange-500 text-orange-600"
                              aria-label="Горящая задача"
                            />
                          )}
                          <p
                            className={`font-medium leading-snug ${
                              task.status === 'done' ? 'text-emerald-900/60 line-through' : 'text-slate-900'
                            }`}
                          >
                            {task.title}
                          </p>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                          <span
                            className={`tabular-nums ${
                              bucket === 'overdue'
                                ? 'font-semibold text-red-700'
                                : visualState === 'done'
                                  ? 'text-emerald-700'
                                  : 'text-sky-800'
                            }`}
                          >
                            {formatShortDateRu(task.dueDate)} {task.dueTime}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{PRIORITY_LABELS[task.priority]}</span>
                          {assignee && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{assignee.name.split(' ')[0]}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-b border-slate-200 p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                Календарь <span className="font-mono font-normal tabular-nums text-slate-400">{linkedReminders.length}</span>
              </h3>
              {perms.canManageReminders && (
                <button
                  type="button"
                  onClick={() => onOpenNewReminder(activeDialog.id)}
                  className="text-[11px] font-semibold text-brand hover:text-brand-text"
                >
                  + Событие
                </button>
              )}
            </div>
            {linkedReminders.length === 0 ? (
              <p className="text-xs text-slate-500">Ближайших напоминаний нет.</p>
            ) : (
              <div className="space-y-2.5">
                {linkedReminders.map((rem) => (
                  <div key={rem.id} className="text-xs">
                    <p className="font-medium text-slate-800">{rem.title}</p>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span>{REMINDER_TYPE_LABELS[rem.type]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatShortDateRu(rem.date)}, {rem.time}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-4">
            <h3 className="mb-2.5 text-xs font-semibold text-slate-900">Команда в чате</h3>
            <div className="space-y-2">
              {users.slice(0, 4).map((u) => {
                const isOnline = onlineSet.has(u.id);
                return (
                  <div key={u.id} className="flex items-center gap-2.5">
                    <Avatar
                      name={u.name}
                      initials={u.initials}
                      avatarUrl={u.avatarUrl}
                      color={u.color}
                      size="xs"
                      showPresence
                      isOnline={isOnline}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-slate-800">{u.name}</p>
                      <p className="text-[10px] text-slate-500">
                        {isOnline ? 'Сейчас в сети' : u.title}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
