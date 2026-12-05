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
