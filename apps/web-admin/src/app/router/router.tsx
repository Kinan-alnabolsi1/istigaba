import { Navigate, createBrowserRouter } from 'react-router';
import { ChangePasswordPage, LoginPage, ProfilePage, RequireAuth } from '../../features/auth';
import { AuditLogsPage } from '../../features/audit-logs';
import { FieldUnitsPage } from '../../features/field-units';
import { IdentityRevealPage } from '../../features/identity-reveal';
import { RolesPage } from '../../features/roles';
import { SettingsPage } from '../../features/settings';
import { UsersPage } from '../../features/users';
import { RootLayout, type RouteTitle } from '../layout/RootLayout';

// Feature routes import pages only from each feature's index.ts. Everything except /login requires a
// signed-in System Administrator (UX only; the API enforces it). The console opens on Users (design
// Admin p02).
export function createAppRouter() {
  return createBrowserRouter([
    { path: 'login', element: <LoginPage /> },
    {
      element: <RequireAuth />,
      children: [
        {
          element: <RootLayout />,
          children: [
            { index: true, element: <Navigate to="/users" replace /> },
            {
              path: 'users',
              element: <UsersPage />,
              handle: {
                titleKey: 'web:admin.users.title',
                subtitleKey: 'web:admin.users.subtitle',
                action: { labelKey: 'web:admin.users.newUser', to: '/users?new=1' },
              } satisfies RouteTitle,
            },
            {
              path: 'roles',
              element: <RolesPage />,
              handle: {
                titleKey: 'web:admin.roles.title',
                subtitleKey: 'web:admin.roles.subtitle',
              } satisfies RouteTitle,
            },
            {
              path: 'settings',
              element: <SettingsPage />,
              handle: { titleKey: 'web:admin.settings.title' } satisfies RouteTitle,
            },
            {
              path: 'field-units',
              element: <FieldUnitsPage />,
              handle: {
                titleKey: 'web:admin.fieldUnits.title',
                subtitleKey: 'web:admin.fieldUnits.subtitle',
              } satisfies RouteTitle,
            },
            {
              path: 'audit-logs',
              element: <AuditLogsPage />,
              handle: {
                titleKey: 'web:admin.audit.title',
                subtitleKey: 'web:admin.audit.subtitle',
                readOnly: true,
              } satisfies RouteTitle,
            },
            {
              path: 'identity-reveal',
              element: <IdentityRevealPage />,
              handle: { titleKey: 'web:admin.identityReveal.title' } satisfies RouteTitle,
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
