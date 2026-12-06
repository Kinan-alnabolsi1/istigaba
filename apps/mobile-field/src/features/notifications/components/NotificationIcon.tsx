// Circular icon tile by notification type (design 10). Field reps receive `assignment` (new mission
// and cancellation share this type, D-22b) and, from S10, `geographic_alert`. Every `assignment`
// uses the document icon until Track A answers N-G4 (S6 plan §5.2); the mockup's X for a
// cancellation cannot be chosen from `type`. The other types keep the citizen look (design 08).
// Decorative: the row's accessible name carries the text.
import type { ColorToken } from '@istigaba/config';
import {
  CircleCheck,
  Clock,
  FileText,
  TriangleAlert,
  useTokens,
  type LucideIcon,
} from '@istigaba/ui';
import { View } from 'react-native';
import type { NotificationType } from '../api/notifications.api';

const LOOK: Record<NotificationType, { icon: LucideIcon; bg: ColorToken; fg: ColorToken }> = {
  status_update: { icon: Clock, bg: 'surface-tint', fg: 'callout-info-fg' },
  assignment: { icon: FileText, bg: 'surface-tint', fg: 'callout-info-fg' },
  closure: { icon: CircleCheck, bg: 'muted', fg: 'text-secondary' },
  geographic_alert: { icon: TriangleAlert, bg: 'callout-danger-bg', fg: 'danger-text' },
};

export function NotificationIcon({ type }: { type: NotificationType }) {
  const tokens = useTokens();
  const { icon: Icon, bg, fg } = LOOK[type] ?? LOOK.assignment;
  return (
    <View
      testID={`notification-icon-${type}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="h-12 w-12 items-center justify-center rounded-full"
      style={{ backgroundColor: tokens[bg] }}
    >
      <Icon size={22} color={tokens[fg]} strokeWidth={2} />
    </View>
  );
}
