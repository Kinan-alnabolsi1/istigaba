// Status history (design p04/p05): a vertical rail with one dot per change. Past steps are filled dots,
// the current status is a ring. Each row shows the status, the time at the row end, and who made the
// change (staff role and name, or System). Notes are user text and keep their own direction.
import { cn } from '@istigaba/web-ui';
import { useTranslation } from 'react-i18next';
import type { ReportDetail } from '../api/reports.api';
import { formatTime } from '../lib/format';

const ROLE_KEY: Record<string, string> = {
  Dispatcher: 'dispatcher',
  'Field Unit Representative': 'fieldUnit',
  'System Administrator': 'admin',
};

export function ReportTimeline({ entries }: { entries: ReportDetail['timeline'] }) {
  const { t, i18n } = useTranslation();
  return (
    <ol className="flex flex-col">
      {entries.map((entry, index) => {
        const last = index === entries.length - 1;
        const role = ROLE_KEY[entry.changed_by_role];
        return (
          <li key={`${entry.changed_at}-${index}`} className="relative flex gap-3 pb-5 last:pb-0">
            {!last ? (
              <span className="absolute start-[7px] top-4 bottom-0 w-0.5 bg-border" aria-hidden />
            ) : null}
            <span
              className={cn(
                'relative mt-1 size-4 shrink-0 rounded-full border-[3px] border-primary',
                last ? 'bg-card' : 'bg-primary',
              )}
              aria-hidden
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-bold">{t(`reports:status.${entry.status}`)}</span>
                <time
                  dateTime={entry.changed_at}
                  className="text-sm text-muted-foreground tabular-nums"
                >
                  {formatTime(entry.changed_at, i18n.language)}
                </time>
              </div>
              <span className="text-sm text-muted-foreground">
                {entry.changed_by && role ? (
                  <>
                    {t(`web:ops.detail.roles.${role}`)} · <bdi>{entry.changed_by.full_name}</bdi>
                  </>
                ) : (
                  t('web:ops.detail.system')
                )}
              </span>
              {entry.note ? (
                <span dir="auto" className="text-sm text-start whitespace-pre-wrap">
                  {entry.note}
                </span>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
