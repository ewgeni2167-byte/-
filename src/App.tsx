import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  Inbox,
  KeyRound,
  LogOut,
  Menu,
  Plus,
  X,
} from 'lucide-react';
import { apiRequest, getStoredSessionToken, setStoredSessionToken } from './api';
import { AccessTeamView } from './components/AccessTeamView';
import { AlertsPopover } from './components/AlertsPopover';
import { Avatar } from './components/Avatar';
import { CalendarView } from './components/CalendarView';
import { InboxView } from './components/InboxView';
import { InviteGate } from './components/InviteGate';
import { LoginScreen, type PublicProfileSummary } from './components/LoginScreen';
import { NewDialogModal, NewReminderModal, NewTaskModal } from './components/Modals';
import { PasswordModal } from './components/PasswordModal';
import { TasksView } from './components/TasksView';
import type {
  AccentColorId,
  AlertItem,
  CalendarReminder,
  ChatChannel,
  ChatMessage,
  DialogItem,
  InviteLink,
  NavSection,
  ReminderType,
  SessionInfo,
  TaskItem,
  TaskPriority,
  UserRole,
  WorkspaceState,
  WorkspaceUser,
} from './types';
import { ACCENT_PALETTES, ROLE_LABELS } from './types';
import { buildAlerts, classifyTaskBucket, getRolePermissions } from './utils/crmLogic';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'error' | 'success';
}

const SECTION_TITLES: Record<NavSection, string> = {
  inbox: 'Единый чат',
  tasks: 'Задачи',
  calendar: 'Календарь и оповещения',
  access: 'Доступ и оформление',
};

function applyAccentTheme(colorId: AccentColorId) {
  const palette = ACCENT_PALETTES[colorId] ?? ACCENT_PALETTES.red;
  const root = document.documentElement;
  root.style.setProperty('--brand', palette.brand);
  root.style.setProperty('--brand-hover', palette.hover);
  root.style.setProperty('--brand-soft', palette.soft);
  root.style.setProperty('--brand-soft-border', palette.softBorder);
  root.style.setProperty('--brand-text', palette.text);
  root.style.setProperty('--brand-muted', palette.muted);
  root.style.setProperty('--brand-ring', palette.ring);
}

function readInviteTokenFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('invite');
    return token && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [inviteToken, setInviteToken] = useState<string | null>(() => readInviteTokenFromUrl());
  const [publicInfo, setPublicInfo] = useState<{
    workspaceName: string;
    brandSubtitle: string;
    accentColor: AccentColorId;
    profiles: PublicProfileSummary[];
  } | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeSection, setActiveSection] = useState<NavSection>('inbox');
  const [selectedDialogId, setSelectedDialogId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [pendingSwitchUser, setPendingSwitchUser] = useState<WorkspaceUser | null>(null);

  const [newTaskModal, setNewTaskModal] = useState<{ open: boolean; dialogId: string | null; date?: string }>({
    open: false,
    dialogId: null,
  });
  const [newReminderModal, setNewReminderModal] = useState<{ open: boolean; dialogId: string | null; date?: string }>({
    open: false,
    dialogId: null,
  });
  const [newDialogModalOpen, setNewDialogModalOpen] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastSeq = useRef(0);
  const alertsRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const currentUserIdRef = useRef<string | null>(null);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    toastSeq.current += 1;
    const id = toastSeq.current;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const syncThemeAndTitle = useCallback(
    (name: string, accent: AccentColorId) => {
      applyAccentTheme(accent);
      document.title = `${name} — Единый чат и задачи`;
    },
    [],
  );

  const loadWorkspace = useCallback(
    async (token: string) => {
      const state = await apiRequest<WorkspaceState>('/api/workspace', {}, token);
      setWorkspace(state);
      syncThemeAndTitle(state.workspaceName, state.accentColor);
      setSelectedDialogId((prev) => prev ?? state.dialogs[0]?.id ?? null);
    },
    [syncThemeAndTitle],
  );

  const fetchPublicProfiles = useCallback(async () => {
    const data = await apiRequest<{
      workspaceName: string;
      brandSubtitle: string;
      accentColor: AccentColorId;
      profiles: PublicProfileSummary[];
    }>('/api/public/profiles', {}, null);
    setPublicInfo(data);
    syncThemeAndTitle(data.workspaceName, data.accentColor);
    return data;
  }, [syncThemeAndTitle]);

  const bootstrapSession = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const existingToken = getStoredSessionToken();
      if (existingToken) {
        try {
          const me = await apiRequest<SessionInfo>('/api/auth/me', {}, existingToken);
          setSession(me);
          currentUserIdRef.current = me.user.id;
          await loadWorkspace(me.sessionToken);
          return;
        } catch {
          setStoredSessionToken(null);
        }
      }
      await fetchPublicProfiles();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Не удалось загрузить рабочее пространство.');
    } finally {
      setLoading(false);
    }
  }, [loadWorkspace, fetchPublicProfiles]);

  useEffect(() => {
    if (!inviteToken) {
      void bootstrapSession();
    } else {
      setLoading(false);
    }
  }, [inviteToken, bootstrapSession]);

  // Close popovers on outside click
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, []);

  // Real-time WebSocket connection with automatic reconnect and idempotent updates
  useEffect(() => {
    const token = session?.sessionToken;
    if (!token || inviteToken) return;

    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`);
      wsRef.current = ws;

      ws.onmessage = (evt) => {
        try {
          const { event, payload } = JSON.parse(evt.data);
          if (event === 'settings:updated') {
            const s = payload as {
              workspaceName: string;
              brandSubtitle: string;
              accentColor: AccentColorId;
            };
            syncThemeAndTitle(s.workspaceName, s.accentColor);
            setWorkspace((prev) =>
              prev
                ? {
                    ...prev,
                    workspaceName: s.workspaceName,
                    brandSubtitle: s.brandSubtitle,
                    accentColor: s.accentColor,
                  }
                : prev,
            );
            return;
          }

          setWorkspace((prev) => {
            if (!prev) return prev;
            switch (event) {
              case 'presence:update':
                return { ...prev, onlineUserIds: payload.onlineUserIds ?? [] };
              case 'dialog:created':
                if (prev.dialogs.some((d) => d.id === payload.id)) return prev;
                return { ...prev, dialogs: [payload as DialogItem, ...prev.dialogs] };
              case 'dialog:updated':
                return {
                  ...prev,
                  dialogs: prev.dialogs.map((d) => (d.id === payload.id ? (payload as DialogItem) : d)),
                };
              case 'message:created': {
                const msg = payload as ChatMessage;
                if (prev.messages.some((m) => m.id === msg.id)) return prev;
                if (msg.senderId !== currentUserIdRef.current) {
                  pushToast(`Новое сообщение от ${msg.senderName}`, 'info');
                }
                return { ...prev, messages: [...prev.messages, msg] };
              }
              case 'task:created': {
                const task = payload as TaskItem;
                if (prev.tasks.some((t) => t.id === task.id)) return prev;
                if (task.creatorId !== currentUserIdRef.current) {
                  pushToast(`Назначена задача: ${task.title}`, 'info');
                }
                return { ...prev, tasks: [task, ...prev.tasks] };
              }
              case 'task:updated':
                return {
                  ...prev,
                  tasks: prev.tasks.map((t) => (t.id === payload.id ? (payload as TaskItem) : t)),
                };
              case 'task:deleted':
                return { ...prev, tasks: prev.tasks.filter((t) => t.id !== payload.id) };
              case 'reminder:created': {
                const rem = payload as CalendarReminder;
                if (prev.reminders.some((r) => r.id === rem.id)) return prev;
                return { ...prev, reminders: [...prev.reminders, rem] };
              }
              case 'reminder:updated':
                return {
                  ...prev,
                  reminders: prev.reminders.map((r) => (r.id === payload.id ? (payload as CalendarReminder) : r)),
                };
              case 'reminder:deleted':
                return { ...prev, reminders: prev.reminders.filter((r) => r.id !== payload.id) };
              case 'invite:created':
                if (prev.invites.some((i) => i.id === payload.id)) return prev;
                return { ...prev, invites: [payload as InviteLink, ...prev.invites] };
              case 'invite:updated':
                return {
                  ...prev,
                  invites: prev.invites.map((i) => (i.id === payload.id ? (payload as InviteLink) : i)),
                };
              case 'user:created':
                if (prev.users.some((u) => u.id === payload.id)) return prev;
                return { ...prev, users: [...prev.users, payload as WorkspaceUser] };
              case 'user:updated': {
                const updated = payload as WorkspaceUser;
                if (updated.id === currentUserIdRef.current) {
                  setSession((s) => (s ? { ...s, user: updated } : s));
                }
                return {
                  ...prev,
                  users: prev.users.map((u) => (u.id === updated.id ? updated : u)),
                  messages: prev.messages.map((m) =>
                    m.senderType === 'admin' && m.senderId === updated.id
                      ? { ...m, senderName: updated.name }
                      : m,
                  ),
                };
              }
              case 'alerts:updated':
                return { ...prev, dismissedAlertIds: payload.dismissedAlertIds ?? prev.dismissedAlertIds };
              default:
                return prev;
            }
          });
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!cancelled) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();
    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [session?.sessionToken, inviteToken, pushToast, syncThemeAndTitle]);

  const handleAuthenticated = async (nextSession: SessionInfo) => {
    setStoredSessionToken(nextSession.sessionToken);
    setSession(nextSession);
    currentUserIdRef.current = nextSession.user.id;
    setLoading(true);
    try {
      await loadWorkspace(nextSession.sessionToken);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Ошибка загрузки.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinedViaInvite = async (nextSession: SessionInfo) => {
    window.history.replaceState({}, '', window.location.pathname);
    setInviteToken(null);
    await handleAuthenticated(nextSession);
    pushToast(`Вы вошли как «${ROLE_LABELS[nextSession.user.role]}»`, 'success');
  };

  const handleCancelInvite = () => {
    window.history.replaceState({}, '', window.location.pathname);
    setInviteToken(null);
    if (!session) {
      void bootstrapSession();
    }
  };

  const handleLogout = async () => {
    setProfileMenuOpen(false);
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout error
    }
    wsRef.current?.close();
    setStoredSessionToken(null);
    setSession(null);
    setWorkspace(null);
    currentUserIdRef.current = null;
    await fetchPublicProfiles().catch(() => {});
  };

  const handleRequestSwitchProfile = (user: WorkspaceUser) => {
    setProfileMenuOpen(false);
    if (user.id === session?.user.id) return;
    if (user.role === 'admin' && user.hasPassword) {
      setPendingSwitchUser(user);
      return;
    }
    void confirmSwitchProfile(user.id, '');
  };

  const confirmSwitchProfile = async (userId: string, password: string) => {
    const nextSession = await apiRequest<SessionInfo>(
      '/api/auth/select-profile',
      {
        method: 'POST',
        body: JSON.stringify({ userId, password }),
      },
      null,
    );
    setStoredSessionToken(nextSession.sessionToken);
    setSession(nextSession);
    currentUserIdRef.current = nextSession.user.id;
    await loadWorkspace(nextSession.sessionToken);
    pushToast(`Активный профиль: ${nextSession.user.name}`, 'info');
  };

  const handleSelectDialog = useCallback(
    async (dialogId: string) => {
      setSelectedDialogId(dialogId);
      const target = workspace?.dialogs.find((d) => d.id === dialogId);
      if (target && target.unreadCount > 0) {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                dialogs: prev.dialogs.map((d) =>
                  d.id === dialogId ? { ...d, unreadCount: 0 } : d,
                ),
              }
            : prev,
        );
        try {
          await apiRequest(`/api/dialogs/${dialogId}`, {
            method: 'PATCH',
            body: JSON.stringify({ unreadCount: 0 }),
          });
        } catch {
          // ignore read reset failure
        }
      }
    },
    [workspace?.dialogs],
  );

  const handleSendMessage = async (dialogId: string, text: string, isInternalNote: boolean) => {
    const msg = await apiRequest<ChatMessage>('/api/messages', {
      method: 'POST',
      body: JSON.stringify({ dialogId, text, isInternalNote }),
    });
    setWorkspace((prev) => {
      if (!prev) return prev;
      const messages = prev.messages.some((m) => m.id === msg.id) ? prev.messages : [...prev.messages, msg];
      const dialogs = prev.dialogs.map((d) =>
        d.id === dialogId
          ? {
              ...d,
              lastMessageText: isInternalNote ? `Заметка: ${text}` : text,
              lastMessageAt: msg.createdAt,
              unreadCount: 0,
            }
          : d,
      );
      return { ...prev, messages, dialogs };
    });
  };

  const handleUpdateDialog = async (dialogId: string, patch: Partial<DialogItem>) => {
    try {
      const updated = await apiRequest<DialogItem>(`/api/dialogs/${dialogId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setWorkspace((prev) =>
        prev ? { ...prev, dialogs: prev.dialogs.map((d) => (d.id === dialogId ? updated : d)) } : prev,
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Ошибка обновления диалога.', 'error');
    }
  };

  const handleCreateDialog = async (payload: {
    contactName: string;
    contactSubtitle: string;
    channel: ChatChannel;
    assigneeId: string;
    phone: string;
    initialMessage: string;
  }) => {
    const res = await apiRequest<{ dialog: DialogItem; message?: ChatMessage }>('/api/dialogs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setWorkspace((prev) => {
      if (!prev) return prev;
      const dialogs = prev.dialogs.some((d) => d.id === res.dialog.id)
        ? prev.dialogs
        : [res.dialog, ...prev.dialogs];
      const messages =
        res.message && !prev.messages.some((m) => m.id === res.message!.id)
          ? [...prev.messages, res.message]
          : prev.messages;
      return { ...prev, dialogs, messages };
    });
    setSelectedDialogId(res.dialog.id);
    setActiveSection('inbox');
    pushToast('Новый диалог создан', 'success');
  };

  const handleCreateTask = async (payload: {
    title: string;
    description: string;
    assigneeId: string;
    priority: TaskPriority;
    dialogId: string | null;
    dueDate: string;
    dueTime: string;
    remindMinutesBefore: number;
  }) => {
    const task = await apiRequest<TaskItem>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setWorkspace((prev) =>
      prev && !prev.tasks.some((t) => t.id === task.id)
        ? { ...prev, tasks: [task, ...prev.tasks] }
        : prev,
    );
    pushToast('Задача назначена', 'success');
  };

  const handleUpdateTask = async (taskId: string, patch: Partial<TaskItem>) => {
    try {
      const updated = await apiRequest<TaskItem>(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setWorkspace((prev) =>
        prev ? { ...prev, tasks: prev.tasks.map((t) => (t.id === taskId ? updated : t)) } : prev,
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Не удалось обновить задачу.', 'error');
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await apiRequest(`/api/tasks/${taskId}`, { method: 'DELETE' });
      setWorkspace((prev) =>
        prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) } : prev,
      );
      pushToast('Задача удалена', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Не удалось удалить задачу.', 'error');
    }
  };

  const handleCreateReminder = async (payload: {
    title: string;
    description: string;
    type: ReminderType;
    date: string;
    time: string;
    assigneeId: string;
    dialogId: string | null;
    remindMinutesBefore: number;
  }) => {
    const rem = await apiRequest<CalendarReminder>('/api/reminders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setWorkspace((prev) =>
      prev && !prev.reminders.some((r) => r.id === rem.id)
        ? { ...prev, reminders: [...prev.reminders, rem] }
        : prev,
    );
    pushToast('Событие добавлено в календарь', 'success');
  };

  const handleToggleReminder = async (rem: CalendarReminder) => {
    try {
      const updated = await apiRequest<CalendarReminder>(`/api/reminders/${rem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: !rem.completed }),
      });
      setWorkspace((prev) =>
        prev ? { ...prev, reminders: prev.reminders.map((r) => (r.id === rem.id ? updated : r)) } : prev,
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Не удалось обновить событие.', 'error');
    }
  };

  const handleDeleteReminder = async (id: string) => {
    try {
      await apiRequest(`/api/reminders/${id}`, { method: 'DELETE' });
      setWorkspace((prev) =>
        prev ? { ...prev, reminders: prev.reminders.filter((r) => r.id !== id) } : prev,
      );
      pushToast('Событие удалено', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Не удалось удалить событие.', 'error');
    }
  };

  const handleUpdateSettings = async (payload: {
    workspaceName: string;
    brandSubtitle: string;
    accentColor: AccentColorId;
  }) => {
    const updated = await apiRequest<{
      workspaceName: string;
      brandSubtitle: string;
      accentColor: AccentColorId;
    }>('/api/workspace/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    syncThemeAndTitle(updated.workspaceName, updated.accentColor);
    setWorkspace((prev) => (prev ? { ...prev, ...updated } : prev));
    pushToast('Настройки оформления сохранены', 'success');
  };

  const handleChangePassword = async (payload: {
    currentPassword: string;
    newPassword: string;
    targetUserId: string;
  }) => {
    const res = await apiRequest<{ ok: boolean; user: WorkspaceUser }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setWorkspace((prev) =>
      prev
        ? { ...prev, users: prev.users.map((u) => (u.id === res.user.id ? res.user : u)) }
        : prev,
    );
    pushToast('Пароль администратора обновлён', 'success');
  };

  const handleCreateInvite = async (payload: {
    label: string;
    role: UserRole;
    pin: string;
    expiresInDays: number | null;
    maxUses: number | null;
  }) => {
    const invite = await apiRequest<InviteLink>('/api/invites', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setWorkspace((prev) =>
      prev && !prev.invites.some((i) => i.id === invite.id)
        ? { ...prev, invites: [invite, ...prev.invites] }
        : prev,
    );
    pushToast('Ссылка доступа создана', 'success');
  };

  const handleToggleInviteRevoke = async (invite: InviteLink) => {
    try {
      const updated = await apiRequest<InviteLink>(`/api/invites/${invite.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ revoked: !invite.revoked }),
      });
      setWorkspace((prev) =>
        prev ? { ...prev, invites: prev.invites.map((i) => (i.id === invite.id ? updated : i)) } : prev,
      );
      pushToast(updated.revoked ? 'Ссылка отозвана' : 'Ссылка восстановлена', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Не удалось обновить ссылку.', 'error');
    }
  };

  const handleUpdateUser = async (
    userId: string,
    patch: { name?: string; title?: string; role?: UserRole },
  ) => {
    const updated = await apiRequest<WorkspaceUser>(`/api/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            users: prev.users.map((u) => (u.id === userId ? updated : u)),
            messages: patch.name
              ? prev.messages.map((m) =>
                  m.senderType === 'admin' && m.senderId === userId
                    ? { ...m, senderName: updated.name }
                    : m,
                )
              : prev.messages,
          }
        : prev,
    );
    if (session?.user.id === userId) {
      setSession((s) => (s ? { ...s, user: updated } : s));
    }
    pushToast(
      patch.name || patch.title
        ? `Данные участника обновлены: ${updated.name}`
        : `Роль обновлена: ${ROLE_LABELS[updated.role]}`,
      'success',
    );
  };

  const handleChangeUserRole = async (userId: string, role: UserRole) => {
    try {
      await handleUpdateUser(userId, { role });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Не удалось изменить роль.', 'error');
    }
  };

  const alerts = useMemo<AlertItem[]>(() => {
    if (!workspace) return [];
    return buildAlerts(
      workspace.tasks,
      workspace.reminders,
      workspace.dialogs,
      workspace.dismissedAlertIds,
    );
  }, [workspace]);

  const unreadAlertsCount = alerts.filter((a) => !a.read).length;
  const unreadDialogsCount = workspace
    ? workspace.dialogs.reduce((sum, d) => sum + (d.unreadCount > 0 ? 1 : 0), 0)
    : 0;
  const urgentTasksCount = workspace
    ? workspace.tasks.filter((t) => classifyTaskBucket(t) === 'overdue').length
    : 0;

  const handleDismissAllAlerts = async () => {
    const ids = alerts.map((a) => a.id);
    if (ids.length === 0) return;
    try {
      const res = await apiRequest<{ dismissedAlertIds: string[] }>('/api/alerts/dismiss', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      });
      setWorkspace((prev) => (prev ? { ...prev, dismissedAlertIds: res.dismissedAlertIds } : prev));
    } catch {
      // ignore
    }
  };

  const handleSelectAlert = (alert: AlertItem) => {
    setActiveSection(alert.targetSection);
    if (alert.targetSection === 'inbox') {
      void handleSelectDialog(alert.targetId);
    }
    void apiRequest('/api/alerts/dismiss', {
      method: 'POST',
      body: JSON.stringify({ ids: [alert.id] }),
    })
      .then((res) => {
        const dismissedAlertIds = (res as { dismissedAlertIds: string[] }).dismissedAlertIds;
        setWorkspace((prev) => (prev ? { ...prev, dismissedAlertIds } : prev));
      })
      .catch(() => {});
  };

  if (inviteToken) {
    return (
      <InviteGate
        token={inviteToken}
        onThemeSync={(s) => syncThemeAndTitle(s.workspaceName, s.accentColor)}
        onJoined={(next) => void handleJoinedViaInvite(next)}
        onCancel={handleCancelInvite}
      />
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9] p-6">
        <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center">
          <div className="text-lg font-bold tracking-tight text-slate-900">
            {publicInfo?.workspaceName ?? 'Юнис'}
          </div>
          <p className="mt-2 text-xs text-slate-500">Загружаем рабочее пространство...</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9] p-6">
        <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center">
          <div className="text-lg font-bold tracking-tight text-slate-900">Юнис</div>
          <p className="mt-2 text-xs text-red-700">{loadError}</p>
          <button
            type="button"
            onClick={() => void bootstrapSession()}
            className="mt-4 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
          >
            Повторить
          </button>
        </div>
      </div>
    );
  }

  if (!session || !workspace) {
    return (
      <LoginScreen
        workspaceName={publicInfo?.workspaceName ?? 'Юнис'}
        brandSubtitle={publicInfo?.brandSubtitle ?? 'Команда продаж'}
        profiles={publicInfo?.profiles ?? []}
        onAuthenticated={(next) => void handleAuthenticated(next)}
        onOpenInviteToken={(token) => {
          window.history.pushState({}, '', `/?invite=${encodeURIComponent(token)}`);
          setInviteToken(token);
        }}
      />
    );
  }

  const currentUser = session.user;
  const perms = getRolePermissions(currentUser.role);

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof Inbox;
    count: number;
    urgent?: boolean;
  }> = [
    { id: 'inbox', label: 'Входящие', icon: Inbox, count: unreadDialogsCount },
    { id: 'tasks', label: 'Задачи', icon: CheckSquare, count: urgentTasksCount, urgent: urgentTasksCount > 0 },
    {
      id: 'calendar',
      label: 'Календарь',
      icon: CalendarDays,
      count: workspace.reminders.filter((r) => !r.completed).length,
    },
    { id: 'access', label: 'Доступ и стиль', icon: KeyRound, count: 0 },
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-[#0F172A] text-slate-200">
      <div className="flex h-14 items-center justify-between border-b border-white/10 px-5">
        <span className="truncate text-lg font-bold tracking-tight text-white whitespace-nowrap">
          {workspace.workspaceName}
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Закрыть меню"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="Основная навигация" className="flex-1 space-y-1 p-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveSection(item.id);
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-brand text-white'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.count > 0 && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active
                      ? 'text-white/85'
                      : item.urgent
                        ? 'font-semibold text-red-400'
                        : 'text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-2.5">
          <Avatar
            name={currentUser.name}
            initials={currentUser.initials}
            avatarUrl={currentUser.avatarUrl}
            color={currentUser.color}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{currentUser.name}</p>
            <p className="truncate text-[11px] text-slate-400">{ROLE_LABELS[currentUser.role]}</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F6F7F9]">
      {/* Desktop sidebar */}
      <aside className="hidden h-full w-[228px] shrink-0 md:block">{renderSidebarContent()}</aside>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="h-full w-[260px] shadow-xl">{renderSidebarContent()}</div>
          <button
            type="button"
            aria-label="Закрыть панель навигации"
            className="flex-1 bg-slate-950/45"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean single-row top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Открыть меню навигации"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h2 className="truncate text-sm font-semibold text-slate-900 whitespace-nowrap">
              {SECTION_TITLES[activeSection]}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {perms.canManageTasks && activeSection === 'inbox' && (
              <button
                type="button"
                onClick={() =>
                  setNewTaskModal({
                    open: true,
                    dialogId: selectedDialogId,
                  })
                }
                className="hidden items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-hover sm:inline-flex"
              >
                <Plus className="h-3.5 w-3.5" />
                Новая задача
              </button>
            )}

            {/* Alerts bell */}
            <div ref={alertsRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setAlertsOpen((v) => !v);
                  setProfileMenuOpen(false);
                }}
                aria-label="Оповещения и напоминания"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Bell className="h-4 w-4" />
                {unreadAlertsCount > 0 && (
                  <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-slate-900 px-1 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-white ring-2 ring-white">
                    {unreadAlertsCount}
                  </span>
                )}
              </button>
              {alertsOpen && (
                <AlertsPopover
                  alerts={alerts}
                  onSelectAlert={handleSelectAlert}
                  onDismissAll={() => void handleDismissAllAlerts()}
                  onClose={() => setAlertsOpen(false)}
                />
              )}
            </div>

            {/* Profile switcher */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((v) => !v);
                  setAlertsOpen(false);
                }}
                aria-label="Меню профиля"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Avatar
                  name={currentUser.name}
                  initials={currentUser.initials}
                  avatarUrl={currentUser.avatarUrl}
                  color={currentUser.color}
                  size="xs"
                />
                <span className="hidden whitespace-nowrap lg:inline">
                  {currentUser.name.split(' ')[0]}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                  <div className="border-b border-slate-100 px-3.5 py-2.5">
                    <p className="text-[11px] font-medium text-slate-500">
                      Сменить администратора (по паролю)
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100 py-1">
                    {workspace.users
                      .filter((u) => u.active && u.joinedViaInviteId === null)
                      .map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => handleRequestSwitchProfile(u)}
                          className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 ${
                            u.id === currentUser.id ? 'bg-brand-soft' : ''
                          }`}
                        >
                          <Avatar
                            name={u.name}
                            initials={u.initials}
                            avatarUrl={u.avatarUrl}
                            color={u.color}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-slate-900">{u.name}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              {ROLE_LABELS[u.role]}
                            </p>
                          </div>
                        </button>
                      ))}
                  </div>
                  <div className="space-y-1 border-t border-slate-100 p-2">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setActiveSection('access');
                      }}
                      className="w-full rounded-lg px-3 py-1.5 text-left text-xs font-medium text-brand transition-colors hover:bg-brand-soft"
                    >
                      Оформление, пароли и ссылки →
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Выйти
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Active viewport */}
        <main className="min-h-0 flex-1">
          {activeSection === 'inbox' && (
            <InboxView
              dialogs={workspace.dialogs}
              messages={workspace.messages}
              tasks={workspace.tasks}
              reminders={workspace.reminders}
              users={workspace.users}
              onlineUserIds={workspace.onlineUserIds}
              currentUser={currentUser}
              selectedDialogId={selectedDialogId}
              onSelectDialog={(id) => void handleSelectDialog(id)}
              onSendMessage={handleSendMessage}
              onUpdateDialog={handleUpdateDialog}
              onToggleTaskDone={(task) =>
                handleUpdateTask(task.id, { status: task.status === 'done' ? 'todo' : 'done' })
              }
              onOpenNewDialog={() => setNewDialogModalOpen(true)}
              onOpenNewTask={(dialogId) => setNewTaskModal({ open: true, dialogId })}
              onOpenNewReminder={(dialogId) => setNewReminderModal({ open: true, dialogId })}
            />
          )}

          {activeSection === 'tasks' && (
            <TasksView
              tasks={workspace.tasks}
              dialogs={workspace.dialogs}
              users={workspace.users}
              currentUser={currentUser}
              onCreateTask={() => setNewTaskModal({ open: true, dialogId: null })}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
              onJumpToDialog={(dialogId) => {
                void handleSelectDialog(dialogId);
                setActiveSection('inbox');
              }}
            />
          )}

          {activeSection === 'calendar' && (
            <CalendarView
              reminders={workspace.reminders}
              tasks={workspace.tasks}
              users={workspace.users}
              currentUser={currentUser}
              onOpenNewReminder={(dateKey) =>
                setNewReminderModal({ open: true, dialogId: null, date: dateKey })
              }
              onToggleReminder={handleToggleReminder}
              onDeleteReminder={handleDeleteReminder}
              onToggleTask={(task) =>
                handleUpdateTask(task.id, { status: task.status === 'done' ? 'todo' : 'done' })
              }
            />
          )}

          {activeSection === 'access' && (
            <AccessTeamView
              workspaceName={workspace.workspaceName}
              brandSubtitle={workspace.brandSubtitle}
              accentColor={workspace.accentColor}
              users={workspace.users}
              tasks={workspace.tasks}
              invites={workspace.invites}
              onlineUserIds={workspace.onlineUserIds}
              currentUser={currentUser}
              onUpdateSettings={handleUpdateSettings}
              onChangePassword={handleChangePassword}
              onCreateInvite={handleCreateInvite}
              onToggleInviteRevoke={handleToggleInviteRevoke}
              onChangeUserRole={handleChangeUserRole}
              onUpdateUser={handleUpdateUser}
              onPreviewInviteLink={(token) => {
                window.history.pushState({}, '', `/?invite=${encodeURIComponent(token)}`);
                setInviteToken(token);
              }}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {pendingSwitchUser && (
        <PasswordModal
          targetUser={pendingSwitchUser}
          onClose={() => setPendingSwitchUser(null)}
          onConfirm={(password) => confirmSwitchProfile(pendingSwitchUser.id, password)}
        />
      )}

      {newTaskModal.open && (
        <NewTaskModal
          users={workspace.users}
          dialogs={workspace.dialogs}
          currentUserId={currentUser.id}
          defaultDialogId={newTaskModal.dialogId}
          defaultDate={newTaskModal.date}
          onClose={() => setNewTaskModal({ open: false, dialogId: null })}
          onSubmit={handleCreateTask}
        />
      )}

      {newReminderModal.open && (
        <NewReminderModal
          users={workspace.users}
          dialogs={workspace.dialogs}
          currentUserId={currentUser.id}
          defaultDialogId={newReminderModal.dialogId}
          defaultDate={newReminderModal.date}
          onClose={() => setNewReminderModal({ open: false, dialogId: null })}
          onSubmit={handleCreateReminder}
        />
      )}

      {newDialogModalOpen && (
        <NewDialogModal
          users={workspace.users}
          currentUserId={currentUser.id}
          onClose={() => setNewDialogModalOpen(false)}
          onSubmit={handleCreateDialog}
        />
      )}

      {/* Non-blocking live toast notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto rounded-lg border px-4 py-2.5 text-xs font-medium shadow-md ${
                toast.tone === 'error'
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : toast.tone === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-slate-900 text-white'
              }`}
            >
              {toast.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
