// Voice note recorder (FR-007, D-24: ≤ 60 s; it stops itself at 59 s, VOICE_NOTE_AUTO_STOP_MS).
// No design page: built from the card and button styles with the recording tokens
// (DESIGN_TOKENS.md §5.11, `display-timer`); needs review.
// The recorder exists only while the sheet is open; closing it in any way discards an unfinished
// recording (services/audio).
import { Button, Check, FormMessage, Mic, Text, useTokens } from '@istigaba/ui';
import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { formatDuration } from '../../../lib/format';
import {
  useVoiceRecorder,
  type VoiceRecording,
  type VoiceStopReason,
} from '../../../services/audio';
import { VOICE_NOTE_AUTO_STOP_MS } from '../attachment-limits';

const MAX_MS = VOICE_NOTE_AUTO_STOP_MS;

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  /** The form now owns the file (and deletes it); called before `onClose`. */
  onRecorded: (recording: VoiceRecording, reason: VoiceStopReason) => void;
}

function RecorderPanel({ onClose, onRecorded }: Omit<SheetProps, 'visible'>) {
  const { t } = useTranslation();
  const tokens = useTokens();
  // Read from the context so the sheet also renders without a provider (tests, Expo Go overlays).
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const [failed, setFailed] = useState(false);
  const recorder = useVoiceRecorder({
    maxMs: MAX_MS,
    onRecorded: (recording, reason) => {
      onRecorded(recording, reason);
      onClose();
    },
    onFailed: () => setFailed(true),
  });
  const recording = recorder.phase === 'recording';
  const busy = recorder.phase === 'starting' || recorder.phase === 'stopping';
  const max = formatDuration(MAX_MS);
  const elapsed = formatDuration(recorder.elapsedMs);

  const cancel = async () => {
    await recorder.cancel();
    onClose();
  };

  return (
    <View className="flex-1 justify-end" style={{ backgroundColor: tokens.scrim }}>
      <View
        className="gap-4 rounded-t-2xl bg-card px-6 pt-6"
        style={{ paddingBottom: Math.max(bottomInset, 16) + 8 }}
      >
        <View className="flex-row items-center gap-2">
          <Mic size={22} color={tokens['callout-info-fg']} strokeWidth={2} />
          <Text variant="title-sm" className="flex-1 text-start" accessibilityRole="header">
            {t('mobile:reports.voice.title')}
          </Text>
        </View>
        <Text variant="caption" className="text-start" style={{ color: tokens['text-secondary'] }}>
          {t('mobile:reports.voice.hint', { max: MAX_MS / 1000 })}
        </Text>

        <View className="items-center gap-2 py-2">
          <Text
            variant="display-timer"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
              color: recording ? tokens['recording-fg'] : tokens.foreground,
              fontVariant: ['tabular-nums'],
              writingDirection: 'ltr',
            }}
          >
            {elapsed}
          </Text>
          {recording ? (
            // The state is said in words next to the dot, never by colour alone.
            <View className="flex-row items-center gap-2">
              <View
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: tokens['recording-fg'] }}
              />
              <Text variant="label" weight={600} style={{ color: tokens['recording-fg'] }}>
                {t('mobile:reports.voice.recording', { elapsed, max })}
              </Text>
            </View>
          ) : null}
        </View>

        {failed && !recording ? (
          <FormMessage tone="danger" message={t('mobile:reports.voice.failed')} />
        ) : null}

        {recording || recorder.phase === 'stopping' ? (
          <Button
            icon={Check}
            label={t('mobile:reports.voice.stop')}
            onPress={() => void recorder.stop()}
            loading={busy}
          />
        ) : (
          <Button
            icon={Mic}
            label={t('mobile:reports.voice.start')}
            onPress={() => {
              setFailed(false);
              void recorder.start();
            }}
            loading={busy}
          />
        )}
        <Button
          variant="outline"
          label={t('mobile:reports.voice.cancel')}
          onPress={() => void cancel()}
          disabled={recorder.phase === 'stopping'}
        />
      </View>
    </View>
  );
}

export function VoiceRecorderSheet({ visible, onClose, onRecorded }: SheetProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      // Android back: same as Cancel (the panel's unmount discards an unfinished recording).
      onRequestClose={onClose}
    >
      {visible ? <RecorderPanel onClose={onClose} onRecorded={onRecorded} /> : null}
    </Modal>
  );
}
