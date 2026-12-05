// New manual report (FR-007, FR-008, FR-009): step 1 picks the type, step 2 holds the details.
// Sent as JSON while there are no attachments (photo and video arrive in S3 P3). A manual report is
// never queued offline: the user retries.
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
import { SECURITY_CATEGORY } from '../components/categoryIcon';
import { LocationField } from '../components/LocationField';
import { ReportFlowHeader } from '../components/ReportFlowHeader';
import { TypeStep } from '../components/TypeStep';
import { TypeSummary } from '../components/TypeSummary';
import { useCreateReport } from '../hooks/useCreateReport';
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
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const create = useCreateReport();
  const [step, setStep] = useState<1 | 2>(1);
  const [type, setType] = useState<ReportType | null>(null);
  const [formError, setFormError] = useState<Message | null>(null);

  // Rebuilt on language change so validation messages follow the UI language.
  const schema = useMemo(() => createReportSchema(translate), [translate, i18n.language]);
  const { control, handleSubmit, setError, setValue, watch } = useForm<
    ReportFormInput,
    unknown,
    ReportFormValues
  >({
    resolver: zodResolver(schema),
    defaultValues: { description: '', location_text: '', location: null, is_anonymous: false },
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
    try {
      await create.mutateAsync(toCreateRequest(values));
      router.back();
      Alert.alert(t('mobile:reports.form.submitted'));
    } catch (error) {
      const result = toFormErrors(error, 'other');
      for (const [key, message] of Object.entries(result.fields)) {
        const field = formField(key);
        if (field) setError(field, { message: text(message) });
      }
      const code = (error as { code?: unknown }).code;
      if (typeof code === 'string' && TYPE_CODES.has(code) && result.form) {
        setError('report_type_id', { message: text(result.form) });
        return;
      }
      setFormError(result.form);
    }
  });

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
          label={t('mobile:reports.form.submit')}
          onPress={onSubmit}
          loading={create.isPending}
        />
      </Screen>
    </View>
  );
}
