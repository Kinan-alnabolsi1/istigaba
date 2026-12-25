// Voice message (FR-014, FR-018, NFR-019; design 10-voice-message), opened from the assistant's mic
// button. Recording starts after the microphone permission (Q3) and stops itself at 59 s; Stop sends
// the finalized file, which is checked against the limits first (60,000 ms, 5 MB). A 201 returns to
// the assistant with the draft id (Q2), where the transcript and the extracted card are shown. The
// trash deletes the recording and returns (Q4); leaving the screen deletes it too (useVoiceDraft).
// Back during the upload asks first (Q15). 503 `ai_component_unavailable` (only that code) replaces
// this screen with the manual form, empty (no transcript exists; the recording is already deleted and
// is never attached), once (P5, S8 plan §13.2). 429 adds a "Write a manual report" link (Q14). States
// other than recording have no design page (built from the same styles; needs review).
import { Button, FormMessage, Text, useTokens } from '@istigaba/ui';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, BackHandler, Linking, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '../../../components/BackHeader';
import { useMessageText } from '../../../lib/messages';
import { PrivacyNote } from '../components/PrivacyNote';
import { RecordControls } from '../components/RecordControls';
import { RecordingTimer } from '../components/RecordingTimer';
import { Waveform } from '../components/Waveform';
import { manualFallbackHref, manualLinkHref } from '../errors';
import { useVoiceDraft, type VoiceDraftStep } from '../hooks/useVoiceDraft';
import { VOICE_DRAFT_LIMITS, type VoiceRefusal } from '../voice-draft';

const MB = 1024 * 1024;

function refusalMessage(reason: VoiceRefusal): { key: string; params?: Record<string, number> } {
  switch (reason) {
    case 'tooLong':
      return {
        key: 'mobile:aiDraft.voice.tooLong',
        params: { max: VOICE_DRAFT_LIMITS.maxDurationMs / 1000 },
      };
    case 'tooLarge':
      return {
        key: 'mobile:aiDraft.voice.tooLarge',
        params: { max: VOICE_DRAFT_LIMITS.maxBytes / MB },
      };
    case 'empty':
      return { key: 'mobile:aiDraft.voice.failed' };
    default:
      return { key: 'mobile:aiDraft.voice.unreadable' };
  }
}

/** The "● Recording" label: a dot and the word, never colour alone. */
function RecordingLabel() {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View className="flex-row items-center gap-2">
      <View
        className="h-2.5 w-2.5 rounded-full"
        style={{ backgroundColor: tokens['recording-fg'] }}
      />
      <Text variant="label" weight={700} style={{ color: tokens['recording-fg'] }}>
        {t('mobile:aiDraft.voice.recording')}
      </Text>
    </View>
  );
}

function SendingState({ step }: { step: Extract<VoiceDraftStep, { name: 'sending' }> }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const uploading = step.progress !== null && step.progress < 100;
  return (
    <View accessibilityLiveRegion="polite" className="items-center gap-3 py-4">
      <ActivityIndicator size="large" color={tokens['callout-info-fg']} />
      <Text variant="body" className="text-center" style={{ color: tokens['text-secondary'] }}>
        {uploading
          ? t('mobile:aiDraft.voice.uploading', { percent: step.progress })
          : t('mobile:aiDraft.voice.processing')}
      </Text>
    </View>
  );
}

export function VoiceMessageScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const router = useRouter();
  const text = useMessageText();
  const handedOff = useRef(false);
  const flow = useVoiceDraft({
    onCreated: (draft) =>
      router.dismissTo({ pathname: '/ai-draft', params: { draftId: draft.id } }),
    onLeave: () => router.back(),
    onUnavailable: () => {
      if (handedOff.current) return;
      handedOff.current = true;
      router.replace(manualFallbackHref(null));
    },
  });
  const { step } = flow;
  const sendingRef = useRef(false);
  sendingRef.current = flow.isSending;
  useEffect(
    () => () => {
      sendingRef.current = false;
    },
    [],
  );

  /** Q15: during the upload Back asks first; confirming aborts (the file is deleted after it settles). */
  const goBack = useCallback(() => {
    if (!sendingRef.current) {
      router.back();
      return;
    }
    Alert.alert(t('mobile:aiDraft.voice.leaveTitle'), t('mobile:aiDraft.voice.leaveBody'), [
      { text: t('mobile:aiDraft.voice.leaveCancel'), style: 'cancel' },
      {
        text: t('mobile:aiDraft.voice.leaveConfirm'),
        style: 'destructive',
        onPress: () => {
          // The upload ended while the dialog was open: the app has already moved on (the draft, the
          // manual form or an error), so Back would leave the wrong screen.
          if (!sendingRef.current) return;
          flow.abandon();
          router.back();
        },
      },
    ]);
  }, [flow, router, t]);

  // Android back button: same as the header arrow while sending; otherwise the default (leaving the
  // screen deletes an unsent recording).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!sendingRef.current) return false;
      goBack();
      return true;
    });
    return () => sub.remove();
  }, [goBack]);

  const recording = step.name === 'recording';
  const busyRecorder = flow.recorderPhase === 'starting' || flow.recorderPhase === 'stopping';
  const errorMessage =
    step.name === 'refused'
      ? text(refusalMessage(step.reason))
      : step.name === 'failed'
        ? text(step.failure.message)
        : step.name === 'recordFailed'
          ? t('mobile:aiDraft.voice.failed')
          : null;

  return (
    <View className="flex-1 bg-background">
      <BackHeader title={t('mobile:aiDraft.voice.title')} onBack={goBack} />
      <ScrollView contentContainerClassName="grow justify-between gap-6 px-6 pb-4 pt-10">
        <View className="items-center gap-4">
          {recording && flow.recorderPhase === 'recording' ? <RecordingLabel /> : null}
          {recording && flow.recorderPhase === 'starting' ? (
            <Text variant="label" style={{ color: tokens['text-secondary'] }}>
              {t('mobile:aiDraft.voice.starting')}
            </Text>
          ) : null}
          <RecordingTimer elapsedMs={flow.elapsedMs} />
          <Text variant="body" className="text-center" style={{ color: tokens['text-secondary'] }}>
            {t('mobile:aiDraft.voice.hint')}
          </Text>
          <Waveform elapsedMs={flow.elapsedMs} maxMs={VOICE_DRAFT_LIMITS.autoStopMs} />

          {flow.notice === 'limit' && step.name === 'sending' ? (
            <FormMessage
              tone="info"
              message={t('mobile:aiDraft.voice.limitReached', {
                max: VOICE_DRAFT_LIMITS.autoStopMs / 1000,
              })}
            />
          ) : null}
          {flow.notice === 'interrupted' && step.name === 'ready' ? (
            <FormMessage tone="info" message={t('mobile:aiDraft.voice.interrupted')} />
          ) : null}

          {recording ? (
            <RecordControls
              mainLabel={t('mobile:aiDraft.voice.stop')}
              mainIcon="stop"
              caption={t('mobile:aiDraft.voice.stopCaption')}
              deleteLabel={t('mobile:aiDraft.voice.delete')}
              onMain={() => void flow.stop()}
              onDelete={() => void flow.discard()}
              busy={busyRecorder}
            />
          ) : null}
          {step.name === 'ready' ? (
            <RecordControls
              mainLabel={t('mobile:aiDraft.voice.send')}
              mainIcon="send"
              caption={t('mobile:aiDraft.voice.sendCaption')}
              deleteLabel={t('mobile:aiDraft.voice.delete')}
              onMain={() => void flow.send()}
              onDelete={() => void flow.discard()}
              busy={false}
            />
          ) : null}
          {step.name === 'sending' ? <SendingState step={step} /> : null}
          {errorMessage ? (
            <View className="w-full gap-3">
              <FormMessage tone="danger" message={errorMessage} />
              <Button label={t('mobile:aiDraft.voice.retry')} onPress={() => void flow.record()} />
              {step.name === 'failed' && step.failure.rateLimited ? (
                <Button
                  variant="outline"
                  label={t('mobile:aiDraft.fallback.manualLink')}
                  onPress={() => router.push(manualLinkHref(null))}
                />
              ) : null}
            </View>
          ) : null}
          {step.name === 'blocked' ? (
            <View className="w-full gap-3">
              <FormMessage tone="info" message={t('mobile:permissions.microphone.denied')} />
              <Button
                variant="outline"
                label={t('mobile:permissions.openSettings')}
                onPress={() => void Linking.openSettings()}
              />
            </View>
          ) : null}
        </View>
        <SafeAreaView edges={['bottom']}>
          <PrivacyNote
            text={t('mobile:aiDraft.voice.privacy')}
            variant="card"
            testID="voice-privacy-note"
          />
        </SafeAreaView>
      </ScrollView>
    </View>
  );
}
