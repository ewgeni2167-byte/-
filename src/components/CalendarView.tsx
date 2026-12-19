import { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  Flame,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  CalendarReminder,
  TaskItem,
  WorkspaceUser,
} from '../types';
import { REMINDER_TYPE_LABELS } from '../types';
import {
  MONTHS_FULL_RU,
  WEEKDAYS_SHORT_RU,
  buildMonthGrid,
  formatShortDateRu,
  generateIcsEvent,
  getRolePermissions,
  getTaskVisualState,
  isBurningTask,
  toDateKey,
} from '../utils/crmLogic';

interface CalendarViewProps {
  reminders: CalendarReminder[];
  tasks: TaskItem[];
  users: WorkspaceUser[];
  currentUser: WorkspaceUser;
  onOpenNewReminder: (dateKey: string) => void;
  onToggleReminder: (rem: CalendarReminder) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
  onToggleTask: (task: TaskItem) => Promise<void>;
}

export function CalendarView({
  reminders,
  tasks,
  users,
  currentUser,
  onOpenNewReminder,
  onToggleReminder,
  onDeleteReminder,
  onToggleTask,
}: CalendarViewProps) {
  const perms = getRolePermissions(currentUser.role);
  const now = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState(toDateKey(now));

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth, now), [viewYear, viewMonth, now]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, { reminders: CalendarReminder[]; tasks: TaskItem[] }>();
    for (const r of reminders) {
      const entry = map.get(r.date) ?? { reminders: [], tasks: [] };
      entry.reminders.push(r);
      map.set(r.date, entry);
    }
    for (const t of tasks) {
      const entry = map.get(t.dueDate) ?? { reminders: [], tasks: [] };
      entry.tasks.push(t);
      map.set(t.dueDate, entry);
    }
    return map;
  }, [reminders, tasks]);

  const selectedDayData = eventsByDate.get(selectedDateKey) ?? { reminders: [], tasks: [] };

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDateKey(toDateKey(now));
  };

  const handleExportIcs = (rem: CalendarReminder) => {
    const content = generateIcsEvent({
      id: rem.id,
      title: rem.title,
      description: rem.description || REMINDER_TYPE_LABELS[rem.type],
      date: rem.date,
      time: rem.time,
      remindMinutesBefore: rem.remindMinutesBefore,
    });
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `unis-${rem.date}-${rem.id}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="custom-scroll h-full overflow-y-auto bg-[#F6F7F9] px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Календарь и оповещения</h1>
            <p className="mt-1 text-xs text-slate-500">
              Общее расписание звонков, встреч и дедлайнов с экспортом в файл напоминаний (.ics).
            </p>
          </div>
          {perms.canManageReminders && (
            <button
              type="button"
              onClick={() => onOpenNewReminder(selectedDateKey)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-hover"
            >
              <Plus className="h-4 w-4" />
              Добавить событие
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_330px]">
          {/* Month grid */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  {MONTHS_FULL_RU[viewMonth]} {viewYear}
                </h2>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleGoToday}
                  className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Сегодня
                </button>
                <button
                  type="button"
                  onClick={goPrevMonth}
                  aria-label="Предыдущий месяц"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={goNextMonth}
                  aria-label="Следующий месяц"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/70">
              {WEEKDAYS_SHORT_RU.map((day, i) => (
                <div
                  key={day}
                  className={`px-2 py-2 text-center text-[11px] font-semibold ${
                    i >= 5 ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
              {cells.map((cell) => {
                const dayData = eventsByDate.get(cell.dateKey);
                const totalItems = (dayData?.reminders.length ?? 0) + (dayData?.tasks.length ?? 0);
                const isSelected = cell.dateKey === selectedDateKey;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(cell.dateKey)}
                    className={`flex min-h-[78px] flex-col items-start p-1.5 text-left transition-colors sm:min-h-[92px] sm:p-2 ${
                      !cell.inCurrentMonth ? 'bg-slate-50/50 text-slate-400' : 'bg-white text-slate-800'
                    } ${isSelected ? 'ring-2 ring-inset ring-brand' : 'hover:bg-slate-50'}`}
                  >
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-semibold tabular-nums ${
                        cell.isToday
                          ? 'bg-brand text-white'
                          : isSelected
                            ? 'text-brand-text'
                            : cell.isWeekend
                              ? 'text-slate-400'
                              : 'text-slate-700'
                      }`}
                    >
                      {cell.dayOfMonth}
                    </span>

                    <div className="mt-1 w-full space-y-0.5 overflow-hidden">
                      {dayData?.reminders.slice(0, 2).map((r) => (
                        <div
                          key={r.id}
                          className={`truncate rounded px-1 py-0.5 text-[10px] font-medium ${
                            r.completed
                              ? 'text-slate-400 line-through'
                              : 'bg-brand-soft text-brand-text'
                          }`}
                        >
                          <span className="font-mono tabular-nums">{r.time}</span> {r.title}
                        </div>
                      ))}
                      {dayData?.tasks.slice(0, 1).map((t) => {
                        const vs = getTaskVisualState(t);
                        const burning = isBurningTask(t);
                        const chipClass =
                          vs === 'done'
                            ? 'bg-emerald-50 text-emerald-700/80 line-through'
                            : vs === 'missed'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-sky-100 text-sky-900';
                        return (
                          <div
                            key={t.id}
                            className={`flex items-center gap-0.5 truncate rounded px-1 py-0.5 text-[10px] font-medium ${chipClass}`}
                          >
                            {burning && (
                              <Flame className="h-2.5 w-2.5 shrink-0 fill-orange-500 text-orange-600" />
                            )}
                            <span className="truncate">{t.title}</span>
                          </div>
                        );
                      })}
                      {totalItems > 3 && (
                        <div className="px-1 font-mono text-[10px] tabular-nums text-slate-500">
                          +{totalItems - 3} ещё
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected day agenda */}
          <aside className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  План на {formatShortDateRu(selectedDateKey)}
                </h2>
                <p className="font-mono text-[11px] tabular-nums text-slate-500">
                  Событий: {selectedDayData.reminders.length} · Задач: {selectedDayData.tasks.length}
                </p>
              </div>
              {perms.canManageReminders && (
                <button
                  type="button"
                  onClick={() => onOpenNewReminder(selectedDateKey)}
                  aria-label="Добавить событие на выбранный день"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-colors hover:bg-brand-soft hover:text-brand-text"
                >
                  <Plus className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="custom-scroll flex-1 divide-y divide-slate-100 overflow-y-auto p-4">
              {selectedDayData.reminders.length === 0 && selectedDayData.tasks.length === 0 ? (
                <div className="py-10 text-center">
                  <BellRing className="mx-auto mb-2 h-5 w-5 text-slate-300" />
                  <p className="text-xs font-medium text-slate-700">На этот день ничего не запланировано</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Добавьте звонок, встречу или напоминание команде.
                  </p>
                </div>
              ) : (
                <>
                  {selectedDayData.reminders
                    .sort((a, b) => a.time.localeCompare(b.time))
                    .map((rem) => {
                      const assignee = userMap.get(rem.assigneeId);
                      return (
                        <div key={rem.id} className="space-y-1.5 py-3 first:pt-0">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              disabled={!perms.canManageReminders}
                              onClick={() => void onToggleReminder(rem)}
                              aria-label={rem.completed ? `Вернуть напоминание ${rem.title}` : `Отметить выполненным ${rem.title}`}
                              className="flex flex-1 items-start gap-2 text-left disabled:opacity-70"
                            >
                              {rem.completed ? (
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                              ) : (
                                <Circle className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                              )}
                              <div className="min-w-0">
                                <p
                                  className={`text-xs font-semibold ${
                                    rem.completed ? 'text-slate-400 line-through' : 'text-slate-900'
                                  }`}
                                >
                                  {rem.title}
                                </p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                  <span className="font-mono tabular-nums">{rem.time}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{REMINDER_TYPE_LABELS[rem.type]}</span>
                                  {assignee && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{assignee.name.split(' ')[0]}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </button>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleExportIcs(rem)}
                                title="Скачать напоминание для календаря (.ics)"
                                aria-label={`Скачать .ics для ${rem.title}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              {perms.canManageReminders && (
                                <button
                                  type="button"
                                  onClick={() => void onDeleteReminder(rem.id)}
                                  aria-label={`Удалить событие ${rem.title}`}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                          {rem.description && (
                            <p className="pl-6 text-[11px] leading-relaxed text-slate-500">
                              {rem.description}
                            </p>
                          )}
                          <p className="pl-6 text-[11px] text-slate-400 tabular-nums">
                            Оповещение за {rem.remindMinutesBefore} мин
                          </p>
                        </div>
                      );
                    })}

                  {selectedDayData.tasks.map((task) => {
                    const vs = getTaskVisualState(task);
                    const burning = isBurningTask(task);
                    const boxClass =
                      vs === 'done'
                        ? 'border-l-emerald-500 bg-emerald-50/60 border-emerald-200/70'
                        : vs === 'missed'
                          ? 'border-l-red-600 bg-red-50/65 border-red-200/80'
                          : 'border-l-sky-500 bg-sky-50/55 border-sky-200/70';
                    return (
                      <div
                        key={task.id}
                        className={`my-2 flex items-start gap-2 rounded-lg border border-l-4 p-2.5 ${boxClass}`}
                      >
                        <button
                          type="button"
                          disabled={!perms.canManageTasks}
                          onClick={() => void onToggleTask(task)}
                          aria-label={task.status === 'done' ? `Вернуть задачу ${task.title}` : `Выполнить задачу ${task.title}`}
                          className="mt-0.5 shrink-0 disabled:opacity-60"
                        >
                          {task.status === 'done' ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Circle className={`h-4 w-4 ${vs === 'missed' ? 'text-red-500' : 'text-sky-600'}`} />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-start gap-1">
                            {burning && (
                              <Flame className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-orange-500 text-orange-600" />
                            )}
                            <p
                              className={`text-xs font-medium ${
                                task.status === 'done' ? 'text-emerald-900/60 line-through' : 'text-slate-900'
                              }`}
                            >
                              {task.title}
                            </p>
                          </div>
                          <p
                            className={`mt-0.5 text-[11px] font-medium tabular-nums ${
                              vs === 'missed'
                                ? 'text-red-700'
                                : vs === 'done'
                                  ? 'text-emerald-700'
                                  : 'text-sky-800'
                            }`}
                          >
                            {vs === 'missed' ? 'Пропущена' : vs === 'done' ? 'Готова' : 'Текущая'} · срок {task.dueTime}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
