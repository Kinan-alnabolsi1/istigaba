// Sidebar user block (design: Admin p02): initial, name (opens the profile), role and sign-out.
// Sign-out behaviour is unchanged from S1: revoke server-side, clear, go to /login.
import { UserBlock } from '@istigaba/web-ui';
import { useTranslation } from 'react-i18next';
import { NavLink, useNavigate } from 'react-router';
import { APP_ID, session } from '../../../lib/api';
import { useCurrentUser } from '../hooks/useCurrentUser';

export function ShellUser() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: me } = useCurrentUser();

  return (
    <UserBlock
      name={me?.full_name ?? ''}
      role={t(`web:${APP_ID}.role`)}
      signOutLabel={t('auth:signOut')}
      onSignOut={() => {
        void session.logout().then(() => navigate('/login', { replace: true }));
      }}
      renderName={(name) => (
        <NavLink
          to="/profile"
          className="truncate underline-offset-4 hover:underline aria-[current=page]:underline"
        >
          {name}
        </NavLink>
      )}
    />
  );
}
