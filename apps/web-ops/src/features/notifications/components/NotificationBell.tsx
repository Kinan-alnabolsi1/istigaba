// Top-bar bell with the unread badge and a notification panel (FR-011, S6-D17). No design page for the panel
// ("no design, needs review"): it reuses the card and list styles. Text is shown as stored (S6-D9), each in
// its own direction. Unread rows have a dot plus a visually hidden "Unread" label, never colour alone.
import { LoadingSkeleton, Button, cn } from '@istigaba/web-ui';
import { Bell } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type AppNotification,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useMyNotifications,
} from '../api/notifications.api';

function badgeText(count: number): string {
  return count > 9 ? '9+' : String(count);
}

export function NotificationBell() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const query = useMyNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const unread = query.data?.meta.unread_count ?? 0;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const time = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language === 'ar' ? 'ar-SY' : 'en-GB', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));

  const onRow = (n: AppNotification) => {
    if (!n.is_read) markRead.mutate(n.id);
  };

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={
          unread > 0
            ? t('web:ops.notifications.openUnread', { count: unread })
            : t('web:ops.notifications.open')
        }
        onClick={() => setOpen((v) => !v)}
        className="relative grid size-11 cursor-pointer place-items-center rounded-md text-foreground transition-colors duration-150 hover:bg-state-hover aria-expanded:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 ? (
          <span
            aria-hidden
            className="absolute end-0 top-0 grid h-[18px] min-w-[18px] ring-2 ring-topbar place-items-center rounded-full bg-destructive px-1 text-[11px] font-bold text-destructive-foreground tabular-nums"
          >
            {badgeText(unread)}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          id={panelId}
          role="region"
          aria-label={t('web:ops.notifications.title')}
          className="absolute end-0 top-12 z-[1100] max-md:fixed max-md:inset-x-4 max-md:top-[min(9rem,24dvh)] max-md:mx-auto flex max-h-[70dvh] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-dialog-admin"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h2 className="text-base font-bold">{t('web:ops.notifications.title')}</h2>
            <Button
              variant="link"
              size="sm"
              disabled={unread === 0 || markAll.isPending}
              onClick={() => markAll.mutate()}
            >
              {t('web:ops.notifications.markAll')}
            </Button>
          </div>
          <div className="overflow-y-auto">
            {query.isPending ? (
              <LoadingSkeleton layout="list" rows={3} label={t('common:loading')} />
            ) : query.isError ? (
              <div className="flex flex-col items-start gap-2 p-4 text-sm">
                <p role="alert">{t('web:ops.notifications.loadError')}</p>
                <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
                  {t('web:ops.notifications.retry')}
                </Button>
              </div>
            ) : query.data.data.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">
                {t('web:ops.notifications.empty')}
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {query.data.data.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => onRow(n)}
                      className={cn(
                        'flex w-full gap-3 px-4 py-3 text-start hover:bg-state-hover focus-visible:outline-2 focus-visible:outline-ring',
                        !n.is_read && 'bg-surface-tint',
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          'mt-1.5 size-2 shrink-0 rounded-full',
                          n.is_read ? 'bg-transparent' : 'bg-primary',
                        )}
                      />
                      <span className="flex min-w-0 flex-col gap-0.5">
                        {!n.is_read ? (
                          <span className="sr-only">{t('web:ops.notifications.unread')}</span>
                        ) : null}
                        <span className="text-xs text-muted-foreground">
                          {t(`web:ops.notifications.types.${n.type}`)} · {time(n.created_at)}
                        </span>
                        <span dir="auto" className="text-sm font-bold">
                          {n.title}
                        </span>
                        {n.body ? (
                          <span dir="auto" className="text-sm text-muted-foreground">
                            {n.body}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
