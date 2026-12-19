export type UserRole = 'admin' | 'manager' | 'viewer';

export type AccentColorId = 'red' | 'crimson' | 'slate' | 'blue' | 'emerald';

export type ChatChannel = 'telegram' | 'whatsapp' | 'vk' | 'internal';

export type DialogStatus = 'open' | 'waiting' | 'closed';

export type TaskPriority = 'high' | 'medium' | 'low';

export type TaskStatus = 'todo' | 'in_progress' | 'done';

export type ReminderType = 'call' | 'meeting' | 'deadline' | 'followup';

export type NavSection = 'inbox' | 'tasks' | 'calendar' | 'access';

export interface AccentPalette {
  id: AccentColorId;
  label: string;
  brand: string;
  hover: string;
  soft: string;
  softBorder: string;
  text: string;
  muted: string;
  ring: string;
}

export const ACCENT_PALETTES: Record<AccentColorId, AccentPalette> = {
  red: {
    id: 'red',
    label: 'Красный',
    brand: '#DC2626',
    hover: '#B91C1C',
    soft: '#FEF2F2',
    softBorder: '#FECACA',
    text: '#991B1B',
    muted: '#FEE2E2',
    ring: 'rgba(220, 38, 38, 0.16)',
  },
  crimson: {
    id: 'crimson',
    label: 'Бордовый',
    brand: '#9F1239',
    hover: '#881337',
    soft: '#FFF1F2',
    softBorder: '#FECDD3',
    text: '#881337',
    muted: '#FFE4E6',
    ring: 'rgba(159, 18, 57, 0.16)',
  },
  slate: {
    id: 'slate',
    label: 'Графит',
    brand: '#1E293B',
    hover: '#0F172A',
    soft: '#F1F5F9',
    softBorder: '#CBD5E1',
    text: '#0F172A',
    muted: '#E2E8F0',
    ring: 'rgba(30, 41, 59, 0.16)',
  },
  blue: {
    id: 'blue',
    label: 'Синий',
    brand: '#2563EB',
    hover: '#1D4ED8',
    soft: '#EFF6FF',
    softBorder: '#BFDBFE',
    text: '#1E40AF',
    muted: '#DBEAFE',
    ring: 'rgba(37, 99, 235, 0.16)',
  },
  emerald: {
    id: 'emerald',
    label: 'Изумрудный',
    brand: '#059669',
    hover: '#047857',
    soft: '#ECFDF5',
    softBorder: '#A7F3D0',
    text: '#065F46',
    muted: '#D1FAE5',
    ring: 'rgba(5, 150, 105, 0.16)',
  },
};

export interface WorkspaceUser {
  id: string;
  name: string;
  title: string;
  role: UserRole;
  avatarUrl: string | null;
  initials: string;
  color: string;
  email: string;
  joinedViaInviteId: string | null;
  hasPassword: boolean;
  active: boolean;
}

export interface DialogItem {
  id: string;
  contactName: string;
  contactSubtitle: string;
  channel: ChatChannel;
  status: DialogStatus;
  assigneeId: string;
  unreadCount: number;
  pinned: boolean;
  lastMessageText: string;
  lastMessageAt: string;
  phone?: string;
  note?: string;
}

export interface ChatMessage {
  id: string;
  dialogId: string;
  senderType: 'client' | 'admin' | 'system';
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
  isInternalNote?: boolean;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string;
  creatorId: string;
  dialogId: string | null;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:mm
  remindMinutesBefore: number;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarReminder {
  id: string;
  title: string;
  description: string;
  type: ReminderType;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  assigneeId: string;
  dialogId: string | null;
  remindMinutesBefore: number;
  completed: boolean;
  createdAt: string;
}

export interface InviteLink {
  id: string;
  token: string;
  label: string;
  role: UserRole;
  hasPin: boolean;
  expiresAt: string | null; // ISO string or null
  maxUses: number | null;
  usedCount: number;
  revoked: boolean;
  createdById: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface WorkspaceState {
  workspaceName: string;
  brandSubtitle: string;
  accentColor: AccentColorId;
  users: WorkspaceUser[];
  dialogs: DialogItem[];
  messages: ChatMessage[];
  tasks: TaskItem[];
  reminders: CalendarReminder[];
  invites: InviteLink[];
  dismissedAlertIds: string[];
  onlineUserIds: string[];
}

export interface SessionInfo {
  sessionToken: string;
  user: WorkspaceUser;
  joinedViaInvite: {
    id: string;
    label: string;
    role: UserRole;
  } | null;
}

export interface AlertItem {
  id: string;
  kind: 'overdue_task' | 'upcoming_task' | 'upcoming_reminder' | 'unread_dialog';
  title: string;
  subtitle: string;
  timestamp: string;
  targetSection: NavSection;
  targetId: string;
  severity: 'urgent' | 'warning' | 'info';
  read: boolean;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Администратор',
  manager: 'Менеджер',
  viewer: 'Только просмотр',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: 'Полный доступ по паролю: переписка, задачи, календарь, оформление, участники и ссылки доступа.',
  manager: 'Вход по ссылке без пароля: ответы клиентам, задачи и события в календаре.',
  viewer: 'Вход по ссылке без пароля: чтение чатов, задач и календаря без редактирования.',
};

export const CHANNEL_LABELS: Record<ChatChannel, string> = {
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  vk: 'ВКонтакте',
  internal: 'Внутренний',
};

export const DIALOG_STATUS_LABELS: Record<DialogStatus, string> = {
  open: 'В работе',
  waiting: 'Ожидает ответа',
  closed: 'Закрыт',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'Новая',
  in_progress: 'В работе',
  done: 'Готово',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: 'Высокий',
  medium: 'Средний',
  low: 'Низкий',
};

export const REMINDER_TYPE_LABELS: Record<ReminderType, string> = {
  call: 'Звонок',
  meeting: 'Встреча',
  deadline: 'Дедлайн',
  followup: 'Напоминание',
};
