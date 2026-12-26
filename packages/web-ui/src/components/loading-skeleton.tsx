import { cn } from '../lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      data-slot="skeleton"
      className={cn('block rounded-md bg-border/75 motion-safe:animate-pulse', className)}
    />
  );
}

type Layout = 'table' | 'list' | 'form' | 'map' | 'detail' | 'stats' | 'session';

function Rows({ count, layout }: { count: number; layout: Layout }) {
  return (
    <div className="min-w-0 divide-y divide-border/60">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          data-slot="skeleton-row"
          className={cn(
            'flex items-center gap-4 py-4',
            layout === 'form' && 'flex-col items-start gap-2',
          )}
        >
          {layout === 'list' && <Skeleton className="size-10 shrink-0 rounded-full" />}
          {layout === 'form' ? (
            <>
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="h-11 w-full" />
            </>
          ) : (
            <>
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className={cn('h-3.5', index % 2 ? 'w-2/3' : 'w-1/2')} />
                <Skeleton className="h-2.5 w-1/3" />
              </div>
              {layout === 'table' && (
                <>
                  <Skeleton className="hidden h-3 w-1/5 sm:block" />
                  <Skeleton className="h-5 w-1/6 rounded-full" />
                </>
              )}
              <Skeleton className="h-3 w-1/6" />
            </>
          )}
        </div>
      ))}
    </div>
  );
}

export function LoadingSkeleton({
  label,
  layout = 'table',
  rows = 5,
  className,
}: {
  label: string;
  layout?: Layout;
  rows?: number;
  className?: string;
}) {
  return (
    <div role="status" className={cn('min-w-0 overflow-hidden rounded-lg bg-card p-4', className)}>
      <span className="sr-only">{label}</span>
      <div aria-hidden className="h-full">
        {layout === 'map' ? (
          <div className="grid h-full grid-cols-3 grid-rows-3 gap-1 overflow-hidden rounded-md">
            {Array.from({ length: 9 }, (_, i) => (
              <Skeleton key={i} className={i % 2 ? 'bg-border/40' : ''} />
            ))}
          </div>
        ) : layout === 'session' ? (
          <div className="flex min-h-[80dvh] items-center justify-center">
            <div className="w-full max-w-sm">
              <Skeleton className="h-7 w-1/3" />
              <Rows layout="form" count={2} />
            </div>
          </div>
        ) : layout === 'stats' || layout === 'detail' ? (
          <div className="space-y-4">
            {layout === 'stats' ? (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-24" />
                ))}
              </div>
            ) : (
              <Skeleton className="h-12 w-full" />
            )}
            <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
              <Skeleton className="min-h-60" />
              <Rows layout="list" count={4} />
            </div>
          </div>
        ) : (
          <Rows layout={layout} count={rows} />
        )}
      </div>
    </div>
  );
}
