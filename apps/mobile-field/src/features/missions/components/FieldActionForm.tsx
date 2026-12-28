// Field action report form (FR-033; design 06): the mission card (type · #SHORTID, location text,
// mission status chip), "Action taken (required)" with the dispatcher note, and "Submit report" in the
// bottom bar. RHF + Zod: the text is trimmed and must not be blank (contract minLength 1).
// One optional photo (owner Q11): picked from the library through services/image-picker, checked
// against jpeg/png/webp ≤ 10 MB, and sent with the report as the contract's `attachment` part. A picked
// photo is only local until the server answers 201; the upload shows its progress.
// The report counts as sent only on the server's 201; the form then closes. A failure keeps the text,
// and the photo, shows a localized cause and lets the user press Send again (never retried or queued by
// itself); 422 errors on `action_taken` / `attachment` appear under their field; 409 (cancelled or not
// on site) and 404 refetch the mission, so the screen switches to the matching notice.
import { zodResolver } from '@hookform/resolvers/zod';
import { font, typeScale } from '@istigaba/config';
import { toFormErrors, type Message } from '@istigaba/mobile-auth';
import { Button, FileText, FormMessage, Send, Text, useLang, useTokens } from '@istigaba/ui';
import { useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ScrollView, TextInput, View } from 'react-native';
import { useMessageText, useTranslate } from '../../../lib/messages';
import { pickImage } from '../../../services/image-picker';
import { textDirection } from '../../../lib/textDirection';
import type { MissionDetail } from '../api/missions.api';
import { checkActionImage } from '../actionAttachment';
import { presentText, reportReference } from '../format';
import { useSubmitFieldAction } from '../hooks/useFieldActions';
import {
  createFieldActionSchema,
  type FieldActionFormInput,
  type FieldActionFormOutput,
} from '../schemas/fieldAction.schema';
import { ActionAttachmentField, type AttachedPhoto } from './ActionAttachmentField';
import { MissionStatusBadge } from './MissionStatusBadge';

function MissionCard({ mission }: { mission: MissionDetail }) {
  const tokens = useTokens();
  const location = presentText(mission.report.location_text);
  return (
    <View
      testID="field-action-mission"
      className="flex-row items-center gap-3 rounded-lg border border-border bg-card p-3"
    >
      <View className="h-11 w-11 items-center justify-center rounded-md bg-muted">
        <FileText size={20} color={tokens.foreground} strokeWidth={2} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text variant="body" weight={700} className="text-start">
          {`${mission.report.report_type.name} · ${reportReference(mission.report_id)}`}
        </Text>
        {location ? (
          <Text
            variant="caption"
            className="text-start"
            style={{ color: tokens['text-secondary'], writingDirection: textDirection(location) }}
          >
            {location}
          </Text>
        ) : null}
      </View>
      <MissionStatusBadge status={mission.mission_status} />
    </View>
  );
}

export function FieldActionForm({
  mission,
  onSent,
}: {
  mission: MissionDetail;
  onSent: () => void;
}) {
  const { t, i18n } = useTranslation();
  const tokens = useTokens();
  const lang = useLang();
  const translate = useTranslate();
  const text = useMessageText();
  const sender = useSubmitFieldAction(mission.id);
  // Rebuilt on language change so the validation message follows the UI language.
  const schema = useMemo(() => createFieldActionSchema(translate), [translate, i18n.language]);
  const { control, handleSubmit, setError } = useForm<
    FieldActionFormInput,
    unknown,
    FieldActionFormOutput
  >({ resolver: zodResolver(schema), defaultValues: { action_taken: '' } });

  const [formError, setFormError] = useState<Message | null>(null);
  const [photo, setPhoto] = useState<AttachedPhoto | null>(null);
  const [photoError, setPhotoError] = useState<Message | null>(null);
  // Blocks opening the picker twice before it answers.
  const picking = useRef(false);

  const addPhoto = async () => {
    if (picking.current) return;
    picking.current = true;
    setPhotoError(null);
    try {
      const result = await pickImage();
      if (result.status === 'failed') {
        setPhotoError({ key: 'mobile:missions.action.pickFailed' });
        return;
      }
      if (result.status === 'canceled') return;
      const { image } = result;
      const problem = checkActionImage(image);
      if (problem || !image.mimeType) {
        setPhotoError(problem ?? { key: 'mobile:missions.action.imageType' });
        return;
      }
      setPhoto({ uri: image.uri, name: image.name, mimeType: image.mimeType, size: image.size });
    } finally {
      picking.current = false;
    }
  };

  const removePhoto = () => {
    setPhoto(null);
    setPhotoError(null);
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setPhotoError(null);
    const result = await sender.submit({
      action_taken: values.action_taken,
      ...(photo
        ? { attachment: { uri: photo.uri, name: photo.name, mimeType: photo.mimeType } }
        : {}),
    });
    if (result.sent) {
      onSent();
      return;
    }
    if (result.error === null) return;
    const failure = toFormErrors(result.error, 'other');
    // A 422 on a field is shown under it; anything else above the button. Nested keys of the file
    // part ("attachment.0") belong to the photo. A 422 on a field this form does not show gives the
    // server's own message rather than the generic one (S7 close-out C3).
    const fields = Object.entries(failure.fields);
    const textError = failure.fields.action_taken;
    const fileError = fields.find(
      ([key]) => key === 'attachment' || key.startsWith('attachment.'),
    )?.[1];
    if (textError) setError('action_taken', { type: 'server', message: text(textError) });
    if (fileError) setPhotoError(fileError);
    if (!textError && !fileError) setFormError(fields[0]?.[1] ?? failure.form);
  });

  return (
    <View className="flex-1">
      <ScrollView testID="field-action-form" contentContainerClassName="grow gap-4 p-4">
        <MissionCard mission={mission} />
        <Controller
          control={control}
          name="action_taken"
          render={({ field, fieldState }) => {
            const label = t('mobile:missions.action.actionTaken');
            const error = fieldState.error?.message;
            return (
              <View className="gap-1.5">
                <Text variant="label" style={{ color: tokens['text-secondary'] }}>
                  {label}
                </Text>
                <TextInput
                  testID="field-action-input"
                  accessibilityLabel={label}
                  {...(error ? { accessibilityHint: error } : {})}
                  multiline
                  textAlignVertical="top"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  editable={!sender.isPending}
                  className={`min-h-[160px] rounded-input-m bg-card p-3 text-start ${
                    error ? 'border-2 border-destructive' : 'border border-input'
                  }`}
                  style={{
                    color: tokens.foreground,
                    fontFamily: font.native[lang][400],
                    fontSize: typeScale['body-lg'].size,
                    writingDirection: field.value ? textDirection(field.value) : 'auto',
                  }}
                />
                {error ? (
                  <Text
                    variant="caption"
                    accessibilityLiveRegion="polite"
                    className="text-start"
                    style={{ color: tokens['danger-text'] }}
                  >
                    {error}
                  </Text>
                ) : null}
                <Text
                  variant="caption"
                  className="text-start"
                  style={{ color: tokens['text-secondary'] }}
                >
                  {t('mobile:missions.action.actionTakenHelp')}
                </Text>
              </View>
            );
          }}
        />
        <ActionAttachmentField
          photo={photo}
          error={photoError}
          busy={sender.isPending}
          onAdd={() => void addPhoto()}
          onRemove={removePhoto}
        />
      </ScrollView>
      <View
        testID="field-action-bar"
        className="gap-2 border-t px-4 pb-2 pt-3"
        style={{ backgroundColor: tokens.card, borderColor: tokens.border }}
      >
        {formError ? (
          <FormMessage
            tone="danger"
            title={t('mobile:missions.action.failed')}
            message={text(formError)}
          />
        ) : null}
        {sender.isPending && sender.progress !== null ? (
          <Text
            variant="caption"
            accessibilityLiveRegion="polite"
            className="text-center"
            style={{ color: tokens['text-secondary'] }}
          >
            {t('mobile:missions.action.sending', { percent: sender.progress })}
          </Text>
        ) : null}
        <Button
          icon={Send}
          label={t('mobile:missions.action.submit')}
          loading={sender.isPending}
          onPress={() => void onSubmit()}
        />
      </View>
    </View>
  );
}
