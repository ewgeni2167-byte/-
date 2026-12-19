import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type UserRole = 'admin' | 'manager' | 'viewer';
type AccentColorId = 'red' | 'crimson' | 'slate' | 'blue' | 'emerald';
type ChatChannel = 'telegram' | 'whatsapp' | 'vk' | 'internal';
type DialogStatus = 'open' | 'waiting' | 'closed';
type TaskPriority = 'high' | 'medium' | 'low';
type TaskStatus = 'todo' | 'in_progress' | 'done';
type ReminderType = 'call' | 'meeting' | 'deadline' | 'followup';

const VALID_ACCENT_COLORS: AccentColorId[] = ['red', 'crimson', 'slate', 'blue', 'emerald'];
const DEFAULT_ADMIN_PASSWORD = process.env.DEFAULT_ADMIN_PASSWORD || 'unis2026';

interface StoredUser {
  id: string;
  name: string;
  title: string;
  role: UserRole;
  avatarUrl: string | null;
  initials: string;
  color: string;
  email: string;
  joinedViaInviteId: string | null;
  passwordSalt: string | null;
  passwordHash: string | null;
  active: boolean;
}

interface StoredDialog {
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

interface StoredMessage {
  id: string;
  dialogId: string;
  senderType: 'client' | 'admin' | 'system';
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
  isInternalNote?: boolean;
}

interface StoredTask {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string;
  creatorId: string;
  dialogId: string | null;
  dueDate: string;
  dueTime: string;
  remindMinutesBefore: number;
  createdAt: string;
  updatedAt: string;
}

interface StoredReminder {
  id: string;
  title: string;
  description: string;
  type: ReminderType;
  date: string;
  time: string;
  assigneeId: string;
  dialogId: string | null;
  remindMinutesBefore: number;
  completed: boolean;
  createdAt: string;
}

interface StoredInvite {
  id: string;
  token: string;
  label: string;
  role: UserRole;
  pinSalt: string | null;
  pinHash: string | null;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
  revoked: boolean;
  createdById: string;
  createdAt: string;
  lastUsedAt: string | null;
}

interface StoredSession {
  token: string;
  userId: string;
  inviteId: string | null;
  createdAt: string;
}

interface StoredDatabase {
  workspaceName: string;
  brandSubtitle: string;
  accentColor: AccentColorId;
  users: StoredUser[];
  dialogs: StoredDialog[];
  messages: StoredMessage[];
  tasks: StoredTask[];
  reminders: StoredReminder[];
  invites: StoredInvite[];
  dismissedAlertIds: string[];
  sessions: StoredSession[];
}

const DATA_DIR = path.resolve(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'workspace.json');

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

function hashPin(pin: string, salt: string): string {
  return crypto.scryptSync(pin, salt, 32).toString('hex');
}

function verifyPin(pin: string, salt: string | null, expectedHash: string | null): boolean {
  if (!salt || !expectedHash) return true;
  const candidate = crypto.scryptSync(pin, salt, 32);
  const expected = Buffer.from(expectedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function makeInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'У';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function sanitizeUser(u: StoredUser) {
  return {
    id: u.id,
    name: u.name,
    title: u.title,
    role: u.role,
    avatarUrl: u.avatarUrl,
    initials: u.initials,
    color: u.color,
    email: u.email,
    joinedViaInviteId: u.joinedViaInviteId,
    hasPassword: Boolean(u.passwordHash),
    active: u.active,
  };
}

function makeSaltedPassword(raw: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: hashPin(raw, salt) };
}

function sanitizeInvite(inv: StoredInvite) {
  return {
    id: inv.id,
    token: inv.token,
    label: inv.label,
    role: inv.role,
    hasPin: Boolean(inv.pinHash),
    expiresAt: inv.expiresAt,
    maxUses: inv.maxUses,
    usedCount: inv.usedCount,
    revoked: inv.revoked,
    createdById: inv.createdById,
    createdAt: inv.createdAt,
    lastUsedAt: inv.lastUsedAt,
  };
}

function createSeedData(): StoredDatabase {
  const now = new Date();
  const today = toDateKey(now);
  const yesterday = toDateKey(addDays(now, -1));
  const tomorrow = toDateKey(addDays(now, 1));
  const inThreeDays = toDateKey(addDays(now, 3));
  const inFiveDays = toDateKey(addDays(now, 5));

  const pastHourIso = (minsAgo: number) => new Date(now.getTime() - minsAgo * 60_000).toISOString();
  const offsetDateTime = (hoursOffset: number) => {
    const dt = new Date(now.getTime() + hoursOffset * 3600_000);
    return {
      date: toDateKey(dt),
      time: `${String(dt.getHours()).padStart(2, '0')}:00`,
    };
  };
  const overdueSlot = offsetDateTime(-2);
  const soonSlot1 = offsetDateTime(1);
  const soonSlot2 = offsetDateTime(2);
  const soonSlot3 = offsetDateTime(4);

  const pinSalt = crypto.randomBytes(16).toString('hex');
  const elenaPw = makeSaltedPassword(DEFAULT_ADMIN_PASSWORD);
  const dmitryPw = makeSaltedPassword(DEFAULT_ADMIN_PASSWORD);
  const artemPw = makeSaltedPassword(DEFAULT_ADMIN_PASSWORD);

  return {
    workspaceName: 'Юнис',
    brandSubtitle: 'Команда продаж',
    accentColor: 'red',
    users: [
      {
        id: 'u-elena',
        name: 'Елена Соколова',
        title: 'Старший администратор',
        role: 'admin',
        avatarUrl: '/src/assets/images/avatar_elena_1797712769001.jpg',
        initials: 'ЕС',
        color: '#DC2626',
        email: 'elena@unis.local',
        joinedViaInviteId: null,
        passwordSalt: elenaPw.salt,
        passwordHash: elenaPw.hash,
        active: true,
      },
      {
        id: 'u-dmitry',
        name: 'Дмитрий Волков',
        title: 'Администратор чатов',
        role: 'admin',
        avatarUrl: '/src/assets/images/avatar_dmitry_1797712768729.jpg',
        initials: 'ДВ',
        color: '#9F1239',
        email: 'dmitry@unis.local',
        joinedViaInviteId: null,
        passwordSalt: dmitryPw.salt,
        passwordHash: dmitryPw.hash,
        active: true,
      },
      {
        id: 'u-artem',
        name: 'Артём Морозов',
        title: 'Координатор задач',
        role: 'admin',
        avatarUrl: '/src/assets/images/avatar_artem_1797712767568.jpg',
        initials: 'АМ',
        color: '#334155',
        email: 'artem@unis.local',
        joinedViaInviteId: null,
        passwordSalt: artemPw.salt,
        passwordHash: artemPw.hash,
        active: true,
      },
    ],
    dialogs: [
      {
        id: 'd-nordic',
        contactName: 'Мария Крылова',
        contactSubtitle: 'Сканди Дом · Заказ №418',
        channel: 'telegram',
        status: 'open',
        assigneeId: 'u-elena',
        unreadCount: 0,
        pinned: true,
        lastMessageText: 'Можно уточнить окно доставки на завтра после 14:00?',
        lastMessageAt: pastHourIso(12),
        phone: '+7 (921) 555-14-08',
        note: 'Постоянный клиент. Оплата по счёту прошла утром, ждут финальное подтверждение времени.',
      },
      {
        id: 'd-team',
        contactName: 'Общий чат администраторов',
        contactSubtitle: 'Елена, Дмитрий, Артём',
        channel: 'internal',
        status: 'open',
        assigneeId: 'u-elena',
        unreadCount: 0,
        pinned: true,
        lastMessageText: 'Дмитрий, передал тебе заявку от ООО «Вектор».',
        lastMessageAt: pastHourIso(28),
        note: 'Внутренняя переписка между 3 администраторами для передачи диалогов и смен.',
      },
      {
        id: 'd-vektor',
        contactName: 'Сергей Беляев',
        contactSubtitle: 'ООО «Вектор» · КП на февраль',
        channel: 'whatsapp',
        status: 'waiting',
        assigneeId: 'u-dmitry',
        unreadCount: 2,
        pinned: false,
        lastMessageText: 'Отправили правки по спецификации, посмотрите пожалуйста.',
        lastMessageAt: pastHourIso(75),
        phone: '+7 (903) 412-88-30',
        note: 'Требуется согласовать скидку 7% с Еленой перед выставлением договора.',
      },
      {
        id: 'd-luna',
        contactName: 'Ольга Тимофеева',
        contactSubtitle: 'Студия света · Консультация',
        channel: 'vk',
        status: 'open',
        assigneeId: 'u-artem',
        unreadCount: 1,
        pinned: false,
        lastMessageText: 'Спасибо! Тогда жду ссылку на оплату до вечера.',
        lastMessageAt: pastHourIso(190),
        phone: '+7 (916) 204-77-19',
        note: 'Интересуется комплектом из 6 подвесных светильников, доставка в Казань.',
      },
      {
        id: 'd-orion',
        contactName: 'Павел Громов',
        contactSubtitle: 'Орион Логистик · Повторный заказ',
        channel: 'telegram',
        status: 'closed',
        assigneeId: 'u-dmitry',
        unreadCount: 0,
        pinned: false,
        lastMessageText: 'Акт получили, всё отлично. Спасибо за оперативность!',
        lastMessageAt: pastHourIso(1320),
        phone: '+7 (985) 310-65-42',
        note: 'Сделка успешно закрыта. Напомнить о повторной закупке через месяц.',
      },
    ],
    messages: [
      {
        id: 'm-1',
        dialogId: 'd-nordic',
        senderType: 'client',
        senderId: 'c-maria',
        senderName: 'Мария Крылова',
        text: 'Добрый день! Оплатили счёт №418 с утра, платёжка уже должна была прийти.',
        createdAt: pastHourIso(95),
      },
      {
        id: 'm-2',
        dialogId: 'd-nordic',
        senderType: 'admin',
        senderId: 'u-elena',
        senderName: 'Елена Соколова',
        text: 'Мария, добрый день! Да, оплата поступила, заказ уже на сборке на складе.',
        createdAt: pastHourIso(88),
      },
      {
        id: 'm-3',
        dialogId: 'd-nordic',
        senderType: 'admin',
        senderId: 'u-artem',
        senderName: 'Артём Морозов',
        text: 'Заметка: курьер подтвердил, что машина свободна завтра с 14:00 до 18:00.',
        createdAt: pastHourIso(45),
        isInternalNote: true,
      },
      {
        id: 'm-4',
        dialogId: 'd-nordic',
        senderType: 'client',
        senderId: 'c-maria',
        senderName: 'Мария Крылова',
        text: 'Можно уточнить окно доставки на завтра после 14:00?',
        createdAt: pastHourIso(12),
      },
      {
        id: 'm-5',
        dialogId: 'd-team',
        senderType: 'admin',
        senderId: 'u-elena',
        senderName: 'Елена Соколова',
        text: 'Коллеги, сегодня до 18:00 нужно закрыть два открытых счёта и подтвердить доставку Марии.',
        createdAt: pastHourIso(120),
      },
      {
        id: 'm-6',
        dialogId: 'd-team',
        senderType: 'admin',
        senderId: 'u-dmitry',
        senderName: 'Дмитрий Волков',
        text: 'Принял. Я на связи до 20:00, заберу вечерние сообщения из WhatsApp.',
        createdAt: pastHourIso(60),
      },
      {
        id: 'm-7',
        dialogId: 'd-team',
        senderType: 'admin',
        senderId: 'u-artem',
        senderName: 'Артём Морозов',
        text: 'Дмитрий, передал тебе заявку от ООО «Вектор».',
        createdAt: pastHourIso(28),
      },
      {
        id: 'm-8',
        dialogId: 'd-vektor',
        senderType: 'client',
        senderId: 'c-sergey',
        senderName: 'Сергей Беляев',
        text: 'Здравствуйте! Мы согласовали количество позиций внутри отдела.',
        createdAt: pastHourIso(160),
      },
      {
        id: 'm-9',
        dialogId: 'd-vektor',
        senderType: 'client',
        senderId: 'c-sergey',
        senderName: 'Сергей Беляев',
        text: 'Отправили правки по спецификации, посмотрите пожалуйста.',
        createdAt: pastHourIso(75),
      },
      {
        id: 'm-10',
        dialogId: 'd-luna',
        senderType: 'client',
        senderId: 'c-olga',
        senderName: 'Ольга Тимофеева',
        text: 'Подойдёт ли тёплый свет 3000K для обеденной зоны?',
        createdAt: pastHourIso(240),
      },
      {
        id: 'm-11',
        dialogId: 'd-luna',
        senderType: 'admin',
        senderId: 'u-artem',
        senderName: 'Артём Морозов',
        text: 'Да, 3000K — оптимальный вариант, даёт мягкий уютный свет без желтизны.',
        createdAt: pastHourIso(215),
      },
      {
        id: 'm-12',
        dialogId: 'd-luna',
        senderType: 'client',
        senderId: 'c-olga',
        senderName: 'Ольга Тимофеева',
        text: 'Спасибо! Тогда жду ссылку на оплату до вечера.',
        createdAt: pastHourIso(190),
      },
      {
        id: 'm-13',
        dialogId: 'd-orion',
        senderType: 'client',
        senderId: 'c-pavel',
        senderName: 'Павел Громов',
        text: 'Акт получили, всё отлично. Спасибо за оперативность!',
        createdAt: pastHourIso(1320),
      },
    ],
    tasks: [
      {
        id: 't-1',
        title: 'Подтвердить окно доставки для Сканди Дом',
        description: 'Сверить с курьером точный слот 14:00–17:00 и ответить Марии в Telegram.',
        status: 'todo',
        priority: 'high',
        assigneeId: 'u-elena',
        creatorId: 'u-artem',
        dialogId: 'd-nordic',
        dueDate: overdueSlot.date,
        dueTime: overdueSlot.time,
        remindMinutesBefore: 30,
        createdAt: pastHourIso(180),
        updatedAt: pastHourIso(180),
      },
      {
        id: 't-2',
        title: 'Проверить правки по спецификации «Вектор»',
        description: 'Пересчитать итоговую сумму с учётом скидки 7% и подготовить договор.',
        status: 'in_progress',
        priority: 'high',
        assigneeId: 'u-dmitry',
        creatorId: 'u-elena',
        dialogId: 'd-vektor',
        dueDate: soonSlot2.date,
        dueTime: soonSlot2.time,
        remindMinutesBefore: 30,
        createdAt: pastHourIso(140),
        updatedAt: pastHourIso(50),
      },
      {
        id: 't-3',
        title: 'Отправить ссылку на оплату Ольге Тимофеевой',
        description: 'Сформировать счёт на 6 подвесных светильников и доставку в Казань.',
        status: 'todo',
        priority: 'medium',
        assigneeId: 'u-artem',
        creatorId: 'u-artem',
        dialogId: 'd-luna',
        dueDate: soonSlot3.date,
        dueTime: soonSlot3.time,
        remindMinutesBefore: 15,
        createdAt: pastHourIso(90),
        updatedAt: pastHourIso(90),
      },
      {
        id: 't-4',
        title: 'Обновить график дежурств на следующую неделю',
        description: 'Распределить утренние и вечерние смены между 3 администраторами.',
        status: 'todo',
        priority: 'low',
        assigneeId: 'u-elena',
        creatorId: 'u-dmitry',
        dialogId: 'd-team',
        dueDate: tomorrow,
        dueTime: '11:00',
        remindMinutesBefore: 60,
        createdAt: pastHourIso(300),
        updatedAt: pastHourIso(300),
      },
      {
        id: 't-5',
        title: 'Закрыть документы по заказу Орион Логистик',
        description: 'Загрузить подписанный акт в архив сделок.',
        status: 'done',
        priority: 'low',
        assigneeId: 'u-dmitry',
        creatorId: 'u-elena',
        dialogId: 'd-orion',
        dueDate: yesterday,
        dueTime: '16:00',
        remindMinutesBefore: 15,
        createdAt: pastHourIso(1600),
        updatedAt: pastHourIso(1200),
      },
    ],
    reminders: [
      {
        id: 'r-1',
        title: 'Короткая планёрка администраторов',
        description: 'Разбор открытых обращений и передача вечерней смены.',
        type: 'meeting',
        date: soonSlot1.date,
        time: soonSlot1.time,
        assigneeId: 'u-elena',
        dialogId: 'd-team',
        remindMinutesBefore: 15,
        completed: false,
        createdAt: pastHourIso(500),
      },
      {
        id: 'r-2',
        title: 'Звонок Сергею Беляеву (ООО «Вектор»)',
        description: 'Утвердить обновлённую спецификацию и сроки отгрузки.',
        type: 'call',
        date: tomorrow,
        time: '12:00',
        assigneeId: 'u-dmitry',
        dialogId: 'd-vektor',
        remindMinutesBefore: 30,
        completed: false,
        createdAt: pastHourIso(360),
      },
      {
        id: 'r-3',
        title: 'Контрольный дедлайн по отгрузке Сканди Дом',
        description: 'Убедиться, что курьер передал заказ без задержек.',
        type: 'deadline',
        date: tomorrow,
        time: '17:30',
        assigneeId: 'u-elena',
        dialogId: 'd-nordic',
        remindMinutesBefore: 60,
        completed: false,
        createdAt: pastHourIso(200),
      },
      {
        id: 'r-4',
        title: 'Повторный контакт с Ольгой Тимофеевой',
        description: 'Уточнить получение посылки и собрать отзыв.',
        type: 'followup',
        date: inThreeDays,
        time: '15:00',
        assigneeId: 'u-artem',
        dialogId: 'd-luna',
        remindMinutesBefore: 30,
        completed: false,
        createdAt: pastHourIso(180),
      },
      {
        id: 'r-5',
        title: 'Сверка платежей за неделю',
        description: 'Сводка по всем закрытым диалогам и оплаченным счетам.',
        type: 'meeting',
        date: inFiveDays,
        time: '10:30',
        assigneeId: 'u-elena',
        dialogId: 'd-team',
        remindMinutesBefore: 60,
        completed: false,
        createdAt: pastHourIso(100),
      },
    ],
    invites: [
      {
        id: 'inv-admin',
        token: 'adm-unis-2026',
        label: 'Резервный вход для администратора',
        role: 'admin',
        pinSalt,
        pinHash: hashPin('2026', pinSalt),
        expiresAt: addDays(now, 30).toISOString(),
        maxUses: 3,
        usedCount: 1,
        revoked: false,
        createdById: 'u-elena',
        createdAt: pastHourIso(2880),
        lastUsedAt: pastHourIso(320),
      },
      {
        id: 'inv-manager',
        token: 'mgr-shift-741',
        label: 'Сменный менеджер (чат и задачи)',
        role: 'manager',
        pinSalt: null,
        pinHash: null,
        expiresAt: addDays(now, 14).toISOString(),
        maxUses: 10,
        usedCount: 2,
        revoked: false,
        createdById: 'u-elena',
        createdAt: pastHourIso(1440),
        lastUsedAt: pastHourIso(210),
      },
      {
        id: 'inv-viewer',
        token: 'view-audit-905',
        label: 'Руководитель — только просмотр',
        role: 'viewer',
        pinSalt: null,
        pinHash: null,
        expiresAt: null,
        maxUses: 5,
        usedCount: 0,
        revoked: false,
        createdById: 'u-elena',
        createdAt: pastHourIso(900),
        lastUsedAt: null,
      },
    ],
    dismissedAlertIds: [],
    sessions: [],
  };
}

function loadDatabase(): StoredDatabase {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoredDatabase>;
      if (Array.isArray(parsed.users) && Array.isArray(parsed.dialogs)) {
        let dirty = false;
        if (!parsed.brandSubtitle) {
          parsed.brandSubtitle = 'Команда продаж';
          dirty = true;
        }
        if (!parsed.accentColor || !VALID_ACCENT_COLORS.includes(parsed.accentColor)) {
          parsed.accentColor = 'red';
          dirty = true;
        }
        for (const u of parsed.users) {
          if (u.role === 'admin' && !u.passwordHash) {
            const pw = makeSaltedPassword(DEFAULT_ADMIN_PASSWORD);
            u.passwordSalt = pw.salt;
            u.passwordHash = pw.hash;
            dirty = true;
          } else if (u.passwordSalt === undefined) {
            u.passwordSalt = null;
            u.passwordHash = null;
            dirty = true;
          }
        }
        if (dirty) saveDatabase(parsed as StoredDatabase);
        return parsed as StoredDatabase;
      }
    }
  } catch (err) {
    console.warn('Не удалось прочитать workspace.json, создаём новое хранилище:', err);
  }
  const seed = createSeedData();
  saveDatabase(seed);
  return seed;
}

function saveDatabase(data: StoredDatabase) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

const db: StoredDatabase = loadDatabase();

const clientPresence = new Map<WebSocket, string>();

function getOnlineUserIds(): string[] {
  const ids = new Set<string>();
  for (const uid of clientPresence.values()) {
    ids.add(uid);
  }
  return Array.from(ids);
}

function getPublicWorkspaceState() {
  return {
    workspaceName: db.workspaceName,
    brandSubtitle: db.brandSubtitle,
    accentColor: db.accentColor,
    users: db.users.map(sanitizeUser),
    dialogs: db.dialogs,
    messages: db.messages,
    tasks: db.tasks,
    reminders: db.reminders,
    invites: db.invites.map(sanitizeInvite),
    dismissedAlertIds: db.dismissedAlertIds,
    onlineUserIds: getOnlineUserIds(),
  };
}

let wssRef: WebSocketServer | null = null;

function broadcast(event: string, payload: unknown) {
  if (!wssRef) return;
  const serialized = JSON.stringify({ event, payload });
  for (const client of wssRef.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
}

function broadcastPresence() {
  broadcast('presence:update', { onlineUserIds: getOnlineUserIds() });
}

function getAuthenticatedSession(req: express.Request): { session: StoredSession; user: StoredUser } | null {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const session = db.sessions.find((s) => s.token === token);
  if (!session) return null;
  const user = db.users.find((u) => u.id === session.userId && u.active);
  if (!user) return null;
  return { session, user };
}

function requireAuth(req: express.Request, res: express.Response): { session: StoredSession; user: StoredUser } | null {
  const auth = getAuthenticatedSession(req);
  if (!auth) {
    res.status(401).json({ error: 'Требуется вход в рабочее пространство.' });
    return null;
  }
  return auth;
}

function requireCanWrite(user: StoredUser, res: express.Response): boolean {
  if (user.role === 'viewer') {
    res.status(403).json({ error: 'У вашей ссылки права только на просмотр.' });
    return false;
  }
  return true;
}

function requireAdmin(user: StoredUser, res: express.Response): boolean {
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Действие доступно только администраторам.' });
    return false;
  }
  return true;
}

function issueSession(userId: string, inviteId: string | null): StoredSession {
  const session: StoredSession = {
    token: crypto.randomBytes(24).toString('hex'),
    userId,
    inviteId,
    createdAt: new Date().toISOString(),
  };
  db.sessions.push(session);
  // Keep session log bounded
  if (db.sessions.length > 200) {
    db.sessions.splice(0, db.sessions.length - 200);
  }
  saveDatabase(db);
  return session;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  const server = createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  wssRef = wss;

  wss.on('connection', (socket, req) => {
    try {
      const url = new URL(req.url || '/ws', 'http://localhost:3000');
      const token = url.searchParams.get('token') || '';
      const session = db.sessions.find((s) => s.token === token);
      if (session) {
        clientPresence.set(socket, session.userId);
        broadcastPresence();
      }
    } catch {
      // ignore malformed URL
    }

    socket.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg?.event === 'auth' && typeof msg.token === 'string') {
          const session = db.sessions.find((s) => s.token === msg.token);
          if (session) {
            clientPresence.set(socket, session.userId);
            broadcastPresence();
          }
        }
      } catch {
        // ignore invalid frames
      }
    });

    socket.on('close', () => {
      if (clientPresence.delete(socket)) {
        broadcastPresence();
      }
    });
  });

  // Public bootstrap: returns the 3 demo admins list (no sensitive data) for quick switching
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/public/profiles', (_req, res) => {
    const profiles = db.users
      .filter((u) => u.active && u.joinedViaInviteId === null)
      .map((u) => ({
        id: u.id,
        name: u.name,
        title: u.title,
        role: u.role,
        avatarUrl: u.avatarUrl,
        initials: u.initials,
        color: u.color,
        hasPassword: Boolean(u.passwordHash),
      }));
    res.json({
      workspaceName: db.workspaceName,
      brandSubtitle: db.brandSubtitle,
      accentColor: db.accentColor,
      profiles,
    });
  });

  // Create session as one of the workspace profiles (password strictly required for admins)
  app.post('/api/auth/select-profile', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const password = String(req.body?.password || '');
    const user = db.users.find((u) => u.id === userId && u.active);
    if (!user) {
      res.status(404).json({ error: 'Профиль не найден.' });
      return;
    }
    if (user.role === 'admin' && user.passwordHash) {
      if (!password) {
        res.status(401).json({ error: 'Введите пароль администратора.' });
        return;
      }
      if (!verifyPin(password, user.passwordSalt, user.passwordHash)) {
        res.status(401).json({ error: 'Неверный пароль администратора.' });
        return;
      }
    }
    const session = issueSession(user.id, user.joinedViaInviteId);
    res.json({
      sessionToken: session.token,
      user: sanitizeUser(user),
      joinedViaInvite: null,
    });
  });

  // Sign out (revoke current session token)
  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) {
      const idx = db.sessions.findIndex((s) => s.token === token);
      if (idx !== -1) {
        db.sessions.splice(idx, 1);
        saveDatabase(db);
      }
    }
    res.json({ ok: true });
  });

  // Change administrator password
  app.post('/api/auth/change-password', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth || !requireAdmin(auth.user, res)) return;

    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '').trim();
    const targetUserId = String(req.body?.targetUserId || auth.user.id).trim();
    const target = db.users.find((u) => u.id === targetUserId && u.active);
    if (!target || target.role !== 'admin') {
      res.status(404).json({ error: 'Администратор не найден.' });
      return;
    }
    if (auth.user.passwordHash && !verifyPin(currentPassword, auth.user.passwordSalt, auth.user.passwordHash)) {
      res.status(401).json({ error: 'Текущий пароль указан неверно.' });
      return;
    }
    if (newPassword.length < 4 || newPassword.length > 64) {
      res.status(400).json({ error: 'Новый пароль должен быть от 4 до 64 символов.' });
      return;
    }

    const next = makeSaltedPassword(newPassword);
    target.passwordSalt = next.salt;
    target.passwordHash = next.hash;
    saveDatabase(db);
    const clean = sanitizeUser(target);
    broadcast('user:updated', clean);
    res.json({ ok: true, user: clean });
  });

  // Update workspace branding & appearance settings (admin only)
  app.patch('/api/workspace/settings', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth || !requireAdmin(auth.user, res)) return;

    if (typeof req.body?.workspaceName === 'string') {
      const name = req.body.workspaceName.trim().slice(0, 40);
      if (!name) {
        res.status(400).json({ error: 'Название не может быть пустым.' });
        return;
      }
      db.workspaceName = name;
    }
    if (typeof req.body?.brandSubtitle === 'string') {
      db.brandSubtitle = req.body.brandSubtitle.trim().slice(0, 60);
    }
    if (VALID_ACCENT_COLORS.includes(req.body?.accentColor)) {
      db.accentColor = req.body.accentColor;
    }

    saveDatabase(db);
    const settings = {
      workspaceName: db.workspaceName,
      brandSubtitle: db.brandSubtitle,
      accentColor: db.accentColor,
    };
    broadcast('settings:updated', settings);
    res.json(settings);
  });

  // Verify current session
  app.get('/api/auth/me', (req, res) => {
    const auth = getAuthenticatedSession(req);
    if (!auth) {
      res.status(401).json({ error: 'Сессия не найдена.' });
      return;
    }
    const invite = auth.session.inviteId
      ? db.invites.find((i) => i.id === auth.session.inviteId) ?? null
      : null;
    res.json({
      sessionToken: auth.session.token,
      user: sanitizeUser(auth.user),
      joinedViaInvite: invite
        ? { id: invite.id, label: invite.label, role: invite.role }
        : null,
    });
  });

  // Public check of an invite link token
  app.get('/api/invites/check/:token', (req, res) => {
    const token = String(req.params.token || '').trim();
    const invite = db.invites.find((i) => i.token === token);
    if (!invite) {
      res.status(404).json({ valid: false, reason: 'not_found', message: 'Ссылка не найдена или удалена.' });
      return;
    }
    if (invite.revoked) {
      res.status(410).json({ valid: false, reason: 'revoked', message: 'Доступ по этой ссылке отозван.' });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ valid: false, reason: 'expired', message: 'Срок действия ссылки истёк.' });
      return;
    }
    if (invite.maxUses !== null && invite.usedCount >= invite.maxUses) {
      res.status(410).json({ valid: false, reason: 'limit_reached', message: 'Лимит переходов по ссылке исчерпан.' });
      return;
    }
    res.json({
      valid: true,
      workspaceName: db.workspaceName,
      brandSubtitle: db.brandSubtitle,
      accentColor: db.accentColor,
      invite: {
        id: invite.id,
        label: invite.label,
        role: invite.role,
        hasPin: Boolean(invite.pinHash),
        expiresAt: invite.expiresAt,
        maxUses: invite.maxUses,
        usedCount: invite.usedCount,
      },
    });
  });

  // Join workspace via invite token
  app.post('/api/invites/join', (req, res) => {
    const token = String(req.body?.token || '').trim();
    const name = String(req.body?.name || '').trim().slice(0, 60);
    const pin = String(req.body?.pin || '').trim();

    const invite = db.invites.find((i) => i.token === token);
    if (!invite || invite.revoked) {
      res.status(403).json({ error: 'Ссылка недействительна или была отозвана.' });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(403).json({ error: 'Срок действия ссылки истёк.' });
      return;
    }
    if (invite.maxUses !== null && invite.usedCount >= invite.maxUses) {
      res.status(403).json({ error: 'Лимит переходов по ссылке исчерпан.' });
      return;
    }
    if (invite.pinHash && !verifyPin(pin, invite.pinSalt, invite.pinHash)) {
      res.status(401).json({ error: 'Неверный код доступа (PIN).' });
      return;
    }
    if (name.length < 2) {
      res.status(400).json({ error: 'Укажите имя (минимум 2 символа).' });
      return;
    }

    const palette = ['#DC2626', '#9F1239', '#334155', '#0F766E', '#B45309'];
    const color = palette[db.users.length % palette.length];
    const user: StoredUser = {
      id: `u-${crypto.randomUUID().slice(0, 8)}`,
      name,
      title: invite.role === 'admin' ? 'Администратор (по ссылке)' : invite.role === 'manager' ? 'Менеджер (по ссылке)' : 'Наблюдатель',
      role: invite.role,
      avatarUrl: null,
      initials: makeInitials(name),
      color,
      email: `${name.toLowerCase().replace(/[^a-zа-я0-9]/gi, '').slice(0, 12) || 'guest'}@unis.local`,
      joinedViaInviteId: invite.id,
      passwordSalt: null,
      passwordHash: null,
      active: true,
    };

    invite.usedCount += 1;
    invite.lastUsedAt = new Date().toISOString();
    db.users.push(user);
    const session = issueSession(user.id, invite.id);
    const cleanUser = sanitizeUser(user);

    broadcast('user:created', cleanUser);
    broadcast('invite:updated', sanitizeInvite(invite));

    res.json({
      sessionToken: session.token,
      user: cleanUser,
      joinedViaInvite: {
        id: invite.id,
        label: invite.label,
        role: invite.role,
      },
    });
  });

  // Full workspace snapshot
  app.get('/api/workspace', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    res.json(getPublicWorkspaceState());
  });

  // Create new dialog
  app.post('/api/dialogs', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth || !requireCanWrite(auth.user, res)) return;

    const contactName = String(req.body?.contactName || '').trim().slice(0, 80);
    if (!contactName) {
      res.status(400).json({ error: 'Введите имя контакта или название чата.' });
      return;
    }
    const channel: ChatChannel = ['telegram', 'whatsapp', 'vk', 'internal'].includes(req.body?.channel)
      ? req.body.channel
      : 'telegram';
    const firstMessage = String(req.body?.initialMessage || '').trim().slice(0, 1200);
    const nowIso = new Date().toISOString();

    const dialog: StoredDialog = {
      id: `d-${crypto.randomUUID().slice(0, 8)}`,
      contactName,
      contactSubtitle: String(req.body?.contactSubtitle || '').trim().slice(0, 100) || 'Новый диалог',
      channel,
      status: 'open',
      assigneeId: String(req.body?.assigneeId || auth.user.id),
      unreadCount: 0,
      pinned: false,
      lastMessageText: firstMessage || 'Диалог создан',
      lastMessageAt: nowIso,
      phone: String(req.body?.phone || '').trim().slice(0, 40) || undefined,
      note: String(req.body?.note || '').trim().slice(0, 400) || undefined,
    };

    db.dialogs.unshift(dialog);

    if (firstMessage) {
      const message: StoredMessage = {
        id: `m-${crypto.randomUUID().slice(0, 8)}`,
        dialogId: dialog.id,
        senderType: 'admin',
        senderId: auth.user.id,
        senderName: auth.user.name,
        text: firstMessage,
        createdAt: nowIso,
      };
      db.messages.push(message);
      saveDatabase(db);
      broadcast('dialog:created', dialog);
      broadcast('message:created', message);
      res.status(201).json({ dialog, message });
      return;
    }

    saveDatabase(db);
    broadcast('dialog:created', dialog);
    res.status(201).json({ dialog });
  });

  // Update dialog metadata (assignee, status, pinned, note, unread reset)
  app.patch('/api/dialogs/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;

    const dialog = db.dialogs.find((d) => d.id === req.params.id);
    if (!dialog) {
      res.status(404).json({ error: 'Диалог не найден.' });
      return;
    }

    const body = req.body ?? {};
    const onlyMarkRead = Object.keys(body).length === 1 && body.unreadCount === 0;
    if (!onlyMarkRead && !requireCanWrite(auth.user, res)) return;

    if (typeof body.unreadCount === 'number' && body.unreadCount >= 0) {
      dialog.unreadCount = Math.floor(body.unreadCount);
    }
    if (typeof body.pinned === 'boolean') {
      dialog.pinned = body.pinned;
    }
    if (['open', 'waiting', 'closed'].includes(body.status)) {
      dialog.status = body.status;
    }
    if (typeof body.assigneeId === 'string' && db.users.some((u) => u.id === body.assigneeId)) {
      dialog.assigneeId = body.assigneeId;
    }
    if (typeof body.note === 'string') {
      dialog.note = body.note.slice(0, 600);
    }

    saveDatabase(db);
    broadcast('dialog:updated', dialog);
    res.json(dialog);
  });

  // Send message in dialog
  app.post('/api/messages', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth || !requireCanWrite(auth.user, res)) return;

    const dialogId = String(req.body?.dialogId || '').trim();
    const text = String(req.body?.text || '').trim().slice(0, 2000);
    const isInternalNote = Boolean(req.body?.isInternalNote);
    const dialog = db.dialogs.find((d) => d.id === dialogId);
    if (!dialog) {
      res.status(404).json({ error: 'Диалог не найден.' });
      return;
    }
    if (!text) {
      res.status(400).json({ error: 'Введите текст сообщения.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const message: StoredMessage = {
      id: `m-${crypto.randomUUID().slice(0, 8)}`,
      dialogId,
      senderType: 'admin',
      senderId: auth.user.id,
      senderName: auth.user.name,
      text,
      createdAt: nowIso,
      isInternalNote,
    };
    db.messages.push(message);

    dialog.lastMessageText = isInternalNote ? `Заметка: ${text}` : text;
    dialog.lastMessageAt = nowIso;
    dialog.unreadCount = 0;

    saveDatabase(db);
    broadcast('message:created', message);
    broadcast('dialog:updated', dialog);
    res.status(201).json(message);
  });

  // Create task
  app.post('/api/tasks', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth || !requireCanWrite(auth.user, res)) return;

    const title = String(req.body?.title || '').trim().slice(0, 140);
    if (!title) {
      res.status(400).json({ error: 'Укажите название задачи.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const assigneeId = db.users.some((u) => u.id === req.body?.assigneeId)
      ? req.body.assigneeId
      : auth.user.id;
    const priority: TaskPriority = ['high', 'medium', 'low'].includes(req.body?.priority)
      ? req.body.priority
      : 'medium';
    const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.dueDate || ''))
      ? String(req.body.dueDate)
      : toDateKey(new Date());
    const dueTime = /^\d{2}:\d{2}$/.test(String(req.body?.dueTime || ''))
      ? String(req.body.dueTime)
      : '18:00';

    const task: StoredTask = {
      id: `t-${crypto.randomUUID().slice(0, 8)}`,
      title,
      description: String(req.body?.description || '').trim().slice(0, 800),
      status: 'todo',
      priority,
      assigneeId,
      creatorId: auth.user.id,
      dialogId: typeof req.body?.dialogId === 'string' && db.dialogs.some((d) => d.id === req.body.dialogId)
        ? req.body.dialogId
        : null,
      dueDate,
      dueTime,
      remindMinutesBefore: Math.min(1440, Math.max(0, Number(req.body?.remindMinutesBefore) || 30)),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.tasks.unshift(task);
    saveDatabase(db);
    broadcast('task:created', task);
    res.status(201).json(task);
  });

  // Update task
  app.patch('/api/tasks/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth || !requireCanWrite(auth.user, res)) return;

    const task = db.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Задача не найдена.' });
      return;
    }

    const body = req.body ?? {};
    if (typeof body.title === 'string' && body.title.trim()) task.title = body.title.trim().slice(0, 140);
    if (typeof body.description === 'string') task.description = body.description.trim().slice(0, 800);
    if (['todo', 'in_progress', 'done'].includes(body.status)) task.status = body.status;
    if (['high', 'medium', 'low'].includes(body.priority)) task.priority = body.priority;
    if (typeof body.assigneeId === 'string' && db.users.some((u) => u.id === body.assigneeId)) {
      task.assigneeId = body.assigneeId;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(body.dueDate || ''))) task.dueDate = body.dueDate;
    if (/^\d{2}:\d{2}$/.test(String(body.dueTime || ''))) task.dueTime = body.dueTime;
    if (typeof body.remindMinutesBefore === 'number') {
      task.remindMinutesBefore = Math.min(1440, Math.max(0, Math.floor(body.remindMinutesBefore)));
    }
    task.updatedAt = new Date().toISOString();

    saveDatabase(db);
    broadcast('task:updated', task);
    res.json(task);
  });

  // Delete task
  app.delete('/api/tasks/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth || !requireCanWrite(auth.user, res)) return;

    const idx = db.tasks.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Задача не найдена.' });
      return;
    }
    const [removed] = db.tasks.splice(idx, 1);
    saveDatabase(db);
    broadcast('task:deleted', { id: removed.id });
    res.json({ ok: true, id: removed.id });
  });

  // Create calendar reminder
  app.post('/api/reminders', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth || !requireCanWrite(auth.user, res)) return;

    const title = String(req.body?.title || '').trim().slice(0, 140);
    if (!title) {
      res.status(400).json({ error: 'Укажите название события.' });
      return;
    }
    const type: ReminderType = ['call', 'meeting', 'deadline', 'followup'].includes(req.body?.type)
      ? req.body.type
      : 'meeting';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date || ''))
      ? String(req.body.date)
      : toDateKey(new Date());
    const time = /^\d{2}:\d{2}$/.test(String(req.body?.time || ''))
      ? String(req.body.time)
      : '10:00';

    const reminder: StoredReminder = {
      id: `r-${crypto.randomUUID().slice(0, 8)}`,
      title,
      description: String(req.body?.description || '').trim().slice(0, 600),
      type,
      date,
      time,
      assigneeId: db.users.some((u) => u.id === req.body?.assigneeId)
        ? req.body.assigneeId
        : auth.user.id,
      dialogId: typeof req.body?.dialogId === 'string' && db.dialogs.some((d) => d.id === req.body.dialogId)
        ? req.body.dialogId
        : null,
      remindMinutesBefore: Math.min(1440, Math.max(0, Number(req.body?.remindMinutesBefore) || 15)),
      completed: false,
      createdAt: new Date().toISOString(),
    };

    db.reminders.push(reminder);
    saveDatabase(db);
    broadcast('reminder:created', reminder);
    res.status(201).json(reminder);
  });

  // Update reminder
  app.patch('/api/reminders/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth || !requireCanWrite(auth.user, res)) return;

    const rem = db.reminders.find((r) => r.id === req.params.id);
    if (!rem) {
      res.status(404).json({ error: 'Событие не найдено.' });
      return;
    }
    if (typeof req.body?.completed === 'boolean') rem.completed = req.body.completed;
    if (typeof req.body?.title === 'string' && req.body.title.trim()) rem.title = req.body.title.trim().slice(0, 140);
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date || ''))) rem.date = req.body.date;
    if (/^\d{2}:\d{2}$/.test(String(req.body?.time || ''))) rem.time = req.body.time;

    saveDatabase(db);
    broadcast('reminder:updated', rem);
    res.json(rem);
  });

  // Delete reminder
  app.delete('/api/reminders/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth || !requireCanWrite(auth.user, res)) return;

    const idx = db.reminders.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Событие не найдено.' });
      return;
    }
    const [removed] = db.reminders.splice(idx, 1);
    saveDatabase(db);
    broadcast('reminder:deleted', { id: removed.id });
    res.json({ ok: true, id: removed.id });
  });

  // Mark alerts as read
  app.post('/api/alerts/dismiss', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;

    const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
    const set = new Set(db.dismissedAlertIds);
    for (const id of ids) {
      if (id.length <= 120) set.add(id);
    }
    db.dismissedAlertIds = Array.from(set).slice(-300);
    saveDatabase(db);
    broadcast('alerts:updated', { dismissedAlertIds: db.dismissedAlertIds });
    res.json({ dismissedAlertIds: db.dismissedAlertIds });
  });

  // Create invite link (admin only)
  app.post('/api/invites', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth || !requireAdmin(auth.user, res)) return;

    const label = String(req.body?.label || '').trim().slice(0, 100);
    if (!label) {
      res.status(400).json({ error: 'Укажите название или назначение ссылки.' });
      return;
    }
    const role: UserRole = ['admin', 'manager', 'viewer'].includes(req.body?.role)
      ? req.body.role
      : 'manager';
    const rawPin = String(req.body?.pin || '').trim();
    if (rawPin && (rawPin.length < 4 || rawPin.length > 12)) {
      res.status(400).json({ error: 'PIN-код должен быть от 4 до 12 символов.' });
      return;
    }

    const expiresInDays = Number(req.body?.expiresInDays);
    const expiresAt = Number.isFinite(expiresInDays) && expiresInDays > 0
      ? addDays(new Date(), Math.min(365, expiresInDays)).toISOString()
      : null;

    const rawMaxUses = req.body?.maxUses;
    const maxUses = rawMaxUses !== null && rawMaxUses !== '' && Number(rawMaxUses) > 0
      ? Math.min(500, Math.floor(Number(rawMaxUses)))
      : null;

    const pinSalt = rawPin ? crypto.randomBytes(16).toString('hex') : null;
    const pinHash = rawPin && pinSalt ? hashPin(rawPin, pinSalt) : null;

    const prefix = role === 'admin' ? 'adm' : role === 'manager' ? 'mgr' : 'view';
    const invite: StoredInvite = {
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      token: `${prefix}-${crypto.randomBytes(4).toString('hex')}`,
      label,
      role,
      pinSalt,
      pinHash,
      expiresAt,
      maxUses,
      usedCount: 0,
      revoked: false,
      createdById: auth.user.id,
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
    };

    db.invites.unshift(invite);
    saveDatabase(db);
    const clean = sanitizeInvite(invite);
    broadcast('invite:created', clean);
    res.status(201).json(clean);
  });

  // Revoke or restore invite link (admin only)
  app.patch('/api/invites/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth || !requireAdmin(auth.user, res)) return;

    const invite = db.invites.find((i) => i.id === req.params.id);
    if (!invite) {
      res.status(404).json({ error: 'Ссылка не найдена.' });
      return;
    }
    if (typeof req.body?.revoked === 'boolean') {
      invite.revoked = req.body.revoked;
    }
    saveDatabase(db);
    const clean = sanitizeInvite(invite);
    broadcast('invite:updated', clean);
    res.json(clean);
  });

  // Update user role (admin only, keeps at least 1 admin)
  app.patch('/api/users/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth || !requireAdmin(auth.user, res)) return;

    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Участник не найден.' });
      return;
    }
    const nextRole = req.body?.role;
    if (['admin', 'manager', 'viewer'].includes(nextRole)) {
      if (target.role === 'admin' && nextRole !== 'admin') {
        const remainingAdmins = db.users.filter((u) => u.active && u.role === 'admin' && u.id !== target.id);
        if (remainingAdmins.length === 0) {
          res.status(400).json({ error: 'В пространстве должен остаться хотя бы один администратор.' });
          return;
        }
      }
      target.role = nextRole;
    }
    if (typeof req.body?.name === 'string') {
      const nextName = req.body.name.trim().slice(0, 60);
      if (nextName.length < 2) {
        res.status(400).json({ error: 'Имя должно содержать минимум 2 символа.' });
        return;
      }
      target.name = nextName;
      target.initials = makeInitials(nextName);
      for (const msg of db.messages) {
        if (msg.senderType === 'admin' && msg.senderId === target.id) {
          msg.senderName = nextName;
        }
      }
    }
    if (typeof req.body?.title === 'string') {
      const nextTitle = req.body.title.trim().slice(0, 60);
      if (nextTitle) {
        target.title = nextTitle;
      }
    }
    saveDatabase(db);
    const clean = sanitizeUser(target);
    broadcast('user:updated', clean);
    res.json(clean);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/^(?!\/api\/|\/ws).*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Юнис CRM сервер запущен на http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Ошибка запуска сервера:', err);
  process.exit(1);
});
