import { zodResolver } from '@hookform/resolvers/zod';
import {
  createRegisterSchema,
  toFormErrors,
  type Message,
  type RegisterForm as RegisterValues,
} from '@istigaba/mobile-auth';
import { Button, FormMessage, TextField, type TextFieldProps } from '@istigaba/ui';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { auth } from '../../../lib/api';
import { useMessageText, useTranslate } from '../../../lib/messages';

type Field = keyof RegisterValues;
const FIELDS: { name: Field; label: string; props: Partial<TextFieldProps> }[] = [
  { name: 'full_name', label: 'mobile:auth.fullName', props: { autoComplete: 'name' } },
  {
    name: 'email',
    label: 'mobile:auth.email',
    props: { autoCapitalize: 'none', autoComplete: 'email', keyboardType: 'email-address' },
  },
  {
    name: 'phone',
    label: 'mobile:auth.phone',
    props: { autoComplete: 'tel', keyboardType: 'phone-pad' },
  },
  { name: 'password', label: 'mobile:auth.password', props: { autoComplete: 'new-password' } },
  {
    name: 'password_confirmation',
    label: 'mobile:auth.passwordConfirmation',
    props: { autoComplete: 'new-password' },
  },
];
const SECURE: Field[] = ['password', 'password_confirmation'];

export function RegisterForm() {
  const { t, i18n } = useTranslation();
  const translate = useTranslate();
  const text = useMessageText();
  const register = auth.useRegister();
  const [formError, setFormError] = useState<Message | null>(null);
  // Rebuilt on language change so validation messages follow the UI language.
  const schema = useMemo(() => createRegisterSchema(translate), [translate, i18n.language]);
  const { control, handleSubmit, setError } = useForm<RegisterValues>({
    resolver: zodResolver(schema),
    defaultValues: { full_name: '', email: '', phone: '', password: '', password_confirmation: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await register.mutateAsync({
        full_name: values.full_name,
        email: values.email,
        phone: values.phone,
        password: values.password,
      });
    } catch (error) {
      const result = toFormErrors(error, 'register');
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
              {...(SECURE.includes(f.name)
                ? {
                    secure: {
                      showLabel: t('mobile:auth.showPassword'),
                      hideLabel: t('mobile:auth.hidePassword'),
                    },
                  }
                : {})}
            />
          )}
        />
      ))}
      <Button
        label={t('mobile:auth.registerButton')}
        onPress={onSubmit}
        loading={register.isPending}
      />
    </View>
  );
}
