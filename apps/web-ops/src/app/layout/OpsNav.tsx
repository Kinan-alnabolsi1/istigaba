// Sidebar navigation (design p02/p03/p09). Alerts and statistics appear with their slices.
import { cn } from '@istigaba/web-ui';
import { Crosshair, FileText, MapPin, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { useOpenQueue } from '../../features/reports';

const ITEMS: readonly { to: string; labelKey: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', labelKey: 'web:ops.nav.liveMap', icon: MapPin, end: true },
  { to: '/reports', labelKey: 'web:ops.nav.reports', icon: FileText },
  { to: '/field-units', labelKey: 'web:ops.nav.fieldUnits', icon: Crosshair },
];

export function OpsNav() {
  const { t } = useTranslation();
  // S6-D20: open reports, from the live queue query (refreshed by realtime events).
  const openCount = useOpenQueue().data?.meta.total;
  return (
    <ul className="flex flex-col gap-1">
      {ITEMS.map(({ to, labelKey, icon: Icon, end }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={end ?? false}
            className={({ isActive }) =>
              cn(
                'flex h-10 items-center gap-3 rounded-md px-3 text-sm font-bold transition-colors duration-150',
                isActive
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                  : 'text-sidebar-foreground hover:bg-sidebar-hover',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon className="size-[18px] shrink-0" aria-hidden />
                <span className="truncate">{t(labelKey)}</span>
                {to === '/reports' && openCount !== undefined && openCount > 0 ? (
                  <span
                    className={cn(
                      'ms-auto rounded-full px-2 py-0.5 text-xs font-bold tabular-nums',
                      isActive
                        ? 'bg-sidebar-accent-foreground text-sidebar-accent'
                        : 'bg-sidebar-badge text-sidebar-foreground',
                    )}
                  >
                    <span aria-hidden>{openCount}</span>
                    <span className="sr-only">
                      {t('web:ops.nav.openCount', { count: openCount })}
                    </span>
                  </span>
                ) : null}
              </>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}
