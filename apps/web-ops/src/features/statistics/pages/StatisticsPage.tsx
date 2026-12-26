import type { operations, Schema } from '@istigaba/api-types';
import { LoadingSkeleton, Alert, Button, Card, Input } from '@istigaba/web-ui';
import { useQuery } from '@tanstack/react-query';
import {
  ClipboardList,
  Timer,
  CircleCheck,
  Inbox,
  FileDown,
  ListFilter,
  RotateCcw,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../../lib/api';
import { useCurrentUser } from '../../auth';
import { ExportPanel } from '../../exports';
import { HeatGrid } from '../components/HeatGrid';
import { Distribution } from '../components/Distribution';

const empty = { from: '', to: '', area: '', category: '' };
type Filters = NonNullable<operations['getStatisticsOverview']['parameters']['query']>;
function query(f: typeof empty): Filters {
  return {
    ...(f.from && { from: f.from + 'T00:00:00Z' }),
    ...(f.to && { to: f.to + 'T23:59:59.999999Z' }),
    ...(f.area.trim() && { administrative_area: f.area.trim() }),
    ...(f.category.trim() && { category: f.category.trim() }),
  };
}
function Indicators({
  data,
  mapped,
}: {
  data: Schema<'StatisticsOverview'>;
  mapped: number | undefined;
}) {
  const { t } = useTranslation();
  const seconds =
    data.avg_response_time_seconds == null ? null : Math.round(data.avg_response_time_seconds);
  const total = data.total_reports ?? 0;
  const closed = data.by_status?.closed ?? 0;
  const long = seconds !== null && seconds >= 3600;
  const duration =
    seconds === null
      ? null
      : [
          ...(long ? [Math.floor(seconds / 3600)] : []),
          String(Math.floor(seconds / 60) % 60).padStart(long ? 2 : 1, '0'),
          String(seconds % 60).padStart(2, '0'),
        ].join(':');
  const metrics = [
    [
      ClipboardList,
      t('web:ops.stats.total'),
      total,
      mapped !== undefined && mapped <= total
        ? t('web:ops.stats.mapCoverage', { mapped, total })
        : null,
    ],
    [Inbox, t('web:ops.stats.open'), total - closed, t('web:ops.stats.closed') + ' ' + closed],
    [
      Timer,
      t('web:ops.stats.average'),
      duration ?? t('web:ops.stats.na'),
      t('web:ops.stats.departure'),
    ],
    [
      CircleCheck,
      t('web:ops.stats.rate'),
      data.confirmation_rate == null
        ? t('web:ops.stats.na')
        : Math.round(data.confirmation_rate * 100) + '%',
      data.confirmation_rate == null ? t('web:ops.stats.reason') : null,
    ],
  ] as const;
  return (
    <>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(([Icon, label, value, description], i) => (
          <div
            key={label}
            className="flex flex-col gap-1 rounded-lg border border-border bg-card p-4"
          >
            <dt className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              <Icon className="size-4 shrink-0" aria-hidden />
              {label}
            </dt>
            <dd
              className={
                value === t('web:ops.stats.na')
                  ? 'text-xl font-bold leading-9 text-muted-foreground'
                  : 'text-3xl font-bold tabular-nums'
              }
            >
              <bdi>{value}</bdi>
              {i === 2 && seconds !== null && (
                <span className="ms-2 text-xs font-medium text-muted-foreground">
                  {t(long ? 'web:ops.stats.duration' : 'web:ops.stats.unit')}
                </span>
              )}
            </dd>
            {description && <dd className="text-xs text-muted-foreground">{description}</dd>}
          </div>
        ))}
      </dl>
      {!total && <p role="status">{t('web:ops.stats.empty')}</p>}
    </>
  );
}
export function StatisticsPage() {
  const { t } = useTranslation();
  const permissions = useCurrentUser().data?.permissions ?? [];
  const view = permissions.includes('statistics.view'),
    download = permissions.includes('report.export');
  const [exportOpen, setExportOpen] = useState(false);
  const [draft, setDraft] = useState(empty);
  const [applied, setApplied] = useState(empty);
  const invalid = !!draft.from && !!draft.to && draft.from > draft.to;
  const changed = view && JSON.stringify(draft) !== JSON.stringify(applied);
  const filters = query(view ? applied : draft);
  const overview = useQuery({
    queryKey: ['operations', 'statistics', 'overview', filters],
    queryFn: () => api.request('get', '/operations/statistics/overview', { query: filters }),
    enabled: view,
    retry: false,
  });
  const grid = useQuery({
    queryKey: ['operations', 'statistics', 'heatmap', filters],
    queryFn: () => api.request('get', '/operations/statistics/heatmap', { query: filters }),
    enabled: view,
    retry: false,
  });
  if (!view && !download) return <Alert tone="danger">{t('errors:forbidden')}</Alert>;
  const error = view && (overview.isError || grid.isError);
  const data = view && !overview.isError ? overview.data : undefined;
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <form
          className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            if (!invalid) setApplied(draft);
          }}
        >
          {(['from', 'to', 'area', 'category'] as const).map((name) => (
            <label key={name} className="min-w-0 space-y-1 text-sm font-semibold">
              {t(`web:ops.stats.${name}`)}
              <Input
                type={name === 'from' || name === 'to' ? 'date' : 'text'}
                placeholder={t('web:ops.stats.all')}
                maxLength={name === 'category' ? 50 : 100}
                value={draft[name]}
                onChange={(e) => setDraft({ ...draft, [name]: e.target.value })}
              />
            </label>
          ))}
          <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-1">
            {view && (
              <Button type="submit" disabled={invalid}>
                <ListFilter aria-hidden className="size-4" />
                {t('web:ops.stats.apply')}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDraft(empty);
                setApplied(empty);
              }}
            >
              <RotateCcw aria-hidden className="size-4" />
              {t('web:ops.stats.reset')}
            </Button>
            {view && download && (
              <Button
                type="button"
                variant="outline"
                aria-expanded={exportOpen}
                aria-controls="stats-export"
                onClick={() => setExportOpen(!exportOpen)}
              >
                <FileDown aria-hidden className="size-4" />
                {t('web:ops.stats.export')}
              </Button>
            )}
          </div>
        </form>
        {invalid && <p role="alert">{t('web:ops.stats.range')}</p>}
      </Card>
      {download && (
        <div id="stats-export" hidden={view && !exportOpen}>
          <ExportPanel filters={filters} disabled={invalid || changed} />
        </div>
      )}
      {view && overview.isLoading && <LoadingSkeleton layout="stats" label={t('common:loading')} />}
      {error && (
        <Alert tone="danger">
          {t('web:ops.stats.error')}{' '}
          <Button
            onClick={() => {
              void overview.refetch();
              void grid.refetch();
            }}
          >
            {t('web:ops.stats.retry')}
          </Button>
        </Alert>
      )}
      {data && (
        <Indicators
          data={data}
          mapped={
            grid.isError ? undefined : grid.data?.cells.reduce((n, cell) => n + cell.count, 0)
          }
        />
      )}
      {view && !overview.isLoading && grid.isLoading && (
        <LoadingSkeleton layout="map" className="h-80" label={t('common:loading')} />
      )}
      {view && !grid.isError && grid.data && (
        <HeatGrid key={JSON.stringify(filters)} data={grid.data} />
      )}
      {data && !!data.total_reports && (
        <div className="grid gap-4 md:grid-cols-2">
          {(['category', 'severity', 'status', 'source'] as const).map((kind) => (
            <Distribution key={kind} kind={kind} values={data[`by_${kind}`]} />
          ))}
        </div>
      )}
    </div>
  );
}
