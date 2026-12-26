import { History } from 'lucide-react';
// "Previous disclosures" (design Admin p09-p11): the latest identity.reveal audit rows — actor, short report
// id, time and reason. The audit log never holds the revealed identity, so neither does this panel. Shown
// only when the administrator also holds audit.view (the API enforces it).
import { Card } from '@istigaba/web-ui';
import { useTranslation } from 'react-i18next';
import { LoadError, Loading } from '../../../components/QueryState';
import { formatDateTime } from '../../../lib/format';
import { useRevealHistory } from '../api/identityReveal.api';

function shortId(id: string | null | undefined): string {
  return id ? `#${id.slice(0, 8).toUpperCase()}` : '—';
}

function isToday(iso: string): boolean {
  return new Date(iso).toDateString() === new Date().toDateString();
}

export function RevealHistoryPanel() {
  const { t } = useTranslation();
  const history = useRevealHistory(true);

  return (
    <Card className="flex min-w-0 flex-col gap-1 p-4 sm:p-5">
      <h2 className="flex items-center gap-2 text-base font-bold">
        <History aria-hidden className="size-5" />
        {t('web:admin.identityReveal.history.title')}
      </h2>
      <p className="text-xs text-muted-foreground">
        {t('web:admin.identityReveal.history.subtitle')}
      </p>
      {history.isPending ? (
        <Loading layout="list" rows={3} />
      ) : history.isError ? (
        <LoadError error={history.error} onRetry={() => void history.refetch()} />
      ) : history.data.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {t('web:admin.identityReveal.history.empty')}
        </p>
      ) : (
        <ul className="mt-3 flex max-h-[55dvh] flex-col overflow-y-auto wrap-anywhere">
          {history.data.map((entry) => {
            const time = formatDateTime(entry.created_at);
            return (
              <li
                key={entry.id}
                className="flex flex-col gap-1 border-b border-border py-3 last:border-b-0"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-bold">
                    {entry.actor?.full_name ?? t('web:admin.audit.system')} ·{' '}
                    <span dir="ltr">{shortId(entry.entity_id)}</span>
                  </p>
                  <p className="num text-xs text-muted-foreground">
                    {isToday(entry.created_at)
                      ? t('web:admin.identityReveal.history.today', { time: time.slice(11) })
                      : time}
                  </p>
                </div>
                {entry.reason ? (
                  <p className="text-sm text-muted-foreground">
                    <span dir="auto">{entry.reason}</span>
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
