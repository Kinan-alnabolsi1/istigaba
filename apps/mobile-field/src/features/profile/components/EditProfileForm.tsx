import { zodResolver } from '@hookform/resolvers/zod';
import {
  createProfileSchema,
  toFormErrors,
  type CurrentUser,
  type Message,
  type ProfileForm as ProfileValues,
  type ProfileFormOutput,
  type UpdateProfileRequest,
} from '@istigaba/mobile-auth';
import { Button, FormMessage, TextField, type TextFieldProps } from '@istigaba/ui';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { auth } from '../../../lib/api';
import { useMessageText, useTranslate } from '../../../lib/messages';

type Field = keyof ProfileValues;
const FIELDS: { name: Field; label: string; props: Partial<TextFieldProps> }[] = [
  { name: 'full_name', label: 'mobile:profile.fullName', props: { autoComplete: 'name' } },
  {
    name: 'email',
    label: 'mobile:profile.email',
    props: { autoCapitalize: 'none', autoComplete: 'email', keyboardType: 'email-address' },
  },
  {
    name: 'phone',
    label: 'mobile:profile.phone',
    props: { autoComplete: 'tel', keyboardType: 'phone-pad' },
  },
];

export function EditProfileForm({ user, onSaved }: { user: CurrentUser; onSaved: () => void }) {
  const { t, i18n } = useTranslation();
  const translate = useTranslate();
  const text = useMessageText();
  const update = auth.useUpdateProfile();
  const [formError, setFormError] = useState<Message | null>(null);
  // Rebuilt on language change so validation messages follow the UI language.
  const schema = useMemo(() => createProfileSchema(translate), [translate, i18n.language]);
  const { control, handleSubmit, setError } = useForm<ProfileValues, unknown, ProfileFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: { full_name: user.full_name, email: user.email, phone: user.phone ?? '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    // PATCH /me has minProperties 1: send only what changed.
    const changes: UpdateProfileRequest = {};
    if (values.full_name !== user.full_name) changes.full_name = values.full_name;
    if (values.email !== user.email) changes.email = values.email;
    if (values.phone !== user.phone) changes.phone = values.phone;
    if (Object.keys(changes).length === 0) {
      setFormError({ key: 'mobile:profile.noChanges' });
      return;
    }
    try {
      await update.mutateAsync(changes);
      onSaved();
    } catch (error) {
      const result = toFormErrors(error, 'profile');
      for (const [field, message] of Object.entries(result.fields)) {
        if (FIELDS.some((f) => f.name === field)) {
          setError(field as Field, { message: text(message) });
        }
      }
      setFormError(result.form);
    }
  });

  return (
    <View className="gap-4">
      {formError ? <FormMessage tone="danger" message={text(formError)} /> : null}
      {FIELDS.map((f) => (
        <Controller
          key={f.name}
          control={control}
          name={f.name}
          render={({ field, fieldState }) => (
            <TextField
              {...f.props}
              label={t(f.label)}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
            />
          )}
        />
      ))}
      <Button label={t('mobile:profile.save')} onPress={onSubmit} loading={update.isPending} />
    </View>
  );
}
