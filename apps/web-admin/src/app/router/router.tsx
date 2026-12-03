import { createBrowserRouter } from 'react-router';
import { ChangePasswordPage, LoginPage, ProfilePage, RequireAuth } from '../../features/auth';
import { HomePlaceholder } from '../layout/HomePlaceholder';
import { RootLayout, type RouteTitle } from '../layout/RootLayout';

// Feature routes are added per slice, importing pages only from each feature's index.ts.
// Everything except /login requires a signed-in System Administrator (UX only; the API enforces it).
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
              element: <HomePlaceholder />,
              handle: {
                titleKey: 'web:shell.home',
                subtitleKey: 'web:shell.homeSubtitle',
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
