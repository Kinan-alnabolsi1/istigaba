// FR-002 login in the design's split frame (Admin p01/p13).
import { useQueryClient } from '@tanstack/react-query';
import { LoadingSkeleton, AuthLayout } from '@istigaba/web-ui';
import { LoginForm } from '@istigaba/web-ui/auth';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { PreferenceControls } from '../../../components/PreferenceControls';
import { APP_ID, session } from '../../../lib/api';
import { CURRENT_USER_KEY } from '../hooks/useCurrentUser';

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const status = session.useAuthStore((s) => s.status);
  const notice = session.useAuthStore((s) => s.notice);
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  if (status === 'unknown')
    return <LoadingSkeleton layout="session" label={t('auth:checkingSession')} />;
  if (status === 'signedIn') return <Navigate to={from} replace />;

  return (
    <AuthLayout
      brandName={t('web:brand.name')}
      brandLabel={t('web:brand.mark')}
      title={t(`web:${APP_ID}.title`)}
      description={t(`web:${APP_ID}.description`)}
      accessNote={t(`web:${APP_ID}.accessNote`)}
      accessNoteIcon={APP_ID !== 'ops'}
      controls={<PreferenceControls />}
    >
      <LoginForm
        app={APP_ID}
        notice={notice}
        onSubmit={async ({ email, password }) => {
          const me = await session.login(email, password);
          queryClient.setQueryData(CURRENT_USER_KEY, me);
          await navigate(from, { replace: true });
        }}
      />
    </AuthLayout>
  );
}
