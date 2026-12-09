// One chat message (design 12, FR-025).
// - Operations room: start side (right in Arabic, left in English), bordered card surface.
// - The citizen (`is_mine`): end side, primary surface.
// The side comes from `alignSelf` (flex-start is the start side under I18nManager RTL), the text keeps
// its own direction (first strong character, as notifications do), and the time is Latin digits
// written left to right at the bottom end of the bubble. Plain text only: no links, no Markdown.
// The operator is never named: the sender is "Operations room" (D-20). No read or delivery marks.
import { Text, useTokens } from '@istigaba/ui';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useReportDates } from '../../my-reports';
import { textDirection } from '../../notifications';
import type { ChatMessage } from '../api/chat.api';

export const MessageBubble = memo(function MessageBubble({ message }: { message: ChatMessage }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const { time } = useReportDates();
  const mine = message.is_mine;
  const sentAt = time(message.sent_at);
  const fg = mine ? tokens['primary-foreground'] : tokens.foreground;

  return (
    <View
      testID={`chat-message-${message.id}`}
      accessible
      accessibilityLabel={t(
        message.sender_role === 'citizen' ? 'mobile:chat.fromYou' : 'mobile:chat.fromOperations',
        { time: sentAt, message: message.message },
      )}
      className={`max-w-[85%] gap-1 rounded-lg px-4 py-3 ${mine ? '' : 'border'}`}
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        backgroundColor: mine ? tokens.primary : tokens.card,
        borderColor: mine ? undefined : tokens.border,
      }}
    >
      <Text
        variant="body-lg"
        className="text-start"
        style={{ color: fg, writingDirection: textDirection(message.message) }}
      >
        {message.message}
      </Text>
      <Text
        testID={`chat-time-${message.id}`}
        variant="caption"
        style={{
          alignSelf: 'flex-end',
          color: mine ? tokens['primary-foreground'] : tokens['text-secondary'],
          writingDirection: 'ltr',
        }}
      >
        {sentAt}
      </Text>
    </View>
  );
});
