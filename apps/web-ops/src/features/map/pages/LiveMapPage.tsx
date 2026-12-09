// Live map + priority queue (design p02). The map takes the main area and the queue sits beside it, both
// filling the viewport below the top bar. S3 reads REST snapshots; live updates arrive in S6, so the
// dispatcher refreshes explicitly. The queue stays usable if the map or the unit layer fails.
import { Button } from '@istigaba/web-ui';
import { RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCurrentUser } from '../../auth';
import { PriorityQueue, useOpenQueue } from '../../reports';
import { useFieldUnits, useMapPoints } from '../api/map.api';
import { LiveMap } from '../components/LiveMap';

export function LiveMapPage() {
  const { t, i18n } = useTranslation();
  const me = useCurrentUser();
  const canSeeUnits = me.data?.permissions.includes('field_unit.view') ?? false;
  const queue = useOpenQueue();
  const points = useMapPoints();
  const units = useFieldUnits(canSeeUnits);
  const [selected, setSelected] = useState<string>();
  const updatedAt = Math.max(queue.dataUpdatedAt, points.dataUpdatedAt);
  const rows = queue.data?.data;
  const details = useMemo(() => new Map((rows ?? []).map((r) => [r.id, r])), [rows]);

  const refresh = () => {
    void queue.refetch();
    void points.refetch();
    if (canSeeUnits) void units.refetch();
  };

  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100dvh-60px-2rem)]">
      <div className="flex items-center justify-end gap-3">
        {updatedAt > 0 ? (
          <span className="text-sm text-muted-foreground" aria-live="polite">
            {t('web:ops.liveMap.updated', {
              time: new Intl.DateTimeFormat(i18n.language === 'ar' ? 'ar-SY' : 'en-GB', {
                timeStyle: 'medium',
              }).format(updatedAt),
            })}
          </span>
        ) : null}
        <Button variant="outline" onClick={refresh}>
          <RefreshCw className="size-4" aria-hidden />
          {t('web:ops.liveMap.refresh')}
        </Button>
      </div>
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(340px,2fr)_3fr]">
        <PriorityQueue
          reports={rows ?? []}
          total={queue.data?.meta.total ?? 0}
          selectedId={selected}
          onSelect={setSelected}
        />
        <LiveMap
          points={points.data ?? []}
          units={units.data ?? []}
          details={details}
          showUnits={canSeeUnits}
          selectedId={selected}
          onSelect={setSelected}
        />
      </div>
    </div>
  );
}
