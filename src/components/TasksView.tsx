import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Flame,
  MessageSquare,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  DialogItem,
  TaskItem,
  TaskStatus,
  WorkspaceUser,
} from '../types';
import { PRIORITY_LABELS, TASK_STATUS_LABELS } from '../types';
import {
  classifyTaskBucket,
  computeTaskCounts,
  formatShortDateRu,
  getRolePermissions,
  getTaskVisualState,
  isBurningTask,
} from '../utils/crmLogic';
import { Avatar } from './Avatar';

type TaskFilterTab = 'all' | 'mine' | 'overdue' | 'today' | 'upcoming' | 'done';

interface TasksViewProps {
  tasks: TaskItem[];
  dialogs: DialogItem[];
  users: WorkspaceUser[];
  currentUser: WorkspaceUser;
  onCreateTask: () => void;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onJumpToDialog: (dialogId: string) => void;
}

export function TasksView({
  tasks,
  dialogs,
  users,
  currentUser,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onJumpToDialog,
}: TasksViewProps) {
  const perms = getRolePermissions(currentUser.role);
  const [tab, setTab] = useState<TaskFilterTab>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const dialogMap = useMemo(() => new Map(dialogs.map((d) => [d.id, d])), [dialogs]);
  const counts = useMemo(() => computeTaskCounts(tasks, currentUser.id), [tasks, currentUser.id]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => {
        const bucket = classifyTaskBucket(t);
        if (tab === 'mine' && (t.assigneeId !== currentUser.id || t.status === 'done')) return false;
        if (tab === 'overdue' && bucket !== 'overdue') return false;
        if (tab === 'today' && bucket !== 'today') return false;
        if (tab === 'upcoming' && bucket !== 'upcoming') return false;
        if (tab === 'done' && bucket !== 'done') return false;
        if (assigneeFilter !== 'all' && t.assigneeId !== assigneeFilter) return false;
        if (q) {
          const dlg = t.dialogId ? dialogMap.get(t.dialogId)?.contactName ?? '' : '';
          if (!`${t.title} ${t.description} ${dlg}`.toLowerCase().includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if ((a.status === 'done') !== (b.status === 'done')) {
          return a.status === 'done' ? 1 : -1;
        }
        return `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`);
      });
  }, [tasks, tab, assigneeFilter, search, currentUser.id, dialogMap]);

  const tabs: Array<{ id: TaskFilterTab; label: string; count: number }> = [
    { id: 'all', label: 'Все', count: counts.all },
    { id: 'mine', label: 'Мои', count: counts.mine },
    { id: 'overdue', label: 'Просрочено', count: counts.overdue },
    { id: 'today', label: 'Сегодня', count: counts.today },
    { id: 'upcoming', label: 'Далее', count: counts.upcoming },
    { id: 'done', label: 'Готово', count: counts.done },
  ];

  return (
    <div className="custom-scroll h-full overflow-y-auto bg-[#F6F7F9] px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Header & primary action */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Задачи и поручения</h1>
            <p className="mt-1 text-xs text-slate-500">
              Отслеживайте сроки, назначайте ответственных и связывайте задачи с диалогами.
            </p>
          </div>
          {perms.canManageTasks && (
            <button
              type="button"
              onClick={onCreateTask}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-hover"
            >
              <Plus className="h-4 w-4" />
              Новая задача
            </button>
          )}
        </div>

        {/* Summary metrics strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              label: 'Пропущенные',
              value: counts.overdue,
              card: 'border-red-200 bg-red-50/60',
              tone: 'text-red-700',
            },
            {
              label: 'Текущие',
              value: counts.today + counts.upcoming,
              card: 'border-sky-200 bg-sky-50/60',
              tone: 'text-sky-700',
            },
            {
              label: 'Мои открытые',
              value: counts.mine,
              card: 'border-slate-200 bg-white',
              tone: 'text-slate-900',
            },
            {
              label: 'Готовые',
              value: counts.done,
              card: 'border-emerald-200 bg-emerald-50/60',
              tone: 'text-emerald-700',
            },
          ].map((stat) => (
            <div key={stat.label} className={`rounded-xl border px-4 py-3.5 ${stat.card}`}>
              <div className="text-xs font-medium text-slate-600">{stat.label}</div>
              <div className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${stat.tone}`}>
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        {/* Color legend */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-red-600" aria-hidden="true" />
            Пропущена
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" aria-hidden="true" />
            Текущая
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" aria-hidden="true" />
            Готова
          </span>
          <span className="inline-flex items-center gap-1 text-orange-600">
            <Flame className="h-3.5 w-3.5 fill-orange-500 text-orange-600" aria-hidden="true" />
            Горящая (срочная или пропущенная)
          </span>
        </div>

        {/* Main table container */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <div className="flex items-center gap-1 overflow-x-auto">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    tab === item.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      tab === item.id ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="relative flex-1 sm:w-52 sm:flex-none">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  aria-label="Поиск задач"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Найти задачу..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 outline-none focus:border-brand focus:bg-white"
                />
              </div>
              <select
                aria-label="Фильтр по исполнителю"
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-brand"
              >
                <option value="all">Все исполнители</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredTasks.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-semibold text-slate-800">Задач по выбранному фильтру нет</p>
              <p className="mt-1 text-xs text-slate-500">
                Попробуйте переключить вкладку или назначить новую задачу коллеге.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="w-10 px-4 py-2.5"></th>
                    <th className="px-3 py-2.5">Задача</th>
                    <th className="px-3 py-2.5">Исполнитель</th>
                    <th className="px-3 py-2.5">Срок</th>
                    <th className="px-3 py-2.5">Приоритет</th>
                    <th className="px-3 py-2.5">Статус</th>
                    <th className="w-12 px-4 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTasks.map((task) => {
                    const bucket = classifyTaskBucket(task);
                    const visualState = getTaskVisualState(task);
                    const burning = isBurningTask(task);
                    const assignee = userMap.get(task.assigneeId);
                    const linkedDialog = task.dialogId ? dialogMap.get(task.dialogId) : null;
                    const rowClass =
                      visualState === 'done'
                        ? 'border-l-4 border-l-emerald-500 bg-emerald-50/55 hover:bg-emerald-50/90'
                        : visualState === 'missed'
                          ? 'border-l-4 border-l-red-600 bg-red-50/65 hover:bg-red-50'
                          : 'border-l-4 border-l-sky-500 bg-sky-50/45 hover:bg-sky-50/80';
                    const priorityTone =
                      task.priority === 'high'
                        ? 'text-orange-700'
                        : task.priority === 'medium'
                          ? 'text-amber-700'
                          : 'text-slate-600';

                    return (
                      <tr key={task.id} className={`transition-colors ${rowClass}`}>
                        <td className="px-4 py-3 align-top">
                          <button
                            type="button"
                            disabled={!perms.canManageTasks}
                            onClick={() =>
                              void onUpdateTask(task.id, {
                                status: task.status === 'done' ? 'todo' : 'done',
                              })
                            }
                            aria-label={
                              task.status === 'done'
                                ? `Открыть заново: ${task.title}`
                                : `Завершить: ${task.title}`
                            }
                            className="mt-0.5 text-slate-400 transition-colors hover:text-brand disabled:opacity-50"
                          >
                            {task.status === 'done' ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <Circle className={`h-4 w-4 ${visualState === 'missed' ? 'text-red-500' : 'text-sky-600'}`} />
                            )}
                          </button>
                        </td>

                        <td className="px-3 py-3 align-top">
                          <div className="flex items-start gap-1.5">
                            {burning && (
                              <span
                                title="Горящая задача"
                                aria-label="Горящая задача"
                                className="mt-0.5 inline-flex shrink-0 items-center"
                              >
                                <Flame className="h-4 w-4 fill-orange-500 text-orange-600" />
                              </span>
                            )}
                            <p
                              className={`text-[13px] font-medium ${
                                task.status === 'done' ? 'text-emerald-900/60 line-through' : 'text-slate-900'
                              }`}
                            >
                              {task.title}
                            </p>
                          </div>
                          {task.description && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-slate-600">
                              {task.description}
                            </p>
                          )}
                          {linkedDialog && (
                            <button
                              type="button"
                              onClick={() => onJumpToDialog(linkedDialog.id)}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:text-brand-text"
                            >
                              <MessageSquare className="h-3 w-3" />
                              {linkedDialog.contactName}
                            </button>
                          )}
                        </td>

                        <td className="px-3 py-3 align-top">
                          {assignee ? (
                            <div className="flex items-center gap-2">
                              <Avatar
                                name={assignee.name}
                                initials={assignee.initials}
                                avatarUrl={assignee.avatarUrl}
                                color={assignee.color}
                                size="xs"
                              />
                              <span className="whitespace-nowrap text-xs text-slate-700">
                                {assignee.name.split(' ')[0]}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 align-top">
                          <div
                            className={`font-mono text-xs tabular-nums ${
                              visualState === 'missed'
                                ? 'font-semibold text-red-700'
                                : visualState === 'done'
                                  ? 'font-medium text-emerald-700'
                                  : 'font-medium text-sky-800'
                            }`}
                          >
                            {formatShortDateRu(task.dueDate)}, {task.dueTime}
                          </div>
                          <div
                            className={`mt-0.5 text-[11px] font-medium ${
                              visualState === 'missed'
                                ? 'text-red-600'
                                : visualState === 'done'
                                  ? 'text-emerald-600'
                                  : 'text-sky-700'
                            }`}
                          >
                            {visualState === 'missed'
                              ? 'Пропущена'
                              : visualState === 'done'
                                ? 'Готова'
                                : bucket === 'today'
                                  ? 'Сегодня · текущая'
                                  : 'Текущая'}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 align-top">
                          <div className="flex items-center gap-1.5">
                            <span className={`font-medium ${priorityTone}`}>
                              {PRIORITY_LABELS[task.priority]}
                            </span>
                            {perms.canManageTasks && task.status !== 'done' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void onUpdateTask(task.id, {
                                    priority: task.priority === 'high' ? 'medium' : 'high',
                                  })
                                }
                                title={
                                  task.priority === 'high'
                                    ? 'Снять отметку горящей задачи'
                                    : 'Отметить как горящую'
                                }
                                aria-label={
                                  task.priority === 'high'
                                    ? `Снять огонёк с задачи ${task.title}`
                                    : `Поставить огонёк на задачу ${task.title}`
                                }
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors ${
                                  task.priority === 'high'
                                    ? 'border-orange-300 bg-orange-100 text-orange-600'
                                    : 'border-slate-200 bg-white text-slate-400 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600'
                                }`}
                              >
                                <Flame
                                  className={`h-3.5 w-3.5 ${
                                    task.priority === 'high' ? 'fill-orange-500' : ''
                                  }`}
                                />
                              </button>
                            )}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 align-top">
                          <select
                            aria-label={`Статус задачи ${task.title}`}
                            disabled={!perms.canManageTasks}
                            value={task.status}
                            onChange={(e) =>
                              void onUpdateTask(task.id, { status: e.target.value as TaskStatus })
                            }
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 outline-none focus:border-brand disabled:bg-slate-50 disabled:text-slate-400"
                          >
                            {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((st) => (
                              <option key={st} value={st}>
                                {TASK_STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-4 py-3 text-right align-top">
                          {perms.canManageTasks && (
                            <button
                              type="button"
                              onClick={() => void onDeleteTask(task.id)}
                              aria-label={`Удалить задачу ${task.title}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-100 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
