// Field app header bar (design: navy "Account" and "Notifications" bars) drawn under the status bar
// with the field-header tokens. An optional action sits on the end side (design 10: "Mark all read").
// An optional overline sits above the title in a smaller muted line (design 02: the unit type above
// the unit name). An optional back arrow sits on the start side, mirrored for RTL (design 03-07).
import { ArrowLeft, ArrowRight, Text, useLang, useTokens } from '@istigaba/ui';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function AppBar({
  title,
  overline,
  action,
  onBack,
  backLabel,
}: {
  title: string;
  overline?: string | undefined;
  action?: ReactNode;
  /** Shows the back arrow; `backLabel` is its accessible name. */
  onBack?: (() => void) | undefined;
  backLabel?: string | undefined;
}) {
  const tokens = useTokens();
  const rtl = useLang() === 'ar';
  const Back = rtl ? ArrowRight : ArrowLeft;
  // Light status-bar icons over the navy bar while this screen is focused; back to auto after.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('auto');
    }, []),
  );
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: tokens['field-header'] }}>
      <View className="flex-row items-center justify-between gap-3 px-4 py-4">
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            onPress={onBack}
            hitSlop={8}
            className="-ms-2 min-h-11 min-w-11 items-center justify-center"
          >
            <View
              testID={rtl ? 'back-arrow-right' : 'back-arrow-left'}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Back size={24} color={tokens['field-header-foreground']} strokeWidth={2} />
            </View>
          </Pressable>
        ) : null}
        <View className="flex-1">
          {overline ? (
            <Text
              variant="caption"
              className="text-start"
              style={{ color: tokens['field-header-muted'] }}
            >
              {overline}
            </Text>
          ) : null}
          <Text
            variant="title-md"
            accessibilityRole="header"
            className="text-start"
            style={{ color: tokens['field-header-foreground'] }}
          >
            {title}
          </Text>
        </View>
        {action}
      </View>
    </SafeAreaView>
  );
}
