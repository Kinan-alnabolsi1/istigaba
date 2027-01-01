// AI assistant (FR-013, FR-014, FR-015; design 09-ai-assistant), opened from the home card.
// - P1: back header with title and subtitle, the intro bubble anchored to the bottom, the identity
//   note (NFR-014) and the composer.
// - P2: the trimmed description is sent once with `createFromText`; the user bubble appears at send
//   time with a "working" bubble; on 201 the draft is cached and the result bubble shows the
//   extracted-data card. Any error puts the text back in the composer (nothing is lost) and shows a
//   localized message.
// - P5 (S8 plan §13.2, Q12, Q14): 503 `ai_component_unavailable` (only that code) replaces this screen
//   with the manual form, the text in the `description` route param, once per visit; nothing is sent
//   there by itself. 429 shows the wait and a "Write a manual report" link the citizen may press.
// - 422 `input_too_long` (Contract Notes §S8): its message and the same manual link sit directly
//   below the composer, which keeps the full text (never cut).
// - P3 (Q2): the voice screen returns here with `draftId`; the transcript becomes the user bubble.
// One draft per visit (Q11): after a draft exists the composer is disabled. The visit ends when the
// draft is confirmed, cancelled or gone (404): this screen stays mounted under the review and the
// report, so it then starts afresh instead of offering the finished draft (S8-04). Nothing here confirms a
// draft or creates a report: the card only opens the review (FR-017, H5).
import { toApiError } from '@istigaba/api-client';
import { Button, FormMessage, KeyboardAvoider, Text } from '@istigaba/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '../../../components/BackHeader';
import { useMessageText } from '../../../lib/messages';
import { useReportDates } from '../../my-reports';
import type { AiDraft } from '../api/aiDrafts.api';
import { ChatBubble, ErrorBubble, PendingBubble, UserBubble } from '../components/ChatBubble';
import { Composer } from '../components/Composer';
import { isLongTranscript } from '../components/ReviewGuidance';
import { ExtractedDraftCard } from '../components/ExtractedDraftCard';
import { PrivacyNote } from '../components/PrivacyNote';
import {
  describeAiDraftError,
  manualFallbackHref,
  manualLinkHref,
  type AiDraftFailure,
} from '../errors';
import { useAiDraft } from '../hooks/useAiDraft';
import { useCreateTextDraft } from '../hooks/useCreateTextDraft';
import { sendableDescription } from '../schemas/assistant.schema';
import { isEditable } from '../schemas/review.schema';

/** The message the citizen sent in this visit, kept until the draft or an error replaces it. */
interface SentMessage {
  text: string;
  at: string;
}

/** The review screen of a draft, `/ai-draft/[draftId]` (S8 P4). */
const reviewHref = (draftId: string) => ({
  pathname: '/ai-draft/[draftId]' as const,
  params: { draftId },
});

function ResultBubble({ draft, onReview }: { draft: AiDraft; onReview: (() => void) | undefined }) {
  const { t } = useTranslation();
  return (
    <ChatBubble testID="ai-bubble-result">
      <Text variant="body-lg" className="text-start">
        {t(
          draft.input_mode === 'voice'
            ? 'mobile:aiDraft.assistant.resultVoice'
            : 'mobile:aiDraft.assistant.result',
        )}
      </Text>
      <ExtractedDraftCard draft={draft} onReview={onReview} />
    </ChatBubble>
  );
}

export function AssistantScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const text = useMessageText();
  const { time } = useReportDates();
  const params = useLocalSearchParams<{ draftId?: string }>();
  const routeDraftId = typeof params.draftId === 'string' && params.draftId ? params.draftId : null;

  const [value, setValue] = useState('');
  const [sent, setSent] = useState<SentMessage | null>(null);
  const [failure, setFailure] = useState<AiDraftFailure | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  /** The voice draft of the route once it is finished: the route param itself does not change. */
  const [closedRouteId, setClosedRouteId] = useState<string | null>(null);
  const create = useCreateTextDraft();
  const inFlight = useRef(false);
  /** The hand-off to the manual form happens once per visit (P5). */
  const handedOff = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const draftId = createdId ?? (routeDraftId === closedRouteId ? null : routeDraftId);
  const draftQuery = useAiDraft(draftId);
  const loaded = draftQuery.data ?? null;
  const gone = draftQuery.isError && toApiError(draftQuery.error).status === 404;
  /** Confirmed, cancelled or gone: nothing of this draft may be offered again (S8-04). */
  const finished = gone || (loaded !== null && !isEditable(loaded));
  const draft = finished ? null : loaded;
  useEffect(() => {
    if (!finished) return;
    setCreatedId(null);
    setClosedRouteId(routeDraftId);
    setSent(null);
    // A draft that could never be shown still says why; one the citizen already saw does not.
    if (gone && loaded === null) setFailure(describeAiDraftError(draftQuery.error, 'input_text'));
  }, [finished, gone, loaded, draftQuery.error, routeDraftId]);
  const pending = create.isPending || (draftId !== null && draftQuery.isPending);
  const hasDraft = draftId !== null;
  const canSend = !pending && !hasDraft && sendableDescription(value) !== null;

  const send = async () => {
    const description = sendableDescription(value);
    if (description === null || inFlight.current || hasDraft) return;
    inFlight.current = true;
    setSent({ text: description, at: new Date().toISOString() });
    setValue('');
    setFailure(null);
    try {
      const created = await create.mutateAsync(description);
      if (mounted.current) setCreatedId(created.id);
    } catch (error) {
      if (!mounted.current) return;
      // The text goes back into the composer: an error never loses what the citizen wrote.
      setValue(description);
      setSent(null);
      const described = describeAiDraftError(error, 'input_text');
      setFailure(described);
      if (described.unavailable && !handedOff.current) {
        handedOff.current = true;
        router.replace(manualFallbackHref(description));
      }
    } finally {
      inFlight.current = false;
    }
  };

  // The citizen's bubble: the text sent in this visit, else the transcript of a voice draft.
  const userMessage: SentMessage | null =
    sent ??
    (draft?.input_mode === 'voice' && draft.input_text?.trim()
      ? { text: draft.input_text.trim(), at: draft.created_at }
      : null);
  const loadFailure =
    draftQuery.isError && !create.isPending
      ? describeAiDraftError(draftQuery.error, 'input_text')
      : null;
  const shownFailure = failure ?? loadFailure;
  /** `input_too_long` is shown under the composer, every other failure as a chat bubble. */
  const composerFailure = shownFailure?.tooLong && !pending ? shownFailure : null;
  // Long transcripts can push the sole review button several screens below the fold.
  const pinReview =
    !pending && draft?.input_mode === 'voice' && isLongTranscript(draft.input_text ?? '');
  const openReview = () => {
    if (draft) router.push(reviewHref(draft.id));
  };
  const openManual = () => router.push(manualLinkHref(value));

  return (
    <View className="flex-1 bg-background">
      <BackHeader
        title={t('mobile:aiDraft.assistant.title')}
        subtitle={t('mobile:aiDraft.assistant.subtitle')}
        onBack={() => router.back()}
      />
      <KeyboardAvoider>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="grow justify-end gap-3 p-4"
        >
          <ChatBubble testID="ai-bubble-assistant">
            {t('mobile:aiDraft.assistant.intro')}
          </ChatBubble>
          {userMessage ? <UserBubble text={userMessage.text} time={time(userMessage.at)} /> : null}
          {pending ? <PendingBubble label={t('mobile:aiDraft.assistant.working')} /> : null}
          {draft && !pending ? (
            <ResultBubble draft={draft} onReview={pinReview ? undefined : openReview} />
          ) : null}
          {shownFailure && !pending && !composerFailure ? (
            <ErrorBubble
              message={text(shownFailure.message)}
              action={
                shownFailure.rateLimited
                  ? { label: t('mobile:aiDraft.fallback.manualLink'), onPress: openManual }
                  : undefined
              }
            />
          ) : null}
        </ScrollView>
        <SafeAreaView edges={['bottom']} className="border-t border-border bg-card">
          <PrivacyNote text={t('mobile:aiDraft.assistant.privacy')} />
          {pinReview ? (
            <View testID="ai-voice-review-footer" className="px-4 pb-3">
              <Button label={t('mobile:aiDraft.card.review')} onPress={openReview} />
            </View>
          ) : (
            <Composer
              value={value}
              onChangeText={(next) => {
                setValue(next);
                if (failure) setFailure(null);
              }}
              onSend={() => void send()}
              onVoice={() => router.push('/ai-draft/voice')}
              editable={!pending && !hasDraft}
              canSend={canSend}
              canRecord={!pending && !hasDraft}
            />
          )}
          {composerFailure ? (
            <View
              testID="ai-composer-error"
              accessibilityLiveRegion="polite"
              className="gap-2 px-4 pb-3"
            >
              <FormMessage tone="danger" message={text(composerFailure.message)} />
              <Button
                variant="outline"
                label={t('mobile:aiDraft.fallback.manualLink')}
                onPress={openManual}
              />
            </View>
          ) : null}
        </SafeAreaView>
      </KeyboardAvoider>
    </View>
  );
}
