// AI assistant (FR-013; design 09-ai-assistant), opened from the home card. S8 P1 is the shell: back
// header with title and subtitle, the intro bubble anchored to the bottom of the conversation, the
// identity note (NFR-014) and the composer (voice button at the start, text field, send at the end).
// Sending a description (P2) and the voice message (P3) are not wired yet, so the composer is shown
// disabled and the screen makes no request. Nothing here creates a draft or a report (FR-017, H5).
import { font, typeScale } from '@istigaba/config';
import { Lock, Mic, Send, Text, useLang, useTokens } from '@istigaba/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '../../../components/BackHeader';
import { ChatBubble } from '../components/ChatBubble';

function PrivacyNote() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = t('mobile:aiDraft.assistant.privacy');
  return (
    <View
      testID="ai-privacy-note"
      accessible
      accessibilityLabel={text}
      className="flex-row items-start gap-2 px-4 pt-3"
    >
      <Lock
        size={16}
        color={tokens['text-secondary']}
        strokeWidth={2}
        style={{ marginTop: 2 }}
        testID="ai-privacy-lock"
      />
      <Text
        variant="caption"
        className="flex-1 text-start"
        style={{ color: tokens['text-secondary'] }}
      >
        {text}
      </Text>
    </View>
  );
}

/** Disabled until P2/P3 wire sending and the voice message (no design for the disabled look). */
function Composer() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const lang = useLang();
  const disabled = true;
  return (
    <View className="flex-row items-center gap-3 px-4 py-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('mobile:aiDraft.assistant.voice')}
        accessibilityState={{ disabled }}
        disabled={disabled}
        className="h-12 w-12 items-center justify-center rounded-md bg-surface-tint opacity-60"
      >
        <Mic size={22} color={tokens['callout-info-fg']} strokeWidth={2} />
      </Pressable>
      <View className="min-h-12 flex-1 justify-center rounded-full border border-input bg-card px-4 opacity-60">
        <TextInput
          editable={false}
          accessibilityLabel={t('mobile:aiDraft.assistant.placeholder')}
          accessibilityState={{ disabled }}
          placeholder={t('mobile:aiDraft.assistant.placeholder')}
          placeholderTextColor={tokens['text-placeholder']}
          className="min-h-12 text-start"
          style={{
            color: tokens.foreground,
            fontFamily: font.native[lang][400],
            fontSize: typeScale['body-lg'].size,
          }}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('mobile:aiDraft.assistant.send')}
        accessibilityState={{ disabled }}
        disabled={disabled}
        className="h-12 w-12 items-center justify-center rounded-full bg-primary opacity-60"
      >
        {/* The paper plane points along the reading direction (mirrored in Arabic). */}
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

export function AssistantScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <View className="flex-1 bg-background">
      <BackHeader
        title={t('mobile:aiDraft.assistant.title')}
        subtitle={t('mobile:aiDraft.assistant.subtitle')}
        onBack={() => router.back()}
      />
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="grow justify-end gap-3 p-4"
        >
          <ChatBubble testID="ai-bubble-assistant">
            {t('mobile:aiDraft.assistant.intro')}
          </ChatBubble>
        </ScrollView>
        <SafeAreaView edges={['bottom']} className="border-t border-border bg-card">
          <PrivacyNote />
          <Composer />
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}
