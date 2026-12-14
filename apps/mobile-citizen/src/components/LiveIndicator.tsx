// The realtime connection state (plan S6-mobile §14.8): shared dot + label from @istigaba/ui with the
// mobile.live strings; nothing while realtime is idle.
import { LiveIndicator as LiveIndicatorView } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { useRealtimeStore } from '../stores/realtime.store';

export function LiveIndicator({ tone }: { tone?: 'surface' | 'header' }) {
  const { t } = useTranslation();
  const status = useRealtimeStore((s) => s.status);
  if (status === 'idle') return null;
  const label = t(`mobile:live.${status}`);
  return (
    <LiveIndicatorView
      status={status}
      label={label}
      accessibilityLabel={`${t('mobile:live.label')}: ${label}`}
      tone={tone}
    />
  );
}
