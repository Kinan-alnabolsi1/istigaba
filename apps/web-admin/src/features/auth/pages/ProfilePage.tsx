import { KeyRound, UserRound } from 'lucide-react';
// Own profile (updateMyProfile, D-38). NO DESIGN FRAME, NEEDS REVIEW: built from the design's
// card and form patterns (top-bar title, one bordered card, single column).
import { useQueryClient } from '@tanstack/react-query';
import { LoadingSkeleton, Card } from '@istigaba/web-ui';
import { ProfileForm } from '@istigaba/web-ui/auth';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { APP_ID, api } from '../../../lib/api';
import { CURRENT_USER_KEY, useCurrentUser } from '../hooks/useCurrentUser';

export function ProfilePage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: me } = useCurrentUser();

  return (
    <Card className="mx-auto w-full max-w-xl gap-5 sm:p-6">
      <div className="flex min-w-0 items-center gap-3 border-b border-border pb-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-primary">
          <UserRound aria-hidden />
        </span>
        <span className="min-w-0 wrap-anywhere text-lg font-bold">
          <span className="block text-xs font-medium text-muted-foreground">
            {t('profile:role')}
          </span>
          {t(`web:${APP_ID}.role`)}
        </span>
      </div>
      {me ? (
        <ProfileForm
          key={me.id}
          initial={me}
          onSubmit={async (values) => {
            const updated = await api.request('patch', '/me', { body: values });
            queryClient.setQueryData(CURRENT_USER_KEY, updated);
          }}
        />
      ) : (
        <LoadingSkeleton layout="form" rows={3} label={t('common:loading')} />
      )}
      <Link
        to="/profile/password"
        className="flex min-h-11 items-center gap-2 border-t border-border pt-4 text-sm font-bold text-link hover:underline"
      >
        <KeyRound aria-hidden className="size-4" />
        {t('password:title')}
      </Link>
    </Card>
  );
}
