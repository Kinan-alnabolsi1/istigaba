import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

const MB = 1024 * 1024;

/** File size as "2.5 MB" or "500 KB" in the UI language (attachment tiles and metadata rows). */
export function useFileSize(): (bytes: number) => string {
  const { t } = useTranslation();
  return useCallback(
    (bytes: number) =>
      bytes >= MB
        ? t('mobile:reports.detail.sizeMb', { size: (bytes / MB).toFixed(1) })
        : t('mobile:reports.detail.sizeKb', { size: Math.max(1, Math.round(bytes / 1024)) }),
    [t],
  );
}

/** Recording length as "m:ss" with Latin digits in both languages (voice note tiles and timer). */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
