// Unit availability pill (DESIGN_TOKENS.md §5.10): icon + localized label, never colour alone.
import { Badge } from '@istigaba/web-ui';
import { CircleCheck, CircleOff, Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { UnitAvailability } from '../api/fieldUnits.api';

const ICONS = { available: CircleCheck, busy: Clock, offline: CircleOff } as const;

export function AvailabilityBadge({ value }: { value: UnitAvailability }) {
  const { t } = useTranslation();
  const Icon = ICONS[value];
  return (
    <Badge tone={`avail-${value}`}>
      <Icon aria-hidden />
      {t(`web:admin.fieldUnits.availabilityLabels.${value}`)}
    </Badge>
  );
}
