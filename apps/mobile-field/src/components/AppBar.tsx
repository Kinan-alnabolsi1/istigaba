// Field app header bar (design: navy "Account" bar) drawn under the status bar with the
// field-header tokens.
import { Text, useTokens } from '@istigaba/ui';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function AppBar({ title }: { title: string }) {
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
      <View className="px-4 py-4">
        <Text
          variant="title-md"
          accessibilityRole="header"
          className="text-start"
          style={{ color: tokens['field-header-foreground'] }}
        >
          {title}
        </Text>
      </View>
    </SafeAreaView>
  );
}
