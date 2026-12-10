// "500 m" / "2.5 km" in the UI language; Latin digits kept left to right inside Arabic text.
import { useLang } from '@istigaba/ui';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { isolateLtr } from '../../../lib/format';
import { radiusParts } from '../format';

/** The radius text, or null when the line is hidden (0, negative or non-integer). */
export function useRadiusText(): (radiusM: number) => string | null {
  const { t } = useTranslation();
  const lang = useLang();
  return useCallback(
    (radiusM: number) => {
      const parts = radiusParts(radiusM);
      if (!parts) return null;
      const key = parts.unit === 'm' ? 'mobile:areaAlerts.radiusM' : 'mobile:areaAlerts.radiusKm';
      const value = lang === 'ar' ? isolateLtr(parts.value) : parts.value;
      return t(key, { value });
    },
    [t, lang],
  );
}
