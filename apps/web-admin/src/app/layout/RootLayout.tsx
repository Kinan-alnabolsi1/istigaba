// Signed-in shell (design Admin p02-p08): AppShell with the brand block, the admin navigation, the user
// block, and a top bar whose title/subtitle/page action come from the matched route's `handle`, plus the
// "every action here is audited" note and the preference controls.
import { AppShell, Badge, buttonVariants } from '@istigaba/web-ui';
import { Lock, Plus } from 'lucide-react';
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
  /** Shows the "Read-only" pill (audit log). */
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
      actions={
        <>
          {handle?.action ? (
            <Link to={handle.action.to} className={buttonVariants()}>
              <Plus aria-hidden />
              {t(handle.action.labelKey)}
            </Link>
          ) : null}
          {handle?.readOnly ? (
            <Badge tone="neutral">
              <Lock aria-hidden />
              {t('web:admin.readOnly')}
            </Badge>
          ) : null}
          <span className="hidden items-center gap-1.5 text-xs text-muted-foreground xl:inline-flex">
            <Lock className="size-3.5" aria-hidden />
            {t('web:admin.audited')}
          </span>
          <PreferenceControls />
        </>
      }
      user={<ShellUser />}
    >
      <Outlet />
    </AppShell>
  );
}
