// A message bubble of the AI assistant conversation (design 09-ai-assistant).
// - assistant: start side (right in Arabic, left in English), bordered card surface.
// - user: end side, primary surface, the citizen's text and the send time (isolated LTR).
// - pending / error: assistant-side bubbles while the draft is made or after a failure. They have no
//   design page (built from the same bubble and callout styles; needs review).
import { Button, FormMessage, Text, useTokens } from '@istigaba/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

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

/** The citizen's message: typed text, or the transcript of a voice draft. */
export function UserBubble({ text, time }: { text: string; time: string }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View
      testID="ai-bubble-user"
      accessible
      accessibilityLabel={`${text}. ${t('mobile:aiDraft.assistant.sentAt', { time })}`}
      className="max-w-[88%] gap-1 self-end rounded-lg bg-primary px-4 py-3"
    >
      <Text
        variant="body-lg"
        className="text-start"
        style={{ color: tokens['primary-foreground'] }}
      >
        {text}
      </Text>
      {/* Times never mirror: Latin digits, written left to right, at the end of the bubble. */}
      <Text
        testID="ai-bubble-time"
        variant="caption"
        className="self-end"
        style={{ color: tokens['primary-foreground'], writingDirection: 'ltr' }}
      >
        {time}
      </Text>
    </View>
  );
}

/** "Reading your description…" while the draft is being made (no design, needs review). */
export function PendingBubble({ label }: { label: string }) {
  const tokens = useTokens();
  return (
    <View
      testID="ai-bubble-pending"
      accessibilityLiveRegion="polite"
      className="max-w-[88%] flex-row items-center gap-3 self-start rounded-lg border border-border bg-card px-4 py-3"
    >
      <ActivityIndicator color={tokens['callout-info-fg']} />
      <Text
        variant="body"
        className="flex-1 text-start"
        style={{ color: tokens['text-secondary'] }}
      >
        {label}
      </Text>
    </View>
  );
}

/** A failed request: the localized message in a danger callout (no design, needs review). */
export function ErrorBubble({
  message,
  action,
}: {
  message: string;
  /** A secondary way on, e.g. "Write a manual report" after 429 (S8 Q14). Never automatic. */
  action?: { label: string; onPress: () => void } | undefined;
}) {
  return (
    <View testID="ai-bubble-error" className="max-w-[88%] gap-2 self-start">
      <FormMessage tone="danger" message={message} />
      {action ? <Button variant="outline" label={action.label} onPress={action.onPress} /> : null}
    </View>
  );
}
