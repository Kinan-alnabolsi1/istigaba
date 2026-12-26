// "Live · Updated HH:MM:SS" (design p02–p08 top bar, S6-D21): dot plus text, never colour alone.
import { cn } from '@istigaba/web-ui';
import { useTranslation } from 'react-i18next';
import { useRealtimeStore } from '../../../stores/realtime.store';

export function LiveIndicator() {
  const { t, i18n } = useTranslation();
  const status = useRealtimeStore((s) => s.status);
  const lastUpdatedAt = useRealtimeStore((s) => s.lastUpdatedAt);
  const connected = status === 'connected';
  // Not configured (e.g. the Prism mock) or signed out: nothing to show.
  if (status === 'idle') return null;
  const label =
    status === 'connected'
      ? t('web:ops.live.connected')
      : status === 'reconnecting'
        ? t('web:ops.live.reconnecting')
        : status === 'offline'
          ? t('web:ops.live.offline')
          : t('web:ops.live.connecting');
  const time =
    connected && lastUpdatedAt !== null
      ? new Intl.DateTimeFormat(i18n.language === 'ar' ? 'ar-SY' : 'en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }).format(lastUpdatedAt)
      : null;

  return (
    <div
      aria-live="polite"
      data-status={status}
      title={t('web:ops.live.label')}
      className="hidden items-center gap-2.5 md:flex md:me-1 text-xs"
    >
      <span
        aria-hidden
        className={cn(
          'size-2 shrink-0 rounded-full',
          connected
            ? 'bg-live-dot shadow-[0_0_0_4px_var(--color-live-halo)]'
            : 'border-2 border-muted-foreground bg-transparent',
        )}
      />
      <span className={cn('font-bold', connected ? 'text-live-fg' : 'text-muted-foreground')}>
        {label}
      </span>
      {time ? (
        <span className="hidden text-muted-foreground tabular-nums lg:inline">
          {t('web:ops.live.updated', { time })}
        </span>
      ) : null}
    </div>
  );
}
