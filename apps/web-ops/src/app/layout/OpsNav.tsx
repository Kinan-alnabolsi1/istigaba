// Sidebar navigation (design p02/p03). Field units, alerts and statistics appear with their slices.
import { cn } from '@istigaba/web-ui';
import { FileText, MapPin, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

const ITEMS: readonly { to: string; labelKey: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', labelKey: 'web:ops.nav.liveMap', icon: MapPin, end: true },
  { to: '/reports', labelKey: 'web:ops.nav.reports', icon: FileText },
];

export function OpsNav() {
  const { t } = useTranslation();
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
            <Icon className="size-[18px] shrink-0" aria-hidden />
            <span className="truncate">{t(labelKey)}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  );
}
