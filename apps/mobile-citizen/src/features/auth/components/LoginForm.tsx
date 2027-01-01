import { zodResolver } from '@hookform/resolvers/zod';
import {
  createLoginSchema,
  RoleNotAllowedError,
  toFormErrors,
  type LoginForm as LoginValues,
  type Message,
} from '@istigaba/mobile-auth';
import { Button, FormMessage, TextField, Lock } from '@istigaba/ui';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { auth } from '../../../lib/api';
import { useMessageText, useTranslate } from '../../../lib/messages';

export function LoginForm() {
  const { t, i18n } = useTranslation();
  const translate = useTranslate();
  const text = useMessageText();
  const login = auth.useLogin();
  const [formError, setFormError] = useState<Message | null>(null);
  // Rebuilt on language change so validation messages follow the UI language.
  const schema = useMemo(() => createLoginSchema(translate), [translate, i18n.language]);
  const { control, handleSubmit, setError } = useForm<LoginValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    auth.session.store.setState({ reason: null });
    try {
      await login.mutateAsync(values);
    } catch (error) {
      // The role gate message is shown by the screen from the session state.
      if (error instanceof RoleNotAllowedError) return;
      const result = toFormErrors(error, 'login');
      for (const [field, message] of Object.entries(result.fields)) {
        if (field === 'email' || field === 'password') setError(field, { message: text(message) });
      }
      setFormError(result.form);
    }
  });

  return (
    <View className="gap-5">
      {formError ? <FormMessage tone="danger" message={text(formError)} /> : null}
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <TextField
            label={t('mobile:auth.email')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="name@example.com"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <TextField
            label={t('mobile:auth.password')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoComplete="current-password"
            returnKeyType="go"
            onSubmitEditing={() => {
              if (!login.isPending) void onSubmit();
            }}
            textContentType="password"
            secure={{
              showLabel: t('mobile:auth.showPassword'),
              hideLabel: t('mobile:auth.hidePassword'),
            }}
          />
        )}
      />
      <Button
        icon={Lock}
        label={t('mobile:auth.loginButton')}
        onPress={onSubmit}
        loading={login.isPending}
      />
    </View>
  );
}
