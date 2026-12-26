// Signed-in shell (design Admin p02-p08): AppShell with the brand block, the admin navigation, the user
// block, and a top bar whose title/subtitle/page action come from the matched route's `handle`, plus the
// preference controls. The audit notice sits next to the signed-in admin in the sidebar.
import { AppShell, buttonVariants } from '@istigaba/web-ui';
import { LockKeyhole, Plus, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useMatches } from 'react-router';
import { PreferenceControls } from '../../components/PreferenceControls';
import { ShellUser } from '../../features/auth';
import { APP_ID } from '../../lib/api';
import { AdminNav } from './AdminNav';

export interface RouteTitle {
  titleKey: string;
  subtitleKey?: string;
  /** A top-bar primary action that navigates (e.g. `/users?new=1` opens the create dialog). */
  action?: { labelKey: string; to: string };
  /** Status alongside the audit log title. */
  readOnly?: boolean;
}

function isRouteTitle(value: unknown): value is RouteTitle {
  return typeof value === 'object' && value !== null && 'titleKey' in value;
}

export function RootLayout() {
  const { t } = useTranslation();
  const handle = useMatches()
    .map((m) => m.handle)
    .filter(isRouteTitle)
    .at(-1);

  return (
    <AppShell
      brand={{
        name: t('web:brand.name'),
        subtitle: t(`web:${APP_ID}.title`),
        markLabel: t('web:brand.mark'),
      }}
      navLabel={t('web:shell.mainNav')}
      nav={<AdminNav />}
      title={handle ? t(handle.titleKey) : t(`web:${APP_ID}.title`)}
      {...(handle?.subtitleKey ? { subtitle: t(handle.subtitleKey) } : {})}
      preferences={<PreferenceControls />}
      titleStatus={
        handle?.readOnly ? (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-semibold text-muted-foreground">
            <LockKeyhole aria-hidden className="size-3.5" />
            {t('web:admin.readOnly')}
          </span>
        ) : null
      }
      actions={
        handle?.action ? (
          <Link to={handle.action.to} className={buttonVariants()}>
            <Plus aria-hidden />
            {t(handle.action.labelKey)}
          </Link>
        ) : null
      }
      user={
        <>
          <p className="mb-4 flex items-start gap-2 px-2 text-xs leading-5 text-sidebar-muted-foreground">
            <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t('web:admin.audited')}
          </p>
          <ShellUser />
        </>
      }
    >
      <Outlet />
    </AppShell>
  );
}
