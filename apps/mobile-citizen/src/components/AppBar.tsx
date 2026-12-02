// Citizen app header bar. Same layout as the field app's bar, but neutral (card + border): the
// design tokens define a navy header for the field app only.
import { Text } from '@istigaba/ui';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function AppBar({ title }: { title: string }) {
  return (
    <SafeAreaView edges={['top']} className="border-b border-border bg-card">
      <View className="px-4 py-4">
        <Text variant="title-md" accessibilityRole="header" className="text-start">
          {title}
        </Text>
      </View>
    </SafeAreaView>
  );
}
