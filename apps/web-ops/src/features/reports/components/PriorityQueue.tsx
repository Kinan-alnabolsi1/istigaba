// Priority queue (design p02, FR-022). Advisory order from the API; every card stays clickable so the
// dispatcher's choice always wins. Chips narrow the already-loaded open reports on the client.
import { cn } from '@istigaba/web-ui';
import { Clock, Info, ListOrdered } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { type ReportSummary } from '../api/reports.api';
import { formatScore, formatWaiting } from '../lib/format';
import { ReporterLabel } from './ReporterLabel';
import { SeverityBadge } from './SeverityBadge';
import { StatusBadge } from './StatusBadge';

type Chip = 'all' | 'awaitingReview' | 'criticalHigh' | 'withUnit';

const MATCH: Record<Chip, (r: ReportSummary) => boolean> = {
  all: () => true,
  awaitingReview: (r) => r.status === 'received',
  criticalHigh: (r) => r.severity === 'critical' || r.severity === 'high',
  withUnit: (r) => r.status === 'assigned' || r.status === 'en_route' || r.status === 'on_site',
};

export interface PriorityQueueProps {
  reports: ReportSummary[];
  total: number;
  selectedId?: string | undefined;
  onSelect?: (id: string) => void;
}

export function PriorityQueue({ reports, total, selectedId, onSelect }: PriorityQueueProps) {
  const { t, i18n } = useTranslation();
  const [chip, setChip] = useState<Chip>('all');
  const visible = reports.filter(MATCH[chip]);
  const listRef = useRef<HTMLOListElement>(null);

  // A marker picked on the map brings its card into view (design p02: one shared selection).
  useEffect(() => {
    if (!selectedId) return;
    listRef.current
      ?.querySelector(`[data-report-id="${CSS.escape(selectedId)}"]`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedId]);

  return (
    <section aria-labelledby="queue-title" className="flex min-h-0 min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="queue-title" className="flex items-center gap-2 text-base font-bold">
          <ListOrdered aria-hidden className="size-5" />
          {t('web:ops.queue.title')}
        </h2>
        <span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold text-muted-foreground">
          {t('web:ops.queue.count', { count: total })}
        </span>
      </div>
      <div
        role="group"
        aria-label={t('web:ops.queue.filtersLabel')}
        className="grid grid-cols-2 gap-2"
      >
        {(Object.keys(MATCH) as Chip[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={chip === key}
            onClick={() => setChip(key)}
            className={cn(
              'min-h-11 md:min-h-9 rounded-md border px-2 py-1 text-sm font-bold transition-colors',
              chip === key
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card hover:bg-muted',
            )}
          >
            {t(`web:ops.queue.${key}`)}
          </button>
        ))}
      </div>
      <p className="flex gap-2 text-xs leading-5 text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t('web:ops.queue.hint')}
      </p>
      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {t('web:ops.queue.empty')}
        </p>
      ) : (
        <ol ref={listRef} className="flex min-h-0 flex-col gap-3 overflow-y-auto pe-1">
          {visible.map((report) => {
            const score = formatScore(report.priority_score, i18n.language);
            const waiting = formatWaiting(report.waiting_seconds);
            return (
              <li key={report.id} data-report-id={report.id}>
                <Link
                  to={`/reports/${report.id}`}
                  onMouseEnter={() => onSelect?.(report.id)}
                  onFocus={() => onSelect?.(report.id)}
                  aria-current={selectedId === report.id ? 'true' : undefined}
                  className={cn(
                    'grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 rounded-lg border bg-card p-3 wrap-anywhere text-start transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring',
                    selectedId === report.id
                      ? 'border-primary ring-1 ring-inset ring-primary'
                      : 'border-border',
                  )}
                >
                  <div className="row-span-3 flex min-w-14 flex-col items-center justify-center rounded-md bg-muted p-1 text-center">
                    <div className="text-xl font-bold tabular-nums">{score ?? '—'}</div>
                    <div className="text-xs text-muted-foreground">
                      {t('web:ops.queue.priority')}
                    </div>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold">
                      <bdi>{report.report_type.name}</bdi>
                      {report.location_text ? (
                        <>
                          {' '}
                          · <bdi>{report.location_text}</bdi>
                        </>
                      ) : null}
                    </span>
                    <SeverityBadge severity={report.severity} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge status={report.status} />
                    {waiting ? (
                      <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                        <Clock className="size-4" aria-hidden />
                        {t('web:ops.queue.waiting', { time: waiting })}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ReporterLabel reporter={report.reporter} />
                    <span className="text-sm text-muted-foreground">
                      {t(`reports:source.${report.source}`)}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
