// Deactivate confirmation (design Admin p04): user card, the warning callout, and the linked unit (S2
// Q11b: "linked to <unit>" instead of the design's "no active representative", which the API cannot know).
import { Alert, Badge, ConfirmDialog } from '@istigaba/web-ui';
import { errorMessage } from '@istigaba/web-ui/auth';
import { TriangleAlert, X } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ROLE_META, isRoleName } from '../../../lib/roles';
import { useDeactivateUser, type AdminUser } from '../api/users.api';

interface Props {
  user: AdminUser | null;
  onClose: () => void;
}

export function DeactivateUserDialog({ user, onClose }: Props) {
  const { t } = useTranslation();
  const deactivate = useDeactivateUser();
  const { reset } = deactivate;

  useEffect(() => {
    if (user) reset();
  }, [user, reset]);

  const role = user && isRoleName(user.role.name) ? ROLE_META[user.role.name] : null;

  return (
    <ConfirmDialog
      open={user !== null}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('web:admin.users.deactivateDialog.title')}
      closeLabel={t('web:admin.close')}
      confirmLabel={t('web:admin.users.deactivateDialog.confirm')}
      cancelLabel={t('web:admin.users.deactivateDialog.back')}
      tone="destructive"
      confirmIcon={<X aria-hidden />}
      pending={deactivate.isPending}
      error={deactivate.isError ? errorMessage(t, deactivate.error) : null}
      onConfirm={() => {
        if (user) deactivate.mutate(user.id, { onSuccess: onClose });
      }}
    >
      {user ? (
        <>
          <div className="flex items-center gap-3 rounded-lg border border-border p-4">
            <span
              aria-hidden
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted font-bold"
            >
              {Array.from(user.full_name)[0] ?? '?'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{user.full_name}</p>
              <p className="truncate text-xs text-muted-foreground" dir="ltr">
                {user.email}
              </p>
            </div>
            {role ? <Badge tone={role.tone}>{t(role.labelKey)}</Badge> : null}
          </div>
          <Alert tone="warning" className="flex items-start gap-2.5">
            <TriangleAlert className="mt-0.5 size-[18px] shrink-0" aria-hidden />
            <span>{t('web:admin.users.deactivateDialog.warning')}</span>
          </Alert>
          {user.field_unit ? (
            <p className="text-sm">
              {t('web:admin.users.deactivateDialog.unitLine', { unit: user.field_unit.name })}
            </p>
          ) : null}
        </>
      ) : null}
    </ConfirmDialog>
  );
}
