// Change own password (changeMyPassword, D-38): the session switches to the returned token pair.
// NO DESIGN FRAME, NEEDS REVIEW: built from the design's card and form patterns.
import { Card } from '@istigaba/web-ui';
import { ChangePasswordForm } from '@istigaba/web-ui/auth';
import { api, session } from '../../../lib/api';

export function ChangePasswordPage() {
  return (
    <Card className="max-w-[560px]">
      <ChangePasswordForm
        onSubmit={async (values) => {
          session.applyTokenPair(await api.request('post', '/me/password', { body: values }));
        }}
      />
    </Card>
  );
}
