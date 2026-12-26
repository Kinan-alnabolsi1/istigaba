// Loading / error / empty states shared by the admin pages. Errors show the localized API message and a
// retry button; never the raw server text.
import { LoadingSkeleton, Alert, Button } from '@istigaba/web-ui';
import { errorMessage } from '@istigaba/web-ui/auth';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

export function Loading(props: Omit<ComponentProps<typeof LoadingSkeleton>, 'label'>) {
  const { t } = useTranslation();
  return <LoadingSkeleton label={t('common:loading')} {...props} />;
}

export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-start gap-3 p-4">
      <Alert tone="danger" role="alert">
        {t('web:admin.loadError')} {errorMessage(t, error)}
      </Alert>
      <Button variant="outline" onClick={onRetry}>
        {t('web:admin.retry')}
      </Button>
    </div>
  );
}

export function Empty() {
  const { t } = useTranslation();
  return <p className="p-8 text-center text-sm text-muted-foreground">{t('web:admin.empty')}</p>;
}
