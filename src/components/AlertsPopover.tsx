import { AlertCircle, Bell, CalendarClock, CheckCheck, MessageSquare } from 'lucide-react';
import type { AlertItem } from '../types';

interface AlertsPopoverProps {
  alerts: AlertItem[];
  onSelectAlert: (alert: AlertItem) => void;
  onDismissAll: () => void;
  onClose: () => void;
}

export function AlertsPopover({
  alerts,
  onSelectAlert,
  onDismissAll,
  onClose,
}: AlertsPopoverProps) {
  const unreadCount = alerts.filter((a) => !a.read).length;

  return (
    <div
      className="absolute right-0 top-full z-40 mt-2 w-[340px] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
      role="dialog"
      aria-label="Оповещения и напоминания"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-900">Оповещения</span>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            {unreadCount > 0 ? `${unreadCount} новых` : 'всё прочитано'}
          </span>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onDismissAll}
            className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-brand transition-colors hover:text-brand-text"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Прочитать всё
          </button>
        )}
      </div>

      <div className="custom-scroll max-h-[360px] divide-y divide-slate-100 overflow-y-auto">
        {alerts.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <Bell className="mx-auto mb-2 h-5 w-5 text-slate-300" />
            <p className="text-sm font-medium text-slate-700">Нет активных оповещений</p>
            <p className="mt-1 text-xs text-slate-500">
              Здесь появятся просроченные задачи, напоминания из календаря и новые сообщения.
            </p>
          </div>
        ) : (
          alerts.map((alert) => {
            const Icon =
              alert.kind === 'overdue_task'
                ? AlertCircle
                : alert.kind === 'unread_dialog'
                  ? MessageSquare
                  : CalendarClock;
            const toneClass =
              alert.severity === 'urgent'
                ? 'text-red-600'
                : alert.severity === 'warning'
                  ? 'text-amber-600'
                  : 'text-brand';
            const severityText =
              alert.severity === 'urgent'
                ? 'Срочно'
                : alert.severity === 'warning'
                  ? 'Скоро'
                  : 'Сообщение';

            return (
              <button
                key={alert.id}
                type="button"
                onClick={() => {
                  onSelectAlert(alert);
                  onClose();
                }}
                className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                  alert.read ? 'opacity-65' : 'bg-white'
                }`}
              >
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${toneClass}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium">
                    <span className={toneClass}>{severityText}</span>
                    {!alert.read && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-slate-500">Новое</span>
                      </>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs font-semibold text-slate-900">
                    {alert.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                    {alert.subtitle}
                  </p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
