// Sidebar navigation (design Admin p02-p08). "Simulation log" (S7) and the "Restricted area / Identity
// disclosure" section (S4) are not shown until their slices.
import { cn } from '@istigaba/web-ui';
import { Car, FileText, Shield, SlidersHorizontal, User, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

const ITEMS: readonly { to: string; labelKey: string; icon: LucideIcon }[] = [
  { to: '/users', labelKey: 'web:admin.nav.users', icon: User },
  { to: '/roles', labelKey: 'web:admin.nav.roles', icon: Shield },
  { to: '/settings', labelKey: 'web:admin.nav.settings', icon: SlidersHorizontal },
  { to: '/field-units', labelKey: 'web:admin.nav.fieldUnits', icon: Car },
  { to: '/audit-logs', labelKey: 'web:admin.nav.auditLog', icon: FileText },
];

export function AdminNav() {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-col gap-1">
      {ITEMS.map(({ to, labelKey, icon: Icon }) => (
        <li key={to}>
          <NavLink
            to={to}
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
