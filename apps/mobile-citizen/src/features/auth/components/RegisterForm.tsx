import { isApiError } from '@istigaba/api-client';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  createRegisterSchema,
  toFormErrors,
  type Message,
  type RegisterForm as RegisterValues,
} from '@istigaba/mobile-auth';
import {
  Button,
  FormMessage,
  Text,
  TextField,
  Send,
  Shield,
  useTokens,
  type TextFieldProps,
} from '@istigaba/ui';
import { useEffect, useMemo, useState, useRef } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { BackHandler, Keyboard, TextInput, View } from 'react-native';
import { AuthHeader, AuthLink } from './AuthHeader';
import { api, auth } from '../../../lib/api';
import { IdentityImages, type IdentityImagesValue } from '../../../components/IdentityImages';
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

export function RegisterForm({ exit }: { exit: () => void }) {
  const tokens = useTokens();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const busy = useRef(false);
  const { t, i18n } = useTranslation();
  const translate = useTranslate();
  const text = useMessageText();
  const register = auth.useRegister();
  const [formError, setFormError] = useState<Message | null>(null);
  // Rebuilt on language change so validation messages follow the UI language.
  const schema = useMemo(() => createRegisterSchema(translate), [translate, i18n.language]);
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState('');
  const [resendAt, setResendAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');
  const [images, setImages] = useState<IdentityImagesValue>({});
  const { control, handleSubmit, setError, watch, trigger } = useForm<RegisterValues>({
    resolver: zodResolver(schema),
    defaultValues: { full_name: '', email: '', phone: '', password: '', password_confirmation: '' },
  });
  const email = watch('email').trim().toLowerCase();
  const attached = !!images.id_front && !!images.id_back;
  const locked = sending || register.isPending;
  const alreadySent = sent === email && !!email;
  const back = () => {
    if (busy.current) return;
    if (step === 1) exit();
    else go(step === 3 ? 2 : 1);
  };
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (busy.current) return true;
      if (step === 1) return false;
      back();
      return true;
    });
    return () => listener.remove();
  });
  useEffect(() => {
    if (!resendAt || step !== 3) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) setResendAt(0);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [resendAt, step]);
  function go(next: 1 | 2 | 3) {
    Keyboard.dismiss();
    setFormError(null);
    setNotice('');
    setStep(next);
  }
  async function advance() {
    if (busy.current) return;
    if (await trigger()) {
      if (!alreadySent) setOtp('');
      go(2);
    }
  }
  async function requestCode() {
    if (busy.current || !attached || (alreadySent && Date.now() < resendAt)) return;
    busy.current = true;
    setSending(true);
    setNotice('');
    setFormError(null);
    try {
      await api.request('post', '/auth/registration-code', { body: { email } });
      setSent(email);
      setOtp('');
      setRemaining(60);
      setResendAt(Date.now() + 60000);
      go(3);
    } catch (error) {
      setNotice(t('common:identity.mailError'));
      const mapped = toFormErrors(error, 'register');
      if (isApiError(error) && error.status === 429 && mapped.form) {
        setNotice('');
        setFormError(mapped.form);
      }
    } finally {
      busy.current = false;
      setSending(false);
    }
  }
  const submit = handleSubmit(
    async (values) => {
      if (busy.current || !images.id_front || !images.id_back || otp.length !== 6 || step !== 3)
        return;
      busy.current = true;
      setFormError(null);
      setNotice('');
      try {
        await register.mutateAsync({
          full_name: values.full_name,
          email: values.email,
          phone: values.phone,
          password: values.password,
          otp,
          id_front: images.id_front,
          id_back: images.id_back,
          ...(images.portrait ? { portrait: images.portrait } : {}),
        });
      } catch (error) {
        const result = toFormErrors(error, 'register');
        const fields = Object.keys(result.fields);
        if (fields.includes('otp')) {
          setOtp('');
          setNotice(t('common:identity.invalidCode'));
        } else if (fields.some((k) => ['id_front', 'id_back', 'portrait'].includes(k))) {
          go(2);
          setNotice(t('common:identity.imageError'));
        } else {
          if (fields.some((k) => FIELDS.some((f) => f.name === k))) {
            go(1);
            for (const [key, message] of Object.entries(result.fields)) {
              if (FIELDS.some((f) => f.name === key))
                setError(key as Field, { message: text(message) });
            }
          }
          setFormError(result.form);
        }
      } finally {
        busy.current = false;
        register.reset();
      }
    },
    () => go(1),
  );

  const muted = { color: tokens['text-secondary'] };
  const title =
    step === 1
      ? t('common:identity.details')
      : step === 2
        ? t('common:identity.documents')
        : t('common:identity.verify');
  return (
    <AuthHeader title={title} step={step} back={back} locked={locked}>
      <View className="gap-4">
        {formError ? <FormMessage tone="danger" message={text(formError)} /> : null}
        {step === 1 ? (
          <>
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
                    {...(f.name === 'phone'
                      ? {
                          placeholder: '+963 9XX XXX XXX',
                          accessibilityHint: t('common:identity.phoneHint'),
                        }
                      : {})}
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
            <Button label={t('common:identity.continueDetails')} onPress={() => void advance()} />
            <AuthLink label={t('mobile:auth.goToLogin')} onPress={exit} />
          </>
        ) : null}
        {step === 2 ? (
          <>
            <IdentityImages
              includePortrait
              value={images}
              change={(next) => {
                setImages(next);
                setNotice('');
              }}
              disabled={locked}
            />
            <View className="gap-1">
              <Text variant="body" style={muted} className="text-start">
                {t('common:identity.toEmail')}
              </Text>
              <Text variant="title-sm" className="text-start">
                {email}
              </Text>
            </View>
            {notice ? <FormMessage tone="danger" message={notice} /> : null}
            {!attached ? (
              <Text variant="body" style={muted} className="text-start">
                {t('common:identity.ready')}
              </Text>
            ) : null}
            {alreadySent ? (
              <Button
                disabled={!attached}
                label={t('common:identity.haveCode')}
                onPress={() => go(3)}
              />
            ) : (
              <>
                <Button
                  icon={Send}
                  loading={sending}
                  disabled={!attached}
                  label={t('common:identity.send')}
                  onPress={() => void requestCode()}
                />
                <AuthLink
                  label={t('common:identity.haveCode')}
                  disabled={locked || !attached}
                  onPress={() => {
                    setRemaining(0);
                    go(3);
                  }}
                />
              </>
            )}
          </>
        ) : null}
        {step === 3 ? (
          <>
            <View className="gap-1">
              <Text variant="body" style={muted} className="text-start">
                {t('common:identity.sentTo')}
              </Text>
              <Text variant="title-md" className="text-start">
                {email}
              </Text>
            </View>
            <Text variant="body" style={muted} className="text-start">
              {t('common:identity.sent')}
            </Text>
            <View className="gap-2">
              <Text variant="label" className="text-start">
                {t('common:identity.otp')}
              </Text>
              <TextInput
                accessibilityLabel={t('common:identity.otp')}
                value={otp}
                editable={!locked}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                placeholder="— — — — — —"
                placeholderTextColor={tokens['text-placeholder']}
                autoCorrect={false}
                maxLength={12}
                style={{
                  backgroundColor: tokens.card,
                  color: tokens.foreground,
                  letterSpacing: otp ? 9 : 1,
                  fontSize: 23,
                  fontVariant: ['tabular-nums'],
                  textAlign: 'center',
                  writingDirection: 'ltr',
                  minHeight: 64,
                  borderRadius: 10,
                  borderWidth: 1.5,
                  borderColor: notice ? tokens.destructive : tokens.ring,
                }}
                onChangeText={(v) => {
                  setNotice('');
                  setOtp(
                    v
                      .replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 15))
                      .replace(/[^0-9]/g, '')
                      .slice(0, 6),
                  );
                }}
              />
              {notice ? <FormMessage tone="danger" message={notice} /> : null}
            </View>
            <Button
              icon={Shield}
              label={t('mobile:auth.registerButton')}
              disabled={otp.length !== 6 || sending}
              loading={register.isPending}
              onPress={() => void submit()}
            />
            {alreadySent && remaining > 0 ? (
              <Text variant="body" className="text-center" style={muted}>
                {t('common:identity.wait', { seconds: remaining })}
              </Text>
            ) : (
              <AuthLink
                label={t('common:identity.resend')}
                disabled={locked}
                onPress={() => void requestCode()}
              />
            )}
            <AuthLink
              label={t('common:identity.editEmail')}
              disabled={locked}
              onPress={() => go(1)}
            />
          </>
        ) : null}
      </View>
    </AuthHeader>
  );
}
