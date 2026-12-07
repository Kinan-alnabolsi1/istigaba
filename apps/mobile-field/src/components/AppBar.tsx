// Field app header bar (design: navy "Account" and "Notifications" bars) drawn under the status bar
// with the field-header tokens. An optional action sits on the end side (design 10: "Mark all read").
// An optional overline sits above the title in a smaller muted line (design 02: the unit type above
// the unit name).
import { Text, useTokens } from '@istigaba/ui';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function AppBar({
  title,
  overline,
  action,
}: {
  title: string;
  overline?: string | undefined;
  action?: ReactNode;
}) {
  const tokens = useTokens();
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
        <View className="flex-shrink">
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
