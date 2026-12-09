// The composer of design 12: a rounded multi-line field and a round send button (FR-025).
// - The text never goes past 4000 code points (Q5): typing or pasting more is cut at the limit, so a
//   4001st character cannot be entered. The counter shows only past 3800.
// - Send is off for empty or spaces-only text (Q4), while sending, during a 429 cooldown (NFR-011) and
//   when the report is closed (D-18) or not loaded yet. When off, the field stays readable.
// - The send icon points along the reading direction (mirrored in Arabic, as in the design pages).
// - The status line under the field (sending, errors) has no design page (no design, needs review).
import { font, typeScale } from '@istigaba/config';
import { Send, Text, useLang, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import {
  CHAT_COUNTER_THRESHOLD,
  CHAT_MESSAGE_MAX_LENGTH,
  chatMessageLength,
} from '../schemas/message.schema';

/** The text cut to the 4000 code point limit (an emoji or a combined letter is never split in half). */
export function limitChatText(text: string): string {
  return chatMessageLength(text) <= CHAT_MESSAGE_MAX_LENGTH
    ? text
    : Array.from(text).slice(0, CHAT_MESSAGE_MAX_LENGTH).join('');
}

export interface ChatComposerProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  /** False for a closed report (D-18) or before the report is loaded. */
  editable: boolean;
  isSending: boolean;
  /** A 429 cooldown is running (NFR-011). */
  coolingDown: boolean;
  /** A message under the field: a send failure or the 422 field error. */
  status?: { text: string; tone: 'danger' | 'info' } | undefined;
}

export function ChatComposer({
  value,
  onChangeText,
  onSend,
  editable,
  isSending,
  coolingDown,
  status,
}: ChatComposerProps) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const lang = useLang();
  const length = chatMessageLength(value);
  const empty = value.trim().length === 0;
  const disabled = !editable || isSending || coolingDown || empty;

  return (
    <View className="gap-2 border-t border-border bg-card px-4 pb-3 pt-3">
      {length > CHAT_COUNTER_THRESHOLD ? (
        <Text
          testID="chat-counter"
          variant="caption"
          accessibilityLiveRegion="polite"
          className="text-end"
          style={{
            color:
              length >= CHAT_MESSAGE_MAX_LENGTH ? tokens['danger-text'] : tokens['text-secondary'],
          }}
        >
          {t('mobile:chat.counter', { count: length, max: CHAT_MESSAGE_MAX_LENGTH })}
        </Text>
      ) : null}
      <View className="flex-row items-end gap-3">
        <TextInput
          testID="chat-input"
          value={value}
          onChangeText={(text) => onChangeText(limitChatText(text))}
          editable={editable}
          multiline
          accessibilityLabel={t('mobile:chat.placeholder')}
          accessibilityState={{ disabled: !editable }}
          placeholder={t('mobile:chat.placeholder')}
          placeholderTextColor={tokens['text-placeholder']}
          className="max-h-32 min-h-12 flex-1 rounded-3xl border border-input px-4 py-3 text-start"
          style={{
            color: editable ? tokens.foreground : tokens['text-disabled'],
            backgroundColor: editable ? tokens.card : tokens['disabled-bg'],
            fontFamily: font.native[lang][400],
            fontSize: typeScale['body-lg'].size,
            textAlignVertical: 'center',
          }}
        />
        <Pressable
          testID="chat-send"
          accessibilityRole="button"
          accessibilityLabel={isSending ? t('mobile:chat.sending') : t('mobile:chat.send')}
          accessibilityState={{ disabled, busy: isSending }}
          disabled={disabled}
          onPress={onSend}
          hitSlop={4}
          className="h-12 w-12 items-center justify-center rounded-full"
          style={{
            backgroundColor: disabled && !isSending ? tokens['disabled-bg'] : tokens.primary,
          }}
        >
          {isSending ? (
            <ActivityIndicator color={tokens['primary-foreground']} />
          ) : (
            <View style={lang === 'ar' ? { transform: [{ scaleX: -1 }] } : undefined}>
              <Send
                size={22}
                color={disabled ? tokens['text-disabled'] : tokens['primary-foreground']}
                strokeWidth={2}
              />
            </View>
          )}
        </Pressable>
      </View>
      {status ? (
        <Text
          testID="chat-composer-status"
          variant="caption"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="text-start"
          style={{
            color: status.tone === 'danger' ? tokens['danger-text'] : tokens['text-secondary'],
          }}
        >
          {status.text}
        </Text>
      ) : null}
    </View>
  );
}
