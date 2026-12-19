import type {
  AlertItem,
  CalendarReminder,
  ChatChannel,
  DialogItem,
  DialogStatus,
  InviteLink,
  TaskItem,
  UserRole,
} from '../types';

export interface RolePermissions {
  canSendMessages: boolean;
  canEditDialogs: boolean;
  canManageTasks: boolean;
  canManageReminders: boolean;
  canManageAccess: boolean;
  canManageAdmins: boolean;
}

export function getRolePermissions(role: UserRole): RolePermissions {
  if (role === 'admin') {
    return {
      canSendMessages: true,
      canEditDialogs: true,
      canManageTasks: true,
      canManageReminders: true,
      canManageAccess: true,
      canManageAdmins: true,
    };
  }
  if (role === 'manager') {
    return {
      canSendMessages: true,
      canEditDialogs: true,
      canManageTasks: true,
      canManageReminders: true,
      canManageAccess: false,
      canManageAdmins: false,
    };
  }
  return {
    canSendMessages: false,
    canEditDialogs: false,
    canManageTasks: false,
    canManageReminders: false,
    canManageAccess: false,
    canManageAdmins: false,
  };
}

export interface DialogFilterOptions {
  query?: string;
  channel?: ChatChannel | 'all';
  status?: DialogStatus | 'all';
  assigneeId?: string | 'all';
  onlyUnread?: boolean;
}

export function filterAndSortDialogs(
  dialogs: DialogItem[],
  options: DialogFilterOptions,
): DialogItem[] {
  const q = (options.query ?? '').trim().toLowerCase();

  return dialogs
    .filter((d) => {
      if (options.channel && options.channel !== 'all' && d.channel !== options.channel) {
        return false;
      }
      if (options.status && options.status !== 'all' && d.status !== options.status) {
        return false;
      }
      if (options.assigneeId && options.assigneeId !== 'all' && d.assigneeId !== options.assigneeId) {
        return false;
      }
      if (options.onlyUnread && d.unreadCount <= 0) {
        return false;
      }
      if (q) {
        const hay = `${d.contactName} ${d.contactSubtitle} ${d.lastMessageText} ${d.note ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime();
    });
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDateTime(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (timeStr || '09:00').split(':').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
}

export type TaskBucket = 'overdue' | 'today' | 'upcoming' | 'done';

export function classifyTaskBucket(task: TaskItem, now: Date = new Date()): TaskBucket {
  if (task.status === 'done') return 'done';
  const todayKey = toDateKey(now);
  const due = parseLocalDateTime(task.dueDate, task.dueTime);

  if (due.getTime() < now.getTime()) {
    return 'overdue';
  }
  if (task.dueDate === todayKey) {
    return 'today';
  }
  return 'upcoming';
}

export type TaskVisualState = 'missed' | 'current' | 'done';

export function getTaskVisualState(task: TaskItem, now: Date = new Date()): TaskVisualState {
  const bucket = classifyTaskBucket(task, now);
  if (bucket === 'done') return 'done';
  if (bucket === 'overdue') return 'missed';
  return 'current';
}

export function isBurningTask(task: TaskItem, now: Date = new Date()): boolean {
  if (task.status === 'done') return false;
  return task.priority === 'high' || classifyTaskBucket(task, now) === 'overdue';
}

export interface TaskCounts {
  all: number;
  mine: number;
  overdue: number;
  today: number;
  upcoming: number;
  done: number;
}

export function computeTaskCounts(
  tasks: TaskItem[],
  currentUserId: string,
  now: Date = new Date(),
): TaskCounts {
  let mine = 0;
  let overdue = 0;
  let today = 0;
  let upcoming = 0;
  let done = 0;

  for (const task of tasks) {
    if (task.status !== 'done' && task.assigneeId === currentUserId) {
      mine += 1;
    }
    const bucket = classifyTaskBucket(task, now);
    if (bucket === 'overdue') overdue += 1;
    else if (bucket === 'today') today += 1;
    else if (bucket === 'upcoming') upcoming += 1;
    else done += 1;
  }

  return {
    all: tasks.length,
    mine,
    overdue,
    today,
    upcoming,
    done,
  };
}

export interface CalendarDayCell {
  dateKey: string;
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

/**
 * Generates a 42-cell (6 rows x 7 cols) Monday-first calendar grid.
 */
export function buildMonthGrid(year: number, monthIndex: number, now: Date = new Date()): CalendarDayCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const startDate = new Date(year, monthIndex, 1 - startOffset);
  const todayKey = toDateKey(now);

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const current = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const key = toDateKey(current);
    const col = i % 7;
    cells.push({
      dateKey: key,
      dayOfMonth: current.getDate(),
      inCurrentMonth: current.getMonth() === monthIndex,
      isToday: key === todayKey,
      isWeekend: col === 5 || col === 6,
    });
  }
  return cells;
}

export function buildAlerts(
  tasks: TaskItem[],
  reminders: CalendarReminder[],
  dialogs: DialogItem[],
  dismissedAlertIds: string[],
  now: Date = new Date(),
): AlertItem[] {
  const dismissed = new Set(dismissedAlertIds);
  const alerts: AlertItem[] = [];
  const nowMs = now.getTime();
  const in24HoursMs = nowMs + 24 * 60 * 60 * 1000;

  for (const task of tasks) {
    if (task.status === 'done') continue;
    const due = parseLocalDateTime(task.dueDate, task.dueTime);
    const dueMs = due.getTime();
    if (dueMs < nowMs) {
      const id = `task-overdue:${task.id}`;
      alerts.push({
        id,
        kind: 'overdue_task',
        title: `Просрочена задача: ${task.title}`,
        subtitle: `Срок был ${formatShortDateRu(task.dueDate)} в ${task.dueTime}`,
        timestamp: due.toISOString(),
        targetSection: 'tasks',
        targetId: task.id,
        severity: 'urgent',
        read: dismissed.has(id),
      });
    } else if (dueMs <= in24HoursMs) {
      const id = `task-soon:${task.id}`;
      alerts.push({
        id,
        kind: 'upcoming_task',
        title: `Скоро срок: ${task.title}`,
        subtitle: `${formatShortDateRu(task.dueDate)} в ${task.dueTime}`,
        timestamp: due.toISOString(),
        targetSection: 'tasks',
        targetId: task.id,
        severity: 'warning',
        read: dismissed.has(id),
      });
    }
  }

  for (const rem of reminders) {
    if (rem.completed) continue;
    const eventTime = parseLocalDateTime(rem.date, rem.time);
    const eventMs = eventTime.getTime();
    const triggerMs = eventMs - Math.max(0, rem.remindMinutesBefore) * 60 * 1000;
    if (eventMs >= nowMs - 2 * 60 * 60 * 1000 && triggerMs <= in24HoursMs) {
      const id = `reminder:${rem.id}`;
      const isPast = eventMs < nowMs;
      alerts.push({
        id,
        kind: 'upcoming_reminder',
        title: isPast ? `Напоминание: ${rem.title}` : `В календаре: ${rem.title}`,
        subtitle: `${formatShortDateRu(rem.date)} в ${rem.time}`,
        timestamp: eventTime.toISOString(),
        targetSection: 'calendar',
        targetId: rem.id,
        severity: isPast ? 'urgent' : 'warning',
        read: dismissed.has(id),
      });
    }
  }

  for (const dialog of dialogs) {
    if (dialog.unreadCount > 0) {
      const id = `dialog-unread:${dialog.id}:${dialog.unreadCount}`;
      alerts.push({
        id,
        kind: 'unread_dialog',
        title: `${dialog.contactName} (${dialog.unreadCount})`,
        subtitle: dialog.lastMessageText,
        timestamp: dialog.lastMessageAt,
        targetSection: 'inbox',
        targetId: dialog.id,
        severity: 'info',
        read: dismissed.has(id),
      });
    }
  }

  const severityOrder: Record<AlertItem['severity'], number> = {
    urgent: 0,
    warning: 1,
    info: 2,
  };

  return alerts.sort((a, b) => {
    if (a.read !== b.read) return a.read ? 1 : -1;
    if (severityOrder[a.severity] !== severityOrder[b.severity]) {
      return severityOrder[a.severity] - severityOrder[b.severity];
    }
    return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
  });
}

export type InviteValidationReason =
  | 'ok'
  | 'not_found'
  | 'revoked'
  | 'expired'
  | 'limit_reached';

export function validateInviteStatus(
  invite: InviteLink | null | undefined,
  now: Date = new Date(),
): { valid: boolean; reason: InviteValidationReason; message: string } {
  if (!invite) {
    return {
      valid: false,
      reason: 'not_found',
      message: 'Ссылка не найдена или была удалена администратором.',
    };
  }
  if (invite.revoked) {
    return {
      valid: false,
      reason: 'revoked',
      message: 'Доступ по этой ссылке был отозван.',
    };
  }
  if (invite.expiresAt && new Date(invite.expiresAt).getTime() < now.getTime()) {
    return {
      valid: false,
      reason: 'expired',
      message: 'Срок действия этой ссылки истёк.',
    };
  }
  if (invite.maxUses !== null && invite.usedCount >= invite.maxUses) {
    return {
      valid: false,
      reason: 'limit_reached',
      message: 'Лимит переходов по этой ссылке исчерпан.',
    };
  }
  return {
    valid: true,
    reason: 'ok',
    message: 'Ссылка активна.',
  };
}

export function buildInviteUrl(origin: string, token: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?invite=${encodeURIComponent(token)}`;
}

const MONTHS_SHORT_RU = [
  'янв', 'фев', 'мар', 'апр', 'мая', 'июн',
  'июл', 'авг', 'сен', 'окт', 'ноя', 'дек',
];

export const MONTHS_FULL_RU = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];

export const WEEKDAYS_SHORT_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function formatShortDateRu(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [, month, day] = parts;
  return `${day} ${MONTHS_SHORT_RU[(month - 1) % 12] ?? ''}`;
}

export function formatMessageTime(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const sameDay = toDateKey(d) === toDateKey(now);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (sameDay) return `${hh}:${mm}`;
  const datePart = formatShortDateRu(toDateKey(d));
  return `${datePart}, ${hh}:${mm}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function formatIcsDateTimeLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}00`;
}

export function generateIcsEvent(input: {
  id: string;
  title: string;
  description: string;
  date: string;
  time: string;
  durationMinutes?: number;
  remindMinutesBefore?: number;
}): string {
  const start = parseLocalDateTime(input.date, input.time);
  const end = new Date(start.getTime() + (input.durationMinutes ?? 30) * 60 * 1000);
  const alarmMinutes = Math.max(5, input.remindMinutesBefore ?? 15);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UNIS CRM//Calendar//RU',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${input.id}@unis.local`,
    `DTSTAMP:${formatIcsDateTimeLocal(new Date())}`,
    `DTSTART:${formatIcsDateTimeLocal(start)}`,
    `DTEND:${formatIcsDateTimeLocal(end)}`,
    `SUMMARY:${escapeIcsText(input.title)}`,
    `DESCRIPTION:${escapeIcsText(input.description)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(input.title)}`,
    `TRIGGER:-PT${alarmMinutes}M`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.join('\r\n');
}

export function extractInviteToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    const param = url.searchParams.get('invite');
    if (param) return param.trim();
  } catch {
    // plain token or partial query
  }
  const match = trimmed.match(/[?&]invite=([^&\s]+)/);
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]).trim();
    } catch {
      return match[1].trim();
    }
  }
  return trimmed;
}

export function requiresAdminPassword(role: string): boolean {
  return role === 'admin';
}

export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'У';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}
