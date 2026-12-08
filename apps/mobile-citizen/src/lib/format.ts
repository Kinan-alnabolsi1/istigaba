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

/**
 * Recording length as "m:ss" with Latin digits in both languages (voice note tiles and timer).
 * Display only: partial seconds are dropped, never rounded up, so 59.6 s reads 0:59. Never use it
 * for validation; limits compare exact milliseconds (reports/attachment-limits).
 */
export function formatDuration(ms: number): string {
  const total = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Recording timer as "mm:ss" with Latin digits (AI voice message, design 10: "00:14"). Display only:
 * partial seconds are dropped, never rounded up (59.999 s reads 00:59). `formatDuration` stays the
 * "m:ss" format of the S3 voice note.
 */
export function formatTimer(ms: number): string {
  const total = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

const LRI = '⁦';
const PDI = '⁩';

/**
 * Wraps a Latin run (coordinates, numbers) in one LRI … PDI pair so it keeps its left-to-right order
 * inside Arabic text (same rule as the field app, S7 P8a). Display only.
 */
export function isolateLtr(text: string): string {
  return text.startsWith(LRI) && text.endsWith(PDI) ? text : `${LRI}${text}${PDI}`;
}
