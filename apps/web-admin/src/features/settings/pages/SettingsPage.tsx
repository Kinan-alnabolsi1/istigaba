// System settings (FR-036, design Admin p06): the setting cards and "Add a report type" on one side, the
// report type table on the other. Composes the report-types feature through its index.ts.
import { LoadError, Loading } from '../../../components/QueryState';
import { AddReportTypeCard, ReportTypesTable, useReportTypes } from '../../report-types';
import { SETTING_RANGES, isSettingKey, useSettings } from '../api/settings.api';
import { SettingCard } from '../components/SettingCard';

const ORDER = Object.keys(SETTING_RANGES);

export function SettingsPage() {
  const settings = useSettings();
  const types = useReportTypes();
  // Seed (FR-008) order, new types last, as in design Admin p06. The API orders by category and name.
  const ordered = [...(types.data ?? [])].sort((a, b) => a.id - b.id);
  const categories = [...new Set(ordered.map((t) => t.category))];

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        {settings.isLoading ? (
          <Loading layout="form" rows={3} />
        ) : settings.isError ? (
          <LoadError error={settings.error} onRetry={() => void settings.refetch()} />
        ) : (
          (settings.data ?? [])
            .filter((s) => isSettingKey(s.key))
            .sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key))
            .map((s) =>
              isSettingKey(s.key) ? (
                <SettingCard key={s.key} setting={s} settingKey={s.key} />
              ) : null,
            )
        )}
        {types.data ? <AddReportTypeCard categories={categories} /> : null}
      </div>
      {types.isLoading ? (
        <Loading />
      ) : types.isError ? (
        <LoadError error={types.error} onRetry={() => void types.refetch()} />
      ) : (
        <ReportTypesTable types={ordered} />
      )}
    </div>
  );
}
