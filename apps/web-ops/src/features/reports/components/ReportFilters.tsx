// Filters and sort (design p03, FR-020). Every control has a visible label.
import { Button, Card, Input, Label, NativeSelect } from '@istigaba/web-ui';
import { useTranslation } from 'react-i18next';
import {
  EMPTY_FILTERS,
  OPEN_STATUSES,
  type ReportFilters as Filters,
  useReportCategories,
} from '../api/reports.api';

const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
const SOURCES = ['sos', 'manual', 'ai_bot'] as const;

export function ReportFilters({
  value,
  onChange,
}: {
  value: Filters;
  onChange: (next: Filters) => void;
}) {
  const { t } = useTranslation();
  const categories = useReportCategories();
  const set = <K extends keyof Filters>(key: K, v: Filters[K]) =>
    onChange({ ...value, [key]: v, page: 1 });

  return (
    <Card className="p-4">
      <form
        aria-label={t('web:ops.list.filtersLabel')}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-7"
        onSubmit={(e) => e.preventDefault()}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="f-status">{t('web:ops.list.status')}</Label>
          <NativeSelect
            id="f-status"
            value={value.status}
            onChange={(e) => set('status', e.target.value as Filters['status'])}
          >
            <option value="">{t('web:ops.list.allStatuses')}</option>
            <option value="open">{t('web:ops.list.openStatuses')}</option>
            {[...OPEN_STATUSES, 'closed' as const].map((s) => (
              <option key={s} value={s}>
                {t(`reports:status.${s}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="f-category">{t('web:ops.list.category')}</Label>
          <NativeSelect
            id="f-category"
            value={value.category}
            onChange={(e) => set('category', e.target.value)}
          >
            <option value="">{t('web:ops.list.allCategories')}</option>
            {(categories.data ?? []).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="f-severity">{t('web:ops.list.severity')}</Label>
          <NativeSelect
            id="f-severity"
            value={value.severity}
            onChange={(e) => set('severity', e.target.value as Filters['severity'])}
          >
            <option value="">{t('web:ops.list.any')}</option>
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {t(`reports:severity.${s}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="f-source">{t('web:ops.list.source')}</Label>
          <NativeSelect
            id="f-source"
            value={value.source}
            onChange={(e) => set('source', e.target.value as Filters['source'])}
          >
            <option value="">{t('web:ops.list.any')}</option>
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {t(`reports:source.${s}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="f-area">{t('web:ops.list.area')}</Label>
          <Input
            id="f-area"
            value={value.area}
            placeholder={t('web:ops.list.areaPlaceholder')}
            onChange={(e) => set('area', e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="f-from">{t('web:ops.list.from')}</Label>
          <Input
            id="f-from"
            type="datetime-local"
            value={value.from}
            onChange={(e) => set('from', e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="f-to">{t('web:ops.list.to')}</Label>
          <Input
            id="f-to"
            type="datetime-local"
            value={value.to}
            onChange={(e) => set('to', e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5 lg:col-span-6">
          <Label htmlFor="f-sort">{t('web:ops.list.sort')}</Label>
          <NativeSelect
            id="f-sort"
            value={value.sort}
            onChange={(e) => set('sort', e.target.value as Filters['sort'])}
          >
            <option value="priority">{t('web:ops.list.sortPriority')}</option>
            <option value="-created_at">{t('web:ops.list.sortNewest')}</option>
            <option value="created_at">{t('web:ops.list.sortOldest')}</option>
          </NativeSelect>
        </div>
        <div className="flex items-end">
          <Button type="button" variant="ghost" onClick={() => onChange(EMPTY_FILTERS)}>
            {t('web:ops.list.clear')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
