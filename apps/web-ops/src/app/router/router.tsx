import { createBrowserRouter } from 'react-router';
import { ChangePasswordPage, LoginPage, ProfilePage, RequireAuth } from '../../features/auth';
import { StatisticsPage } from '../../features/statistics';
import { AlertsPage } from '../../features/alerts';
import { FieldUnitsPage } from '../../features/dispatch';
import { LiveMapPage } from '../../features/map';
import { ReportDetailPage, ReportsPage } from '../../features/reports';
import { RootLayout, type RouteTitle } from '../layout/RootLayout';

// Feature routes are added per slice, importing pages only from each feature's index.ts.
// Everything except /login requires a signed-in Dispatcher (UX only; the API enforces it).
// Paths are unchanged by the S1 design fix; only the layout grouping moved (/login has its own
// split frame, the rest renders in the AppShell).
export function createAppRouter() {
  return createBrowserRouter([
    { path: 'login', element: <LoginPage /> },
    {
      element: <RequireAuth />,
      children: [
        {
          element: <RootLayout />,
          children: [
            {
              index: true,
              element: <LiveMapPage />,
              handle: {
                titleKey: 'web:ops.liveMap.title',
                subtitleKey: 'web:ops.liveMap.subtitle',
              } satisfies RouteTitle,
            },
            {
              path: 'statistics',
              element: <StatisticsPage />,
              handle: {
                titleKey: 'web:ops.stats.heading',
                subtitleKey: 'web:ops.stats.subtitle',
              } satisfies RouteTitle,
            },
            {
              path: 'alerts',
              element: <AlertsPage />,
              handle: {
                titleKey: 'web:ops.alerts.heading',
                subtitleKey: 'web:ops.alerts.subtitle',
              } satisfies RouteTitle,
            },
            {
              path: 'reports',
              element: <ReportsPage />,
              handle: {
                titleKey: 'web:ops.list.title',
                subtitleKey: 'web:ops.list.subtitle',
              } satisfies RouteTitle,
            },
            {
              path: 'reports/:reportId',
              element: <ReportDetailPage />,
              handle: { titleKey: 'web:ops.detail.title' } satisfies RouteTitle,
            },
            {
              path: 'field-units',
              element: <FieldUnitsPage />,
              handle: {
                titleKey: 'web:ops.fieldUnits.title',
                subtitleKey: 'web:ops.fieldUnits.subtitle',
              } satisfies RouteTitle,
            },
            {
              path: 'profile',
              element: <ProfilePage />,
              handle: {
                titleKey: 'profile:title',
                subtitleKey: 'web:shell.profileSubtitle',
              } satisfies RouteTitle,
            },
            {
              path: 'profile/password',
              element: <ChangePasswordPage />,
              handle: {
                titleKey: 'password:title',
                subtitleKey: 'web:shell.passwordSubtitle',
              } satisfies RouteTitle,
            },
          ],
        },
      ],
    },
  ]);
}
