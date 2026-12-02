import { zodResolver } from '@hookform/resolvers/zod';
import {
  createChangePasswordSchema,
  toFormErrors,
  type ChangePasswordForm as PasswordValues,
  type Message,
} from '@istigaba/mobile-auth';
import { Button, FormMessage, TextField } from '@istigaba/ui';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { auth } from '../../../lib/api';
import { useMessageText, useTranslate } from '../../../lib/messages';

type Field = keyof PasswordValues;
const FIELDS: { name: Field; label: string }[] = [
  { name: 'current_password', label: 'mobile:profile.currentPassword' },
  { name: 'new_password', label: 'mobile:profile.newPassword' },
  { name: 'new_password_confirmation', label: 'mobile:profile.newPasswordConfirmation' },
];
const EMPTY: PasswordValues = {
  current_password: '',
  new_password: '',
  new_password_confirmation: '',
};

export function ChangePasswordForm() {
  const { t, i18n } = useTranslation();
  const translate = useTranslate();
  const text = useMessageText();
  const change = auth.useChangePassword();
  const [result, setResult] = useState<{ tone: 'danger' | 'success'; message: Message } | null>(
    null,
  );
  // Rebuilt on language change so validation messages follow the UI language.
  const schema = useMemo(() => createChangePasswordSchema(translate), [translate, i18n.language]);
  const { control, handleSubmit, setError, reset } = useForm<PasswordValues>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY,
  });

  const onSubmit = handleSubmit(async (values) => {
    setResult(null);
    try {
      await change.mutateAsync({
        current_password: values.current_password,
        new_password: values.new_password,
      });
      reset(EMPTY);
      setResult({ tone: 'success', message: { key: 'mobile:profile.passwordChanged' } });
    } catch (error) {
      const mapped = toFormErrors(error, 'password');
      for (const [field, message] of Object.entries(mapped.fields)) {
        if (FIELDS.some((f) => f.name === field)) {
          setError(field as Field, { message: text(message) });
        }
      }
      if (mapped.form) setResult({ tone: 'danger', message: mapped.form });
    }
  });

  return (
    <View className="gap-4">
      {result ? <FormMessage tone={result.tone} message={text(result.message)} /> : null}
      {FIELDS.map((f) => (
        <Controller
          key={f.name}
          control={control}
          name={f.name}
          render={({ field, fieldState }) => (
            <TextField
              label={t(f.label)}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
              autoComplete={f.name === 'current_password' ? 'current-password' : 'new-password'}
              secure={{
                showLabel: t('mobile:auth.showPassword'),
                hideLabel: t('mobile:auth.hidePassword'),
              }}
            />
          )}
        />
      ))}
      <Button
        label={t('mobile:profile.changePassword')}
        onPress={onSubmit}
        loading={change.isPending}
      />
    </View>
  );
}
