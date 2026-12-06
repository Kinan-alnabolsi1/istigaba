// Circular icon tile by notification type (design 08): status update → clock, assignment →
// document, closure → check-circle, area alert → triangle in the danger tint. Decorative: the row's
// accessible name carries the text.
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
  const { icon: Icon, bg, fg } = LOOK[type] ?? LOOK.status_update;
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
