// A message bubble of the AI assistant conversation (design 09-ai-assistant). The assistant speaks
// from the start side (right in Arabic, left in English) on a bordered card surface. The citizen's own
// bubble, the pending and error bubbles arrive with sending in P2 (docs/plans/S8-mobile.md §10).
import { Text } from '@istigaba/ui';
import type { ReactNode } from 'react';
import { View } from 'react-native';

export function ChatBubble({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View
      testID={testID}
      className="max-w-[88%] gap-3 self-start rounded-lg border border-border bg-card px-4 py-3"
    >
      {typeof children === 'string' ? (
        <Text variant="body-lg" className="text-start">
          {children}
        </Text>
      ) : (
        children
      )}
    </View>
  );
}
