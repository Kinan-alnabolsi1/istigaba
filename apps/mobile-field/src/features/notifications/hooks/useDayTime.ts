import { useLang } from '@istigaba/ui';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDay, formatTime, isSameDay } from '../../../lib/dates';

/** "Today 22:52" or "12 Nov 14:20" in the UI language, Latin digits (design 10). */
export function useDayTime(): (iso: string) => string {
  const { t } = useTranslation();
  const lang = useLang();
  return useCallback(
    (iso: string) =>
      isSameDay(new Date(iso), new Date())
        ? t('mobile:notifications.today', { time: formatTime(iso, lang) })
        : `${formatDay(iso, lang)} ${formatTime(iso, lang)}`,
    [t, lang],
  );
}
