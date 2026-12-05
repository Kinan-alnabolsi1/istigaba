import { useLang } from '@istigaba/ui';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDay, formatTime, isSameDay } from '../format';

/** Display helpers in the UI language: "Today 22:42" or "12 Nov", and the time alone. */
export function useReportDates() {
  const { t } = useTranslation();
  const lang = useLang();
  const day = useCallback(
    (iso: string) =>
      isSameDay(new Date(iso), new Date())
        ? t('mobile:reports.list.today', { time: formatTime(iso, lang) })
        : formatDay(iso, lang),
    [t, lang],
  );
  const time = useCallback((iso: string) => formatTime(iso, lang), [lang]);
  const date = useCallback((iso: string) => formatDay(iso, lang), [lang]);
  return { day, time, date, lang };
}
