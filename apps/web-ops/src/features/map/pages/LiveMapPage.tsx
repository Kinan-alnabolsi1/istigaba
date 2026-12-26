// Live map + priority queue (design p02). The map takes the main area and the queue sits beside it, both
// filling the viewport below the top bar. S3 reads REST snapshots; live updates arrive in S6, so the
// dispatcher refreshes explicitly. The queue stays usable if the map or the unit layer fails.
import { LoadingSkeleton, Button } from '@istigaba/web-ui';
import { RefreshCw, Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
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
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false);
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [expanded]);
  const updatedAt = Math.max(queue.dataUpdatedAt, points.dataUpdatedAt);
  const rows = queue.data?.data;
  const details = useMemo(() => new Map((rows ?? []).map((r) => [r.id, r])), [rows]);

  const refresh = () => {
    void queue.refetch();
    void points.refetch();
    if (canSeeUnits) void units.refetch();
  };

  return (
    <div className="flex flex-col gap-3 lg:h-[max(570px,calc(100dvh-60px-2rem))]">
      <div className="flex flex-wrap items-center gap-2 max-sm:[&>button]:flex-auto">
        {updatedAt > 0 ? (
          <span
            className="me-auto text-xs text-muted-foreground max-sm:w-full sm:text-sm"
            aria-live="polite"
          >
            {t('web:ops.liveMap.updated', {
              time: new Intl.DateTimeFormat(i18n.language === 'ar' ? 'ar-SY' : 'en-GB', {
                timeStyle: 'medium',
              }).format(updatedAt),
            })}
          </span>
        ) : null}
        <Button variant="outline" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? (
            <Minimize2 className="size-4" aria-hidden />
          ) : (
            <Maximize2 className="size-4" aria-hidden />
          )}
          {t(expanded ? 'web:ops.map.restore' : 'web:ops.map.expand')}
        </Button>
        <Button variant="outline" onClick={refresh}>
          <RefreshCw className="size-4" aria-hidden />
          {t('web:ops.liveMap.refresh')}
        </Button>
      </div>
      <div
        className={
          'grid min-h-0 flex-1 gap-4 ' +
          (expanded ? 'grid-cols-1' : 'lg:grid-cols-[clamp(320px,28vw,410px)_minmax(0,1fr)]')
        }
      >
        {!expanded &&
          (queue.isPending ? (
            <LoadingSkeleton layout="list" label={t('common:loading')} className="min-h-0" />
          ) : (
            <PriorityQueue
              reports={rows ?? []}
              total={queue.data?.meta.total ?? 0}
              selectedId={selected}
              onSelect={setSelected}
            />
          ))}
        <LiveMap
          ready={!points.isPending && (!canSeeUnits || !units.isPending)}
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
