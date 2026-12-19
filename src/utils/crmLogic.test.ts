import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAlerts,
  buildInviteUrl,
  buildMonthGrid,
  classifyTaskBucket,
  computeTaskCounts,
  filterAndSortDialogs,
  generateIcsEvent,
  getInitials,
  getRolePermissions,
  validateInviteStatus,
} from './crmLogic';
import type { CalendarReminder, DialogItem, InviteLink, TaskItem } from '../types';

const NOW = new Date(2026, 11, 19, 14, 0, 0); // 19 Dec 2026 14:00 local

const SAMPLE_DIALOGS: DialogItem[] = [
  {
    id: 'd1',
    contactName: 'Ирина Петрова',
    contactSubtitle: 'Студия мебели',
    channel: 'telegram',
    status: 'open',
    assigneeId: 'u1',
    unreadCount: 2,
    pinned: false,
    lastMessageText: 'Подскажите по срокам доставки',
    lastMessageAt: new Date(2026, 11, 19, 13, 30).toISOString(),
  },
  {
    id: 'd2',
    contactName: 'Алексей Смирнов',
    contactSubtitle: 'Поставка кофе',
    channel: 'whatsapp',
    status: 'waiting',
    assigneeId: 'u2',
    unreadCount: 0,
    pinned: true,
    lastMessageText: 'Счёт оплатили вчера',
    lastMessageAt: new Date(2026, 11, 18, 10, 0).toISOString(),
  },
  {
    id: 'd3',
    contactName: 'Внутренний чат команды',
    contactSubtitle: '3 участника',
    channel: 'internal',
    status: 'open',
    assigneeId: 'u1',
    unreadCount: 0,
    pinned: false,
    lastMessageText: 'Планерка в 16:00',
    lastMessageAt: new Date(2026, 11, 19, 13, 45).toISOString(),
  },
];

const SAMPLE_TASKS: TaskItem[] = [
  {
    id: 't1',
    title: 'Отправить счёт',
    description: '',
    status: 'todo',
    priority: 'high',
    assigneeId: 'u1',
    creatorId: 'u2',
    dialogId: 'd1',
    dueDate: '2026-12-19',
    dueTime: '12:00',
    remindMinutesBefore: 15,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
  },
  {
    id: 't2',
    title: 'Согласовать макет',
    description: '',
    status: 'in_progress',
    priority: 'medium',
    assigneeId: 'u1',
    creatorId: 'u1',
    dialogId: 'd2',
    dueDate: '2026-12-19',
    dueTime: '18:00',
    remindMinutesBefore: 30,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
  },
  {
    id: 't3',
    title: 'Запросить акт',
    description: '',
    status: 'todo',
    priority: 'low',
    assigneeId: 'u2',
    creatorId: 'u1',
    dialogId: null,
    dueDate: '2026-12-22',
    dueTime: '10:00',
    remindMinutesBefore: 60,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
  },
  {
    id: 't4',
    title: 'Закрытый вопрос',
    description: '',
    status: 'done',
    priority: 'low',
    assigneeId: 'u1',
    creatorId: 'u1',
    dialogId: null,
    dueDate: '2026-12-18',
    dueTime: '09:00',
    remindMinutesBefore: 15,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
  },
];

test('role permissions restrict viewer and limit manager', () => {
  const admin = getRolePermissions('admin');
  const manager = getRolePermissions('manager');
  const viewer = getRolePermissions('viewer');

  assert.equal(admin.canManageAccess, true);
  assert.equal(admin.canSendMessages, true);
  assert.equal(manager.canSendMessages, true);
  assert.equal(manager.canManageTasks, true);
  assert.equal(manager.canManageAccess, false);
  assert.equal(viewer.canSendMessages, false);
  assert.equal(viewer.canManageTasks, false);
  assert.equal(viewer.canManageReminders, false);
});

test('filterAndSortDialogs puts pinned first and filters by channel/query', () => {
  const all = filterAndSortDialogs(SAMPLE_DIALOGS, {});
  assert.equal(all[0].id, 'd2'); // pinned
  assert.equal(all[1].id, 'd3'); // newer than d1
  assert.equal(all[2].id, 'd1');

  const tg = filterAndSortDialogs(SAMPLE_DIALOGS, { channel: 'telegram' });
  assert.equal(tg.length, 1);
  assert.equal(tg[0].id, 'd1');

  const byQuery = filterAndSortDialogs(SAMPLE_DIALOGS, { query: 'кофе' });
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0].id, 'd2');

  const unread = filterAndSortDialogs(SAMPLE_DIALOGS, { onlyUnread: true });
  assert.equal(unread.length, 1);
  assert.equal(unread[0].id, 'd1');
});

test('classifyTaskBucket and computeTaskCounts classify accurately', () => {
  assert.equal(classifyTaskBucket(SAMPLE_TASKS[0], NOW), 'overdue');
  assert.equal(classifyTaskBucket(SAMPLE_TASKS[1], NOW), 'today');
  assert.equal(classifyTaskBucket(SAMPLE_TASKS[2], NOW), 'upcoming');
  assert.equal(classifyTaskBucket(SAMPLE_TASKS[3], NOW), 'done');

  const counts = computeTaskCounts(SAMPLE_TASKS, 'u1', NOW);
  assert.deepEqual(counts, {
    all: 4,
    mine: 2,
    overdue: 1,
    today: 1,
    upcoming: 1,
    done: 1,
  });
});

test('buildMonthGrid returns 42 Monday-first cells with December 2026 aligned', () => {
  const cells = buildMonthGrid(2026, 11, NOW);
  assert.equal(cells.length, 42);
  // Dec 1, 2026 is Tuesday -> index 1 should be Dec 1, index 0 should be Nov 30
  assert.equal(cells[0].dateKey, '2026-11-30');
  assert.equal(cells[0].inCurrentMonth, false);
  assert.equal(cells[1].dateKey, '2026-12-01');
  assert.equal(cells[1].inCurrentMonth, true);
  const todayCell = cells.find((c) => c.dateKey === '2026-12-19');
  assert.ok(todayCell);
  assert.equal(todayCell.isToday, true);
  assert.equal(todayCell.isWeekend, true);
});

test('buildAlerts surfaces overdue tasks, upcoming reminders, and unread dialogs', () => {
  const reminders: CalendarReminder[] = [
    {
      id: 'r1',
      title: 'Созвон с поставщиком',
      description: 'Обсудить прайс',
      type: 'call',
      date: '2026-12-19',
      time: '15:30',
      assigneeId: 'u1',
      dialogId: null,
      remindMinutesBefore: 30,
      completed: false,
      createdAt: NOW.toISOString(),
    },
  ];
  const alerts = buildAlerts(SAMPLE_TASKS, reminders, SAMPLE_DIALOGS, [], NOW);
  assert.equal(alerts[0].severity, 'urgent');
  assert.equal(alerts[0].kind, 'overdue_task');
  assert.ok(alerts.some((a) => a.kind === 'upcoming_reminder'));
  assert.ok(alerts.some((a) => a.kind === 'unread_dialog'));

  const withDismissed = buildAlerts(
    SAMPLE_TASKS,
    reminders,
    SAMPLE_DIALOGS,
    ['task-overdue:t1'],
    NOW,
  );
  // Unread alerts come before read alerts
  assert.equal(withDismissed[withDismissed.length - 1].id, 'task-overdue:t1');
  assert.equal(withDismissed[withDismissed.length - 1].read, true);
});

test('validateInviteStatus checks revoked, expired, exhausted, and valid links', () => {
  const base: InviteLink = {
    id: 'inv1',
    token: 'abc-123',
    label: 'Ссылка для партнёра',
    role: 'viewer',
    hasPin: false,
    expiresAt: null,
    maxUses: 5,
    usedCount: 2,
    revoked: false,
    createdById: 'u1',
    createdAt: NOW.toISOString(),
    lastUsedAt: null,
  };

  assert.equal(validateInviteStatus(base, NOW).valid, true);
  assert.equal(validateInviteStatus(null, NOW).reason, 'not_found');
  assert.equal(validateInviteStatus({ ...base, revoked: true }, NOW).reason, 'revoked');
  assert.equal(
    validateInviteStatus({ ...base, expiresAt: new Date(2026, 11, 1).toISOString() }, NOW).reason,
    'expired',
  );
  assert.equal(validateInviteStatus({ ...base, usedCount: 5 }, NOW).reason, 'limit_reached');
});

test('buildInviteUrl and generateIcsEvent format valid outputs', () => {
  assert.equal(
    buildInviteUrl('https://app.example.com/', 'room key'),
    'https://app.example.com/?invite=room%20key',
  );

  const ics = generateIcsEvent({
    id: 'r1',
    title: 'Встреча; команда, тест',
    description: 'Первая строка\nВторая строка',
    date: '2026-12-20',
    time: '11:30',
    remindMinutesBefore: 15,
  });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('DTSTART:20261220T113000'));
  assert.ok(ics.includes('SUMMARY:Встреча\\; команда\\, тест'));
  assert.ok(ics.includes('TRIGGER:-PT15M'));
  assert.equal(getInitials('Елена Соколова'), 'ЕС');
  assert.equal(getInitials('Артём'), 'АР');
});

test('extractInviteToken parses full links, query fragments, and plain tokens', async () => {
  const { extractInviteToken, requiresAdminPassword } = await import('./crmLogic');
  assert.equal(
    extractInviteToken('https://app.example.com/?invite=mgr-shift-741'),
    'mgr-shift-741',
  );
  assert.equal(extractInviteToken('?invite=view-audit-905'), 'view-audit-905');
  assert.equal(extractInviteToken('  mgr-abc-123  '), 'mgr-abc-123');
  assert.equal(requiresAdminPassword('admin'), true);
  assert.equal(requiresAdminPassword('manager'), false);
  assert.equal(requiresAdminPassword('viewer'), false);
});

test('getTaskVisualState and isBurningTask classify color states and flames accurately', async () => {
  const { getTaskVisualState, isBurningTask } = await import('./crmLogic');
  // t1: high priority & overdue
  assert.equal(getTaskVisualState(SAMPLE_TASKS[0], NOW), 'missed');
  assert.equal(isBurningTask(SAMPLE_TASKS[0], NOW), true);
  // t2: medium priority & today -> current, not burning
  assert.equal(getTaskVisualState(SAMPLE_TASKS[1], NOW), 'current');
  assert.equal(isBurningTask(SAMPLE_TASKS[1], NOW), false);
  // t2 with high priority -> current, burning
  assert.equal(isBurningTask({ ...SAMPLE_TASKS[1], priority: 'high' }, NOW), true);
  // t3: low priority & upcoming -> current, not burning
  assert.equal(getTaskVisualState(SAMPLE_TASKS[2], NOW), 'current');
  assert.equal(isBurningTask(SAMPLE_TASKS[2], NOW), false);
  // t4: done (even if high priority or past date) -> done, not burning
  assert.equal(getTaskVisualState({ ...SAMPLE_TASKS[3], priority: 'high' }, NOW), 'done');
  assert.equal(isBurningTask({ ...SAMPLE_TASKS[3], priority: 'high' }, NOW), false);
});
