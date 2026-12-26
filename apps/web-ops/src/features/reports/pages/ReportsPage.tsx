// Reports list with filters and sort (design p03, FR-020, FR-022). Filter state is local UI state; the
// rows are server state in TanStack Query.
import { LoadingSkeleton, Alert, Button, Card, Pagination } from '@istigaba/web-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  EMPTY_FILTERS,
  REPORTS_PER_PAGE,
  type ReportFilters as Filters,
  useOperationsReports,
} from '../api/reports.api';
import { ReportFilters } from '../components/ReportFilters';
import { ReportsTable } from '../components/ReportsTable';

export function ReportsPage() {
  const { t, i18n } = useTranslation();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const query = useOperationsReports(filters);
  const total = query.data?.meta.total ?? 0;
  const first = total === 0 ? 0 : (filters.page - 1) * REPORTS_PER_PAGE + 1;
  const last = Math.min(filters.page * REPORTS_PER_PAGE, total);
  const number = (n: number) =>
    new Intl.NumberFormat(i18n.language === 'ar' ? 'ar-SY' : 'en-GB').format(n);

  return (
    <div className="flex flex-col gap-4">
      <ReportFilters value={filters} onChange={setFilters} />
      {query.isError ? (
        <Alert tone="danger" role="alert" className="flex items-center justify-between gap-3">
          <span>{t('web:ops.list.loadError')}</span>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t('web:ops.list.retry')}
          </Button>
        </Alert>
      ) : null}
      <Card className="min-w-0 gap-0 overflow-hidden p-0">
        {query.isLoading || query.isPlaceholderData ? (
          <LoadingSkeleton label={t('common:loading')} rows={REPORTS_PER_PAGE} />
        ) : (
          <>
            <div className="min-w-0">
              {query.data && query.data.data.length === 0 ? (
                <p className="p-8 text-center text-muted-foreground">{t('web:ops.list.empty')}</p>
              ) : (
                <ReportsTable reports={query.data?.data ?? []} />
              )}
            </div>
            <Pagination
              summary={t('web:ops.list.showing', {
                from: number(first),
                to: number(last),
                total: number(total),
              })}
              previousLabel={t('web:ops.list.previous')}
              nextLabel={t('web:ops.list.next')}
              hasPrevious={filters.page > 1}
              hasNext={last < total}
              onPrevious={() => setFilters({ ...filters, page: filters.page - 1 })}
              onNext={() => setFilters({ ...filters, page: filters.page + 1 })}
            />
          </>
        )}
      </Card>
    </div>
  );
}
