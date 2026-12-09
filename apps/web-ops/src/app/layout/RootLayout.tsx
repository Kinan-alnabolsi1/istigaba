// Signed-in shell (design: Ops p02/p13): AppShell with the brand block, the S3 navigation,
// the user block, and a top bar whose title/subtitle come from the matched route's `handle`.
import { AppShell } from '@istigaba/web-ui';
import { useTranslation } from 'react-i18next';
import { Outlet, useMatches } from 'react-router';
import { PreferenceControls } from '../../components/PreferenceControls';
import { ShellUser } from '../../features/auth';
import { APP_ID } from '../../lib/api';
import { OpsNav } from './OpsNav';

export interface RouteTitle {
  titleKey: string;
  subtitleKey?: string;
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
      nav={<OpsNav />}
      title={handle ? t(handle.titleKey) : t(`web:${APP_ID}.title`)}
      {...(handle?.subtitleKey ? { subtitle: t(handle.subtitleKey) } : {})}
      actions={<PreferenceControls />}
      user={<ShellUser />}
    >
      <Outlet />
    </AppShell>
  );
}
