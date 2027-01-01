// Draft review, `/ai-draft/[draftId]` (FR-015, FR-016, FR-017, FR-009; design 11-ai-review; S8 plan
// §12, owner decisions Q8, Q9, Q10). Opened from the assistant's extracted-data card.
// - The draft comes from the TanStack cache (put there by the create call) or `getAiDraft`. Nothing
//   confirmable is shown before a valid, editable draft is loaded.
// - Null extracted fields read "Not determined"; nothing is guessed (S8-G4).
// - "Confirm and send report": local validation → one PATCH of the changed fields (only when there
//   are any) → `confirmAiDraft` only after the PATCH succeeded → the report opens. A failed PATCH
//   keeps the edits and never confirms; a failed confirm never claims success. A double tap runs the
//   sequence once (a ref guard, the busy button).
// - "Discard draft", the header arrow and Android Back ask first; only "Discard draft" in the dialog
//   calls `cancelAiDraft`, once; the screen is left only after the cancel succeeded. The iOS swipe is
//   off for this route (AuthGate), so no back path skips the dialog.
// - A confirmed or cancelled draft is read-only (409 on PATCH/confirm/cancel reloads it).
// - PC-1 (P1): next to Confirm, before sending, a note says the confirmed description is shared with
//   the operations room and the assigned field unit (Contract Notes §S8). The text is never rewritten.
// - Huawei follow-up: a refused Confirm (local check or server 422) leads to the first field that needs
//   attention and names the fields above the button (H1); a type that was missing or changed asks for
//   a look at the severity, without blocking (H2); a voice draft shows its original text (H3).
// Loading, error, saving, read-only states, the type sheet and the dialog have no design (needs review).
import { zodResolver } from '@hookform/resolvers/zod';
import { toApiError } from '@istigaba/api-client';
import { toFormErrors, type Message } from '@istigaba/mobile-auth';
import { Button, Check, FormMessage, Text, TextField, useTokens } from '@istigaba/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, BackHandler, View } from 'react-native';
import { BackHeader } from '../../../components/BackHeader';
import { Screen } from '../../../components/Screen';
import { useMessageText, useTranslate } from '../../../lib/messages';
import { myReportsKeys } from '../../my-reports';
import { aiDraftsApi, type AiDraft } from '../api/aiDrafts.api';
import { PrivacyNote } from '../components/PrivacyNote';
import { ReviewCheck, VoiceOriginal } from '../components/ReviewGuidance';
import {
  DeviceLocationLine,
  DiscardButton,
  DraftInfoBanner,
  HideIdentityField,
  SeverityChips,
  TypeSelect,
} from '../components/ReviewFields';
import { aiDraftKeys, useAiDraft } from '../hooks/useAiDraft';
import { useDeviceLocation } from '../hooks/useDeviceLocation';
import { useRevealField } from '../hooks/useRevealField';
import {
  changedFields,
  createReviewSchema,
  draftToForm,
  isDraftId,
  isEditable,
  SERVER_FIELD,
  type ReviewFormField,
  type ReviewFormInput,
  type ReviewFormValues,
} from '../schemas/review.schema';

/** Server codes that belong under the type field (confirm 422, update 422 for the SOS type). */
const TYPE_CODES = new Set(['report_type_required', 'sos_type_not_allowed']);

/** The fields as they stand on the screen, with the label that names each one above Confirm. */
const FIELD_LABELS: readonly (readonly [ReviewFormField, string])[] = [
  ['type', 'mobile:aiDraft.review.type'],
  ['severity', 'mobile:aiDraft.review.severity'],
  ['location_text', 'mobile:aiDraft.review.locationText'],
  ['description', 'mobile:aiDraft.review.description'],
  ['is_anonymous', 'mobile:aiDraft.review.anonymous'],
];

type Phase = 'idle' | 'confirming' | 'cancelling';

function useLeave() {
  const router = useRouter();
  return {
    back: () => (router.canGoBack() ? router.back() : router.dismissTo('/')),
    home: () => router.dismissTo('/'),
    /**
     * S8-G8: a fresh assistant, not the earlier one in the stack (it still holds the gone draft and
     * keeps its composer closed): back to home, then the assistant opens anew.
     */
    assistant: () => {
      router.dismissTo('/');
      router.push('/ai-draft');
    },
    report: (id: string) => router.replace({ pathname: '/reports/[id]', params: { id } }),
  };
}

/** Loading, unavailable, load error and read-only drafts: a message and one way out. */
function StateView({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const leave = useLeave();
  return (
    <View className="flex-1 bg-background">
      <BackHeader title={t('mobile:aiDraft.review.title')} onBack={leave.back} />
      <Screen header>
        <View className="gap-4">{children}</View>
      </Screen>
    </View>
  );
}

function ReviewForm({ draft }: { draft: AiDraft }) {
  const { t, i18n } = useTranslation();
  const translate = useTranslate();
  const text = useMessageText();
  const router = useRouter();
  const leave = useLeave();
  const queryClient = useQueryClient();
  const location = useDeviceLocation();
  const key = aiDraftKeys.detail(draft.id);

  const [phase, setPhase] = useState<Phase>('idle');
  const [formError, setFormError] = useState<Message | null>(null);
  const busy = useRef(false);
  const dialogOpen = useRef(false);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  // The latest server state of the draft: the PATCH baseline. Updated by a successful PATCH, so a
  // retried confirm never sends the same edits twice.
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
  }, [draft]);

  const schema = useMemo(() => createReviewSchema(translate), [translate, i18n.language]);
  const { control, handleSubmit, setError, clearErrors, formState, watch } = useForm<
    ReviewFormInput,
    unknown,
    ReviewFormValues
  >({ resolver: zodResolver(schema), defaultValues: draftToForm(draft), shouldFocusError: false });

  // H1: `submitCount` moves once per press of Confirm, after the check and the requests, together with
  // the errors they left. So one place covers the local check and the server's 422, also when the same
  // error comes back.
  const { errors, submitCount } = formState;
  const invalid = FIELD_LABELS.filter(([name]) => errors[name] !== undefined);
  const firstInvalid = invalid[0]?.[0];
  const { scrollRef, contentRef, onScrollLayout, reveal, fieldRef, inputRef, controlRef } =
    useRevealField();
  const answered = useRef(0);
  useEffect(() => {
    if (submitCount === answered.current) return;
    answered.current = submitCount;
    if (firstInvalid) reveal(firstInvalid);
  }, [submitCount, firstInvalid, reveal]);

  // H2: against the draft as it was opened; a saved edit replaces `draft` but not what was proposed.
  const [opened] = useState(draft);
  const [returnVisible, setReturnVisible] = useState(false);
  const type = watch('type');
  const severity = watch('severity');
  const typeNeedsCheck = !opened.extracted_type || type?.id !== opened.extracted_type.id;
  // An `edited` draft may hold the citizen's own severity: only an untouched one is "suggested".
  const severityIsSuggested =
    opened.status === 'pending_review' && severity === (opened.extracted_severity ?? null);
  const original = opened.input_mode === 'voice' ? (opened.input_text?.trim() ?? '') : '';

  /** Field messages where the server names a field; 409/404 reload the draft (it changed or is gone). */
  const showError = useCallback(
    (error: unknown) => {
      const { status, code } = toApiError(error);
      const result = toFormErrors(error, 'other');
      const named = Object.entries(result.fields);
      for (const [serverKey, message] of named) {
        const field = SERVER_FIELD[serverKey];
        if (field) setError(field, { message: text(message) });
      }
      if (TYPE_CODES.has(code)) {
        setError('type', { message: text(result.form ?? { key: 'errors:report_type_required' }) });
        setFormError(null);
        return;
      }
      // Fields with an error are named above the button, so the general text would only repeat it. It
      // stays when the server also names something this form does not show.
      const allShown = named.length > 0 && named.every(([serverKey]) => SERVER_FIELD[serverKey]);
      setFormError(allShown ? null : result.form);
      if (status === 409 || status === 404) void queryClient.invalidateQueries({ queryKey: key });
    },
    [key, queryClient, setError, text],
  );

  const finish = () => {
    busy.current = false;
    if (mounted.current) setPhase('idle');
  };

  const onConfirm = handleSubmit(async (values) => {
    if (busy.current) return;
    busy.current = true;
    setPhase('confirming');
    setFormError(null);
    clearErrors();
    try {
      // 1. Save the edits (Q9). Confirm is never called when this fails.
      const changes = changedFields(latest.current, values);
      if (Object.keys(changes).length > 0) {
        try {
          const saved = await aiDraftsApi.update(draft.id, changes);
          latest.current = saved;
          queryClient.setQueryData(key, saved);
        } catch (error) {
          if (mounted.current) showError(error);
          return;
        }
      }
      // 2. Confirm (FR-017): `{}` or `{ location }` from the device (S8-G9).
      try {
        const result = await aiDraftsApi.confirm(
          draft.id,
          location.point ? { location: location.point } : {},
        );
        queryClient.setQueryData(myReportsKeys.detail(result.report.id), result.report);
        void queryClient.invalidateQueries({ queryKey: ['my-reports', 'list'] });
        void queryClient.invalidateQueries({ queryKey: myReportsKeys.active });
        queryClient.setQueryData(key, result.draft);
        leave.report(result.report.id);
        Alert.alert(t('mobile:aiDraft.review.sent'));
      } catch (error) {
        if (mounted.current) showError(error);
      }
    } finally {
      finish();
    }
  });

  const discard = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setPhase('cancelling');
    setFormError(null);
    try {
      const cancelled = await aiDraftsApi.cancel(draft.id);
      router.dismissTo('/');
      queryClient.setQueryData(key, cancelled);
    } catch (error) {
      if (mounted.current) showError(error);
    } finally {
      finish();
    }
  }, [draft.id, key, queryClient, router, showError]);

  /** Q10: asks before discarding. One dialog at a time; nothing is cancelled before "Discard". */
  const requestDiscard = useCallback(() => {
    if (busy.current || dialogOpen.current) return;
    dialogOpen.current = true;
    const close = () => {
      dialogOpen.current = false;
    };
    Alert.alert(
      t('mobile:aiDraft.review.discardTitle'),
      t('mobile:aiDraft.review.discardBody'),
      [
        { text: t('mobile:aiDraft.review.discardKeep'), style: 'cancel', onPress: close },
        {
          text: t('mobile:aiDraft.review.discardConfirm'),
          style: 'destructive',
          onPress: () => {
            close();
            void discard();
          },
        },
      ],
      { cancelable: true, onDismiss: close },
    );
  }, [discard, t]);

  // Android Back (button and gesture): never leaves this screen directly. While a save, confirm or
  // cancel is running it is swallowed.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy.current) requestDiscard();
      return true;
    });
    return () => sub.remove();
  }, [requestDiscard]);

  const working = phase !== 'idle';
  return (
    <View className="flex-1 bg-background">
      <BackHeader
        title={t('mobile:aiDraft.review.title')}
        onBack={() => {
          if (!busy.current) requestDiscard();
        }}
      />
      <Screen header scroll={{ ref: scrollRef, onLayout: onScrollLayout, testID: 'review-scroll' }}>
        <View ref={contentRef} collapsable={false} className="grow gap-6">
          <DraftInfoBanner mode={draft.input_mode} />
          <View className="gap-4">
            <View ref={fieldRef('type')} collapsable={false} testID="review-field-type">
              <Controller
                control={control}
                name="type"
                render={({ field, fieldState }) => (
                  <TypeSelect
                    controlRef={controlRef('type')}
                    value={field.value}
                    onChange={field.onChange}
                    error={fieldState.error?.message}
                    disabled={working}
                  />
                )}
              />
            </View>
            <View ref={fieldRef('severity')} collapsable={false} testID="review-field-severity">
              <Controller
                control={control}
                name="severity"
                render={({ field, fieldState }) => (
                  <SeverityChips
                    controlRef={controlRef('severity')}
                    value={field.value}
                    onChange={field.onChange}
                    error={fieldState.error?.message}
                    disabled={working}
                  />
                )}
              />
              {returnVisible ? (
                <Button
                  variant="outline"
                  testID="review-return"
                  label={t('mobile:aiDraft.review.returnToConfirm')}
                  disabled={working}
                  onPress={() => scrollRef.current?.scrollToEnd({ animated: true })}
                />
              ) : null}
            </View>
            <View
              ref={fieldRef('location_text')}
              collapsable={false}
              testID="review-field-location_text"
            >
              <Controller
                control={control}
                name="location_text"
                render={({ field, fieldState }) => (
                  <TextField
                    ref={inputRef('location_text')}
                    label={t('mobile:aiDraft.review.locationText')}
                    placeholder={t('mobile:aiDraft.review.notDetermined')}
                    value={field.value}
                    onChangeText={field.onChange}
                    onBlur={field.onBlur}
                    error={fieldState.error?.message}
                    editable={!working}
                  />
                )}
              />
            </View>
            {original ? <VoiceOriginal text={original} /> : null}
            <View
              ref={fieldRef('description')}
              collapsable={false}
              testID="review-field-description"
            >
              <Controller
                control={control}
                name="description"
                render={({ field, fieldState }) => (
                  <TextField
                    ref={inputRef('description')}
                    label={t('mobile:aiDraft.review.description')}
                    placeholder={t('mobile:aiDraft.review.notDetermined')}
                    value={field.value}
                    onChangeText={field.onChange}
                    onBlur={field.onBlur}
                    error={fieldState.error?.message}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                    editable={!working}
                  />
                )}
              />
            </View>
            <DeviceLocationLine
              location={location.state}
              onAttach={() => void location.attach()}
              onRemove={location.remove}
              disabled={working}
            />
            <View
              ref={fieldRef('is_anonymous')}
              collapsable={false}
              testID="review-field-is_anonymous"
            >
              <Controller
                control={control}
                name="is_anonymous"
                render={({ field, fieldState }) => (
                  <HideIdentityField
                    value={field.value}
                    onChange={field.onChange}
                    error={fieldState.error?.message}
                    controlRef={controlRef('is_anonymous')}
                  />
                )}
              />
            </View>
          </View>
          <View className="flex-1" />
          <ReviewCheck
            typeNeedsCheck={typeNeedsCheck}
            typeMissing={type === null}
            severity={severity}
            suggested={severityIsSuggested}
            onSeverity={() => {
              setReturnVisible(true);
              reveal('severity');
            }}
            onDescription={() => reveal('description')}
            disabled={working}
          />
          {invalid.length > 0 ? (
            <FormMessage
              tone="danger"
              message={t('mobile:aiDraft.review.needsFix', {
                fields: invalid.map(([, label]) => t(label)).join(' · '),
              })}
            />
          ) : null}
          {formError ? <FormMessage tone="danger" message={text(formError)} /> : null}
          <View className="gap-2">
            {/* PC-1 (P1): visible next to Confirm before anything is sent. */}
            <PrivacyNote
              text={t('mobile:aiDraft.review.sharedNotice')}
              testID="ai-review-shared-notice"
            />
            <Button
              icon={Check}
              label={t('mobile:aiDraft.review.confirm')}
              onPress={() => void onConfirm()}
              loading={phase === 'confirming'}
              disabled={phase === 'cancelling'}
            />
            <DiscardButton
              label={t('mobile:aiDraft.review.discard')}
              onPress={requestDiscard}
              busy={phase === 'cancelling'}
              disabled={phase === 'confirming'}
            />
          </View>
        </View>
      </Screen>
    </View>
  );
}

export function DraftReviewScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const leave = useLeave();
  const params = useLocalSearchParams<{ draftId?: string }>();
  const draftId = isDraftId(params.draftId) ? params.draftId : null;
  const query = useAiDraft(draftId);

  // S8-G8: 404 = expired (168 h), gone or not the caller's; also after a 404 on PATCH, confirm or
  // cancel, which reloads the draft. Final: no retry, back to the start of the assistant.
  const notFound = query.isError && toApiError(query.error).status === 404;
  if (draftId === null || notFound) {
    return (
      <StateView>
        <FormMessage tone="info" message={t('mobile:aiDraft.review.expired')} />
        <Button label={t('mobile:aiDraft.review.backToAssistant')} onPress={leave.assistant} />
      </StateView>
    );
  }

  const draft = query.data;
  if (draft) {
    if (isEditable(draft)) return <ReviewForm key={draft.id} draft={draft} />;
    if (draft.status === 'confirmed') {
      const reportId = draft.report_id;
      return (
        <StateView>
          <FormMessage tone="success" message={t('mobile:aiDraft.review.alreadyConfirmed')} />
          {reportId ? (
            <Button
              label={t('mobile:aiDraft.review.openReport')}
              onPress={() => leave.report(reportId)}
            />
          ) : null}
        </StateView>
      );
    }
    return (
      <StateView>
        <FormMessage tone="info" message={t('mobile:aiDraft.review.alreadyCancelled')} />
        <Button label={t('mobile:aiDraft.review.home')} onPress={leave.home} />
      </StateView>
    );
  }

  if (query.isError) {
    const error = toFormErrors(query.error, 'other').form ?? { key: 'errors:unknown_error' };
    return (
      <StateView>
        <FormMessage
          tone="danger"
          title={t('mobile:aiDraft.review.loadError')}
          message={text(error)}
        />
        <Button
          variant="outline"
          label={t('mobile:aiDraft.review.retry')}
          onPress={() => void query.refetch()}
        />
      </StateView>
    );
  }

  return (
    <StateView>
      <View accessibilityLiveRegion="polite" className="items-center gap-3 py-8">
        <ActivityIndicator size="large" color={tokens['callout-info-fg']} />
        <Text variant="body" style={{ color: tokens['text-secondary'] }}>
          {t('mobile:aiDraft.review.loading')}
        </Text>
      </View>
    </StateView>
  );
}
