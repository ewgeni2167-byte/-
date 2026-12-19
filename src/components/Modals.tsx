import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type {
  ChatChannel,
  DialogItem,
  ReminderType,
  TaskPriority,
  WorkspaceUser,
} from '../types';
import { CHANNEL_LABELS, PRIORITY_LABELS, REMINDER_TYPE_LABELS } from '../types';
import { toDateKey } from '../utils/crmLogic';

interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ModalShell({ title, onClose, children }: ModalShellProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

interface NewTaskModalProps {
  users: WorkspaceUser[];
  dialogs: DialogItem[];
  currentUserId: string;
  defaultDialogId?: string | null;
  defaultDate?: string;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    description: string;
    assigneeId: string;
    priority: TaskPriority;
    dialogId: string | null;
    dueDate: string;
    dueTime: string;
    remindMinutesBefore: number;
  }) => Promise<void>;
}

export function NewTaskModal({
  users,
  dialogs,
  currentUserId,
  defaultDialogId = null,
  defaultDate,
  onClose,
  onSubmit,
}: NewTaskModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeId, setAssigneeId] = useState(currentUserId);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dialogId, setDialogId] = useState<string>(defaultDialogId ?? '');
  const [dueDate, setDueDate] = useState(defaultDate || toDateKey(new Date()));
  const [dueTime, setDueTime] = useState('18:00');
  const [remindMinutesBefore, setRemindMinutesBefore] = useState(30);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Укажите название задачи.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim(),
        assigneeId,
        priority,
        dialogId: dialogId || null,
        dueDate,
        dueTime,
        remindMinutesBefore,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать задачу.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title="Новая задача" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="task-title" className="mb-1.5 block text-xs font-medium text-slate-700">
            Название задачи
          </label>
          <input
            id="task-title"
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Например: перезвонить клиенту и уточнить время доставки"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand-ring"
          />
        </div>

        <div>
          <label htmlFor="task-desc" className="mb-1.5 block text-xs font-medium text-slate-700">
            Комментарий
          </label>
          <textarea
            id="task-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Детали для исполнителя"
            className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand-ring"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="task-assignee" className="mb-1.5 block text-xs font-medium text-slate-700">
              Ответственный
            </label>
            <select
              id="task-assignee"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="task-priority" className="mb-1.5 block text-xs font-medium text-slate-700">
              Приоритет
            </label>
            <select
              id="task-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            >
              {(Object.keys(PRIORITY_LABELS) as TaskPriority[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                  {p === 'high' ? ' (горящая)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="task-date" className="mb-1.5 block text-xs font-medium text-slate-700">
              Дата срока
            </label>
            <input
              id="task-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            />
          </div>
          <div>
            <label htmlFor="task-time" className="mb-1.5 block text-xs font-medium text-slate-700">
              Время
            </label>
            <input
              id="task-time"
              type="time"
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            />
          </div>
          <div>
            <label htmlFor="task-remind" className="mb-1.5 block text-xs font-medium text-slate-700">
              Оповестить за
            </label>
            <select
              id="task-remind"
              value={remindMinutesBefore}
              onChange={(e) => setRemindMinutesBefore(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            >
              <option value={15}>15 мин</option>
              <option value={30}>30 мин</option>
              <option value={60}>1 час</option>
              <option value={180}>3 часа</option>
              <option value={1440}>За сутки</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="task-dialog" className="mb-1.5 block text-xs font-medium text-slate-700">
            Привязать к диалогу
          </label>
          <select
            id="task-dialog"
            value={dialogId}
            onChange={(e) => setDialogId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
          >
            <option value="">Без привязки к чату</option>
            {dialogs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.contactName} — {CHANNEL_LABELS[d.channel]}
              </option>
            ))}
          </select>
        </div>

        {error && <p className="text-xs font-medium text-red-600">{error}</p>}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
          >
            {saving ? 'Сохраняем...' : 'Назначить задачу'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface NewReminderModalProps {
  users: WorkspaceUser[];
  dialogs: DialogItem[];
  currentUserId: string;
  defaultDate?: string;
  defaultDialogId?: string | null;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    description: string;
    type: ReminderType;
    date: string;
    time: string;
    assigneeId: string;
    dialogId: string | null;
    remindMinutesBefore: number;
  }) => Promise<void>;
}

export function NewReminderModal({
  users,
  dialogs,
  currentUserId,
  defaultDate,
  defaultDialogId = null,
  onClose,
  onSubmit,
}: NewReminderModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<ReminderType>('call');
  const [date, setDate] = useState(defaultDate || toDateKey(new Date()));
  const [time, setTime] = useState('15:00');
  const [assigneeId, setAssigneeId] = useState(currentUserId);
  const [dialogId, setDialogId] = useState<string>(defaultDialogId ?? '');
  const [remindMinutesBefore, setRemindMinutesBefore] = useState(15);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Укажите название события.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim(),
        type,
        date,
        time,
        assigneeId,
        dialogId: dialogId || null,
        remindMinutesBefore,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать событие.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title="Новое уведомление в календаре" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="rem-title" className="mb-1.5 block text-xs font-medium text-slate-700">
            Название события
          </label>
          <input
            id="rem-title"
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Например: созвон по согласованию счёта"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="rem-type" className="mb-1.5 block text-xs font-medium text-slate-700">
              Тип события
            </label>
            <select
              id="rem-type"
              value={type}
              onChange={(e) => setType(e.target.value as ReminderType)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            >
              {(Object.keys(REMINDER_TYPE_LABELS) as ReminderType[]).map((t) => (
                <option key={t} value={t}>
                  {REMINDER_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="rem-assignee" className="mb-1.5 block text-xs font-medium text-slate-700">
              Кому напомнить
            </label>
            <select
              id="rem-assignee"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="rem-date" className="mb-1.5 block text-xs font-medium text-slate-700">
              Дата
            </label>
            <input
              id="rem-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            />
          </div>
          <div>
            <label htmlFor="rem-time" className="mb-1.5 block text-xs font-medium text-slate-700">
              Время
            </label>
            <input
              id="rem-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            />
          </div>
          <div>
            <label htmlFor="rem-before" className="mb-1.5 block text-xs font-medium text-slate-700">
              Оповестить за
            </label>
            <select
              id="rem-before"
              value={remindMinutesBefore}
              onChange={(e) => setRemindMinutesBefore(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            >
              <option value={5}>5 мин</option>
              <option value={15}>15 мин</option>
              <option value={30}>30 мин</option>
              <option value={60}>1 час</option>
              <option value={1440}>За сутки</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="rem-desc" className="mb-1.5 block text-xs font-medium text-slate-700">
            Описание
          </label>
          <textarea
            id="rem-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Краткая повестка или номер заказа"
            className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
          />
        </div>

        <div>
          <label htmlFor="rem-dialog" className="mb-1.5 block text-xs font-medium text-slate-700">
            Связанный диалог
          </label>
          <select
            id="rem-dialog"
            value={dialogId}
            onChange={(e) => setDialogId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
          >
            <option value="">Без привязки к чату</option>
            {dialogs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.contactName}
              </option>
            ))}
          </select>
        </div>

        {error && <p className="text-xs font-medium text-red-600">{error}</p>}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
          >
            {saving ? 'Сохраняем...' : 'Добавить в календарь'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface NewDialogModalProps {
  users: WorkspaceUser[];
  currentUserId: string;
  onClose: () => void;
  onSubmit: (payload: {
    contactName: string;
    contactSubtitle: string;
    channel: ChatChannel;
    assigneeId: string;
    phone: string;
    initialMessage: string;
  }) => Promise<void>;
}

export function NewDialogModal({
  users,
  currentUserId,
  onClose,
  onSubmit,
}: NewDialogModalProps) {
  const [contactName, setContactName] = useState('');
  const [contactSubtitle, setContactSubtitle] = useState('');
  const [channel, setChannel] = useState<ChatChannel>('telegram');
  const [assigneeId, setAssigneeId] = useState(currentUserId);
  const [phone, setPhone] = useState('');
  const [initialMessage, setInitialMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!contactName.trim()) {
      setError('Введите имя клиента или название чата.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSubmit({
        contactName: contactName.trim(),
        contactSubtitle: contactSubtitle.trim(),
        channel,
        assigneeId,
        phone: phone.trim(),
        initialMessage: initialMessage.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать диалог.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title="Новый диалог" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="dlg-name" className="mb-1.5 block text-xs font-medium text-slate-700">
              Имя клиента / название
            </label>
            <input
              id="dlg-name"
              type="text"
              autoFocus
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Анна Кузнецова"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            />
          </div>
          <div>
            <label htmlFor="dlg-sub" className="mb-1.5 block text-xs font-medium text-slate-700">
              Компания или тема
            </label>
            <input
              id="dlg-sub"
              type="text"
              value={contactSubtitle}
              onChange={(e) => setContactSubtitle(e.target.value)}
              placeholder="Заказ №425"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="dlg-channel" className="mb-1.5 block text-xs font-medium text-slate-700">
              Канал
            </label>
            <select
              id="dlg-channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value as ChatChannel)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            >
              {(Object.keys(CHANNEL_LABELS) as ChatChannel[]).map((ch) => (
                <option key={ch} value={ch}>
                  {CHANNEL_LABELS[ch]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dlg-assignee" className="mb-1.5 block text-xs font-medium text-slate-700">
              Ответственный
            </label>
            <select
              id="dlg-assignee"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="dlg-phone" className="mb-1.5 block text-xs font-medium text-slate-700">
            Телефон (необязательно)
          </label>
          <input
            id="dlg-phone"
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+7 (900) 000-00-00"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
          />
        </div>

        <div>
          <label htmlFor="dlg-msg" className="mb-1.5 block text-xs font-medium text-slate-700">
            Первое сообщение
          </label>
          <textarea
            id="dlg-msg"
            rows={2}
            value={initialMessage}
            onChange={(e) => setInitialMessage(e.target.value)}
            placeholder="Добрый день! Готовы помочь с заказом."
            className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
          />
        </div>

        {error && <p className="text-xs font-medium text-red-600">{error}</p>}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
          >
            {saving ? 'Создаём...' : 'Создать диалог'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
