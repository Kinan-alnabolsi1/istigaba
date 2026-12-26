import { History } from 'lucide-react';
import {
  LoadingSkeleton,
  Alert,
  Button,
  Card,
  CardTitle,
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@istigaba/web-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { pageSize, useAlerts, useAlert } from '../api/alerts.api';
import { AlertCircle } from './AlertCircle';
export function AlertHistory() {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const [id, select] = useState('');
  const history = useAlerts(page);
  const detail = useAlert(id);
  const record = detail.data;
  const time = (date: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(date),
    );
  return (
    <Card className="min-w-0">
      <CardTitle className="flex items-center gap-2">
        <History aria-hidden className="size-5" />
        {t('web:ops.alerts.history')}
      </CardTitle>
      {history.isPending && <LoadingSkeleton layout="list" rows={3} label={t('common:loading')} />}
      {history.isError && (
        <Alert tone="danger">
          {t('web:ops.alerts.loadError')}{' '}
          <Button variant="outline" onClick={() => void history.refetch()}>
            {t('common:retry')}
          </Button>
        </Alert>
      )}
      {history.data?.data.length === 0 && (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {t('web:ops.alerts.empty')}
        </p>
      )}
      <div className="divide-y divide-border max-h-[65vh] overflow-auto">
        {history.data?.data.map((a) => (
          <button
            type="button"
            key={a.id}
            onClick={() => select(a.id)}
            className="w-full rounded-md text-start py-4 px-3 flex flex-col gap-2 hover:bg-muted focus-visible:outline-ring focus-visible:-outline-offset-2 [overflow-wrap:anywhere]"
          >
            <span className="flex flex-wrap justify-between items-baseline gap-1">
              <bdi className="font-bold">{a.title}</bdi>
              <time className="text-xs text-muted-foreground" dateTime={a.created_at}>
                {time(a.created_at)}
              </time>
            </span>
            <span dir="auto" className="text-sm line-clamp-3">
              {a.hazard_description}
            </span>
            <span className="text-xs text-muted-foreground">
              {t('web:ops.alerts.range', { value: a.radius_m })} ·{' '}
              <bdi>{a.created_by.full_name}</bdi>
            </span>
          </button>
        ))}
      </div>
      {(page > 1 || (history.data?.meta.total ?? 0) > pageSize) && (
        <div className="mt-auto flex items-center justify-between">
          <Button
            size="sm"
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            {t('web:ops.alerts.newer')}
          </Button>
          {page}
          <Button
            size="sm"
            variant="outline"
            disabled={(history.data?.meta.total ?? 0) <= page * pageSize}
            onClick={() => setPage(page + 1)}
          >
            {t('web:ops.alerts.older')}
          </Button>
        </div>
      )}
      <Dialog
        open={!!id}
        onOpenChange={(open) => {
          if (!open) select('');
        }}
      >
        <DialogContent closeLabel={t('web:ops.alerts.close')} aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t('web:ops.alerts.details')}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            {detail.isError ? (
              <Alert tone="danger">{t('web:ops.alerts.loadError')}</Alert>
            ) : record ? (
              <div className="space-y-3 [overflow-wrap:anywhere]">
                <h3 dir="auto" className="font-bold">
                  {record.title}
                </h3>
                <p dir="auto" className="whitespace-pre-wrap">
                  {record.hazard_description}
                </p>
                <p className="text-sm text-muted-foreground">
                  <bdi>{record.created_by.full_name}</bdi> · {time(record.created_at)}
                </p>
                <div className="h-80">
                  <AlertCircle area={{ ...record.center, radius: record.radius_m }} />
                </div>
              </div>
            ) : (
              <LoadingSkeleton layout="detail" label={t('common:loading')} />
            )}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
