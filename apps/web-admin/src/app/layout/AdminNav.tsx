// Sidebar navigation (design Admin p02-p11). "Simulation log" (S7) is not shown until its slice. The
// "Restricted area / Identity disclosure" section (FR-037, S4) appears only when /me holds identity.reveal
// (cosmetic: the API enforces the permission). The lock icon keeps the item distinguishable without colour.
import { cn } from '@istigaba/web-ui';
import {
  Car,
  Eye,
  FileText,
  Lock,
  Shield,
  SlidersHorizontal,
  User,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { useCurrentUser } from '../../features/auth';

const ITEMS: readonly { to: string; labelKey: string; icon: LucideIcon }[] = [
  { to: '/users', labelKey: 'web:admin.nav.users', icon: User },
  { to: '/roles', labelKey: 'web:admin.nav.roles', icon: Shield },
  { to: '/settings', labelKey: 'web:admin.nav.settings', icon: SlidersHorizontal },
  { to: '/field-units', labelKey: 'web:admin.nav.fieldUnits', icon: Car },
  { to: '/audit-logs', labelKey: 'web:admin.nav.auditLog', icon: FileText },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex min-h-11 py-2 items-center gap-3 rounded-md px-3 text-sm font-bold transition-colors duration-150',
    isActive
      ? 'bg-sidebar-accent text-sidebar-accent-foreground'
      : 'text-sidebar-foreground hover:bg-sidebar-hover',
  );

export function AdminNav() {
  const { t } = useTranslation();
  const { data: me } = useCurrentUser();
  const canReveal = me?.permissions.includes('identity.reveal') ?? false;

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-1">
        {ITEMS.map(({ to, labelKey, icon: Icon }) => (
          <li key={to}>
            <NavLink to={to} className={linkClass}>
              <Icon className="size-[18px] shrink-0" aria-hidden />
              <span className="min-w-0 wrap-anywhere">{t(labelKey)}</span>
            </NavLink>
          </li>
        ))}
      </ul>
      {canReveal ? (
        <div className="flex flex-col gap-2 border-t border-sidebar-border pt-4">
          <p className="px-3 text-[11px] font-bold tracking-wide text-sidebar-restricted uppercase">
            {t('web:admin.nav.restrictedArea')}
          </p>
          <ul className="flex flex-col gap-1">
            <li>
              <NavLink to="/identity-reveal" className={linkClass}>
                {({ isActive }) => (
                  <>
                    <Eye className="size-[18px] shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1 wrap-anywhere">
                      {t('web:admin.nav.identityReveal')}
                    </span>
                    <Lock
                      className={cn(
                        'size-4 shrink-0',
                        isActive ? 'text-sidebar-restricted-active' : 'text-sidebar-restricted',
                      )}
                      aria-hidden
                    />
                  </>
                )}
              </NavLink>
            </li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}
