import { Card } from '@istigaba/web-ui';
import { useTranslation } from 'react-i18next';

/** S0 placeholder: proves theme, i18n and RTL wiring. Replaced by the users screen in S2. */
export function HomePlaceholder() {
  const { t } = useTranslation();
  return (
    <Card className="max-w-xl">
      <p className="text-start">{t('common:foundationReady')}</p>
    </Card>
  );
}
