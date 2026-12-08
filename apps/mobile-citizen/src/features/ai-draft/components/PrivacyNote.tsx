// Identity / recording note with a lock (NFR-014, NFR-015). `inline` above the assistant composer
// (design 09), `card` at the bottom of the voice message screen (design 10). Read as one sentence.
import { Lock, Text, useTokens } from '@istigaba/ui';
import { View } from 'react-native';

export function PrivacyNote({
  text,
  variant = 'inline',
  testID = 'ai-privacy-note',
}: {
  text: string;
  variant?: 'inline' | 'card';
  testID?: string;
}) {
  const tokens = useTokens();
  const card = variant === 'card';
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={text}
      className={
        card
          ? 'flex-row items-start gap-3 rounded-lg border border-border bg-card p-4'
          : 'flex-row items-start gap-2 px-4 pt-3'
      }
    >
      <Lock
        size={card ? 22 : 16}
        color={tokens['text-secondary']}
        strokeWidth={2}
        style={{ marginTop: 2 }}
        testID={`${testID}-lock`}
      />
      <Text
        variant={card ? 'body' : 'caption'}
        className="flex-1 text-start"
        style={{ color: tokens['text-secondary'] }}
      >
        {text}
      </Text>
    </View>
  );
}
