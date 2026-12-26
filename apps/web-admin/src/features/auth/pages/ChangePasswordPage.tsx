import { UserRound, KeyRound } from 'lucide-react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
// Change own password (changeMyPassword, D-38): the session switches to the returned token pair.
// NO DESIGN FRAME, NEEDS REVIEW: built from the design's card and form patterns.
import { Card } from '@istigaba/web-ui';
import { ChangePasswordForm } from '@istigaba/web-ui/auth';
import { api, session } from '../../../lib/api';

export function ChangePasswordPage() {
  const { t } = useTranslation();
  return (
    <Card className="mx-auto w-full max-w-xl gap-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <span className="grid size-11 place-items-center rounded-full bg-muted text-primary">
          <KeyRound aria-hidden />
        </span>
        <Link
          to="/profile"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-link hover:underline"
        >
          <UserRound aria-hidden className="size-4" />
          {t('profile:title')}
        </Link>
      </div>
      <ChangePasswordForm
        onSubmit={async (values) => {
          session.applyTokenPair(await api.request('post', '/me/password', { body: values }));
        }}
      />
    </Card>
  );
}
