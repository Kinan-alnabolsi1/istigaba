// Citizen app header bar. Same layout as the field app's bar, but neutral (card + border): the
// design tokens define a navy header for the field app only. An optional action sits on the end side
// (the live indicator, plan S6-mobile §14.8).
import { Text } from '@istigaba/ui';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function AppBar({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <SafeAreaView edges={['top']} className="border-b border-border bg-card">
      <View className="flex-row items-center justify-between gap-3 px-4 py-4">
        <Text variant="title-md" accessibilityRole="header" className="flex-1 text-start">
          {title}
        </Text>
        {action}
      </View>
    </SafeAreaView>
  );
}
