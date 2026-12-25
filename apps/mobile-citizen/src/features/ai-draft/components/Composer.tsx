// Assistant composer (design 09): voice button at the start, the description field, the round send
// button at the end (its paper plane points along the reading direction). The screen decides when
// each control is enabled; a disabled control is exposed through accessibilityState, not colour only.
import { font, typeScale } from '@istigaba/config';
import { Mic, Send, useLang, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, TextInput, View } from 'react-native';

export function Composer({
  value,
  onChangeText,
  onSend,
  onVoice,
  editable,
  canSend,
  canRecord,
}: {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  onVoice: () => void;
  editable: boolean;
  canSend: boolean;
  canRecord: boolean;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const lang = useLang();
  return (
    <View className="flex-row items-end gap-3 px-4 py-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('mobile:aiDraft.assistant.voice')}
        accessibilityState={{ disabled: !canRecord }}
        disabled={!canRecord}
        onPress={onVoice}
        className={`h-12 w-12 items-center justify-center rounded-md bg-surface-tint ${canRecord ? '' : 'opacity-60'}`}
      >
        <Mic size={22} color={tokens['callout-info-fg']} strokeWidth={2} />
      </Pressable>
      {/* `collapsable={false}`: the box must own the text field in every state. Without it only
          `opacity-60` made it a stacking context, so enabling the field again moved the native input
          to another parent; when that met the 503 hand-off (the stack removing this screen) Android
          threw "The specified child already has a parent" (S8-01). */}
      <View
        testID="ai-composer-box"
        collapsable={false}
        className={`min-h-12 flex-1 justify-center rounded-3xl border border-input bg-card px-4 ${editable ? '' : 'opacity-60'}`}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          editable={editable}
          multiline
          accessibilityLabel={t('mobile:aiDraft.assistant.placeholder')}
          accessibilityState={{ disabled: !editable }}
          placeholder={t('mobile:aiDraft.assistant.placeholder')}
          placeholderTextColor={tokens['text-placeholder']}
          className="max-h-32 min-h-12 py-3 text-start"
          style={{
            color: tokens.foreground,
            fontFamily: font.native[lang][400],
            fontSize: typeScale['body-lg'].size,
            textAlignVertical: 'center',
          }}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('mobile:aiDraft.assistant.send')}
        accessibilityState={{ disabled: !canSend }}
        disabled={!canSend}
        onPress={onSend}
        className={`h-12 w-12 items-center justify-center rounded-full bg-primary ${canSend ? '' : 'opacity-60'}`}
      >
        <Send
          size={20}
          color={tokens['primary-foreground']}
          strokeWidth={2}
          style={{ transform: [{ scaleX: lang === 'ar' ? -1 : 1 }] }}
        />
      </Pressable>
    </View>
  );
}
