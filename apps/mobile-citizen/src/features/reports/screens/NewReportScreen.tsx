// New manual report (FR-007, FR-008, FR-009): step 1 picks the type, step 2 holds the details.
// JSON without attachments, multipart with photos, videos or a voice note (D-24 limits checked
// first). A manual report is never queued offline: the user retries. Recorded voice notes are
// deleted after a successful send or when the form is left (useAttachments, plan §E).
// S8 P5 (NFR-020, Q12, Q13): opened by the AI assistant's fallback with `fallback=ai`, it shows the
// "assistant unavailable" banner, and a `description` param prefills the description once, at mount
// (route params survive remounts; nothing is stored or logged). Nothing is sent by itself.
import { zodResolver } from '@hookform/resolvers/zod';
import { toFormErrors, type Message } from '@istigaba/mobile-auth';
import { Button, FormMessage, Send, TextField } from '@istigaba/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert, BackHandler, View } from 'react-native';
import { Screen } from '../../../components/Screen';
import { useMessageText, useTranslate } from '../../../lib/messages';
import type { ReportType } from '../api/reports.api';
import { AnonymousField } from '../components/AnonymousField';
import { AttachmentsField } from '../components/AttachmentsField';
import { SECURITY_CATEGORY } from '../components/categoryIcon';
import { LocationField } from '../components/LocationField';
import { ReportFlowHeader } from '../components/ReportFlowHeader';
import { TypeStep } from '../components/TypeStep';
import { TypeSummary } from '../components/TypeSummary';
import { VoiceRecorderSheet } from '../components/VoiceRecorderSheet';
import { VOICE_NOTE_AUTO_STOP_MS } from '../attachment-limits';
import { useAttachments } from '../hooks/useAttachments';
import { useCreateReport } from '../hooks/useCreateReport';
import { useMicrophoneAccess } from '../hooks/useMicrophoneAccess';
import {
  createReportSchema,
  LOCATION_TEXT_MAX_LENGTH,
  toCreateRequest,
  type ReportFormField,
  type ReportFormInput,
  type ReportFormValues,
} from '../schemas/report.schema';

const FIELDS: readonly ReportFormField[] = [
  'report_type_id',
  'description',
  'location_text',
  'location',
  'is_anonymous',
];

/** Server codes that belong under the type field rather than above the button. */
const TYPE_CODES = new Set(['sos_type_not_allowed', 'report_type_required']);

/** `attachments.2` → 2 (gap G2); null for any other key. */
function attachmentIndex(key: string): number | null {
  const match = /^attachments\.(\d+)/.exec(key);
  return match ? Number(match[1]) : null;
}

/** `location.latitude` → `location`; anything that is not a form field stays form-level. */
function formField(key: string): ReportFormField | null {
  const root = key.split('.')[0] as ReportFormField;
  return FIELDS.includes(root) ? root : null;
}

export function NewReportScreen() {
  const { t, i18n } = useTranslation();
  const translate = useTranslate();
  const text = useMessageText();
  const router = useRouter();
  const params = useLocalSearchParams<{
    focus?: string;
    fallback?: string;
    description?: string;
  }>();
  const { focus } = params;
  const aiFallback = params.fallback === 'ai';
  const carried =
    typeof params.description === 'string' && params.description.trim() ? params.description : null;
  const create = useCreateReport();
  const [step, setStep] = useState<1 | 2>(1);
  const [type, setType] = useState<ReportType | null>(null);
  const [formError, setFormError] = useState<Message | null>(null);
  const attachments = useAttachments();
  const [itemErrors, setItemErrors] = useState<Record<number, string>>({});
  const [attachmentsError, setAttachmentsError] = useState<Message | null>(null);
  const [attachmentsNotice, setAttachmentsNotice] = useState<Message | null>(null);
  const microphone = useMicrophoneAccess();
  const [recorderOpen, setRecorderOpen] = useState(false);

  // Rebuilt on language change so validation messages follow the UI language.
  const schema = useMemo(() => createReportSchema(translate), [translate, i18n.language]);
  const { control, handleSubmit, setError, setValue, watch } = useForm<
    ReportFormInput,
    unknown,
    ReportFormValues
  >({
    resolver: zodResolver(schema),
    defaultValues: {
      description: carried ?? '',
      location_text: '',
      location: null,
      is_anonymous: false,
    },
  });
  const location = watch('location');

  // Android back on step 2 returns to step 1 instead of leaving the form.
  useEffect(() => {
    if (step !== 2) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep(1);
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const selectType = (next: ReportType) => {
    setType(next);
    setValue('report_type_id', next.id, { shouldValidate: step === 2 });
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setItemErrors({});
    setAttachmentsError(null);
    try {
      await create.mutateAsync({
        body: toCreateRequest(values),
        attachments: attachments.items,
      });
      attachments.discardRecordings();
      router.back();
      Alert.alert(t('mobile:reports.form.submitted'));
    } catch (error) {
      const result = toFormErrors(error, 'other');
      const perItem: Record<number, string> = {};
      for (const [key, message] of Object.entries(result.fields)) {
        const index = attachmentIndex(key);
        if (index !== null) {
          perItem[index] = text(message);
          continue;
        }
        if (key === 'attachments') {
          setAttachmentsError(message);
          continue;
        }
        const field = formField(key);
        if (field) setError(field, { message: text(message) });
      }
      setItemErrors(perItem);
      const code = (error as { code?: unknown }).code;
      if (typeof code === 'string' && TYPE_CODES.has(code) && result.form) {
        setError('report_type_id', { message: text(result.form) });
        return;
      }
      setFormError(result.form);
    }
  });

  const fallbackBanner = aiFallback ? (
    <FormMessage
      tone="info"
      {...(carried ? { title: t('errors:ai_component_unavailable') } : {})}
      message={
        carried ? t('mobile:aiDraft.fallback.textCarried') : t('errors:ai_component_unavailable')
      }
    />
  ) : null;

  if (step === 1 || !type) {
    return (
      <View className="flex-1 bg-background">
        <ReportFlowHeader
          title={t('mobile:reports.form.type')}
          step={1}
          total={2}
          onBack={() => router.back()}
        />
        <Screen header>
          {fallbackBanner}
          <TypeStep
            selectedId={type?.id}
            onSelect={selectType}
            onContinue={() => setStep(2)}
            category={focus === 'security' ? SECURITY_CATEGORY : undefined}
          />
        </Screen>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <ReportFlowHeader
        title={t('mobile:reports.form.title')}
        step={2}
        total={2}
        onBack={() => setStep(1)}
      />
      <Screen header>
        {fallbackBanner}
        <Controller
          control={control}
          name="report_type_id"
          render={({ fieldState }) => (
            <TypeSummary
              type={type}
              onChange={() => setStep(1)}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="description"
          render={({ field, fieldState }) => (
            <TextField
              label={t('mobile:reports.form.incidentDescription')}
              placeholder={t('mobile:reports.form.descriptionHint')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          )}
        />
        <Controller
          control={control}
          name="location"
          render={({ field, fieldState }) => (
            <LocationField
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="location_text"
          render={({ field, fieldState }) => (
            <TextField
              label={t('mobile:reports.form.locationDescription')}
              placeholder={t('mobile:reports.form.locationTextHint')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
              maxLength={LOCATION_TEXT_MAX_LENGTH}
            />
          )}
        />
        <AttachmentsField
          items={attachments.items}
          error={attachmentsError ?? attachments.error}
          itemErrors={itemErrors}
          onAdd={(kind) => {
            setAttachmentsError(null);
            setAttachmentsNotice(null);
            setItemErrors({});
            void attachments.add(kind);
          }}
          onAddVoice={() => {
            setAttachmentsError(null);
            setAttachmentsNotice(null);
            setItemErrors({});
            void microphone.ensure().then((granted) => {
              if (granted) setRecorderOpen(true);
            });
          }}
          onRemove={(id) => {
            setItemErrors({});
            setAttachmentsNotice(null);
            attachments.remove(id);
          }}
          notice={attachmentsNotice}
          microphoneBlocked={microphone.blocked}
          disabled={create.isPending}
        />
        <VoiceRecorderSheet
          visible={recorderOpen}
          onClose={() => setRecorderOpen(false)}
          onRecorded={(recording, reason) => {
            const added = attachments.addRecording(recording);
            if (added && reason === 'limit') {
              setAttachmentsNotice({
                key: 'mobile:reports.voice.maxReached',
                params: { max: VOICE_NOTE_AUTO_STOP_MS / 1000 },
              });
            }
          }}
        />
        <Controller
          control={control}
          name="is_anonymous"
          render={({ field }) => (
            <AnonymousField
              value={field.value}
              onChange={field.onChange}
              hasLocation={location !== null}
            />
          )}
        />
        <View className="flex-1" />
        {formError ? <FormMessage tone="danger" message={text(formError)} /> : null}
        <Button
          icon={Send}
          label={
            create.progress !== null
              ? t('mobile:reports.form.uploading', { percent: create.progress })
              : t('mobile:reports.form.submit')
          }
          onPress={onSubmit}
          loading={create.isPending}
        />
      </Screen>
    </View>
  );
}
