// Settings list (design: field "Account"): rows with a leading icon, a bold title, a secondary
// subtitle and an optional trailing control. A pressable row shows a direction-aware chevron.
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { ChevronLeft, ChevronRight, type LucideIcon } from '../icons';
import { useLang, useTokens } from '../theme/ThemeProvider';
import { Text } from './Text';

export function SettingsCard({ children }: { children: ReactNode }) {
  // toArray keys follow each child's original slot, so rows keep their identity when an optional
  // row before them appears (e.g. the unit row once /me has loaded).
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View className="rounded-lg border border-border bg-card px-4">
      {items.map((child, index) => (
        <Fragment key={isValidElement(child) && child.key !== null ? child.key : index}>
          {index > 0 ? <View className="h-px bg-border" /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

export function SettingsRow({
  icon: Icon,
  title,
  subtitle,
  trailing,
  footer,
  onPress,
  testID,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string | undefined;
  trailing?: ReactNode;
  /** Full-width content under the row (e.g. a wide segmented control). */
  footer?: ReactNode;
  onPress?: () => void;
  testID?: string;
}) {
  const tokens = useTokens();
  const Chevron = useLang() === 'ar' ? ChevronLeft : ChevronRight;
  const body = (
    <View className="gap-3 py-3">
      <View className="min-h-10 flex-row items-center gap-3">
        <Icon size={22} color={tokens.foreground} strokeWidth={1.75} />
        <View className="flex-1 gap-0.5">
          <Text variant="title-sm" className="text-start">
            {title}
          </Text>
          {subtitle ? (
            <Text
              variant="caption"
              className="text-start"
              style={{ color: tokens['text-secondary'] }}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        {trailing}
        {onPress ? <Chevron size={20} color={tokens['text-secondary']} /> : null}
      </View>
      {footer}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      {...(subtitle ? { accessibilityHint: subtitle } : {})}
      {...(testID !== undefined ? { testID } : {})}
      onPress={onPress}
    >
      {body}
    </Pressable>
  );
}
