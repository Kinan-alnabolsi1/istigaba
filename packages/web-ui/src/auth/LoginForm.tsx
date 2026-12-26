// Login form (FR-002) shared by web-ops and web-admin, styled after the approved PDFs (Ops p01/p12,
// Admin p01/p13): brand mark, headline-lg 26/700 title, subtitle, fields, full-width button and, for
// the Operations Room, the secure-session note. Data access stays in the app: `onSubmit` performs
// the login and throws the normalised ApiError on failure. Copy comes from the `web` namespace.
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, LogIn } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { PasswordField, TextField } from '../components/form-field';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { errorMessage } from './error-message';
import { loginSchema, type LoginValues } from './schemas';

export interface LoginFormProps {
  /** Which console: picks the title, subtitle and footnote from `web:ops.*` or `web:admin.*`. */
  app?: 'ops' | 'admin';
  /** @deprecated Kept for compatibility; the console copy now comes from `app`. */
  appName?: string;
  onSubmit: (values: LoginValues) => Promise<void>;
  notice?: 'session_expired' | null | undefined;
}

export function LoginForm({ app = 'ops', onSubmit, notice }: LoginFormProps) {
  const { t } = useTranslation();
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const submit = handleSubmit(async (values) => {
    setFailure(null);
    try {
      await onSubmit({ email: values.email.trim(), password: values.password });
    } catch (error) {
      setFailure(errorMessage(t, error));
    }
  });

  return (
    <div className="flex w-full flex-col gap-5">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-2xl lg:text-[28px] leading-[1.35] font-bold">
            {t(`web:${app}.loginTitle`)}
          </h2>
          <p className="text-sm text-text-secondary">{t(`web:${app}.loginSubtitle`)}</p>
        </div>
      </div>
      {notice === 'session_expired' && failure === null ? (
        <Alert tone="info" role="status">
          {t('auth:sessionExpired')}
        </Alert>
      ) : null}
      {failure !== null ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <TextField
          label={t('auth:email')}
          type="email"
          autoComplete="username"
          dir="ltr"
          inputClassName="num"
          error={errors.email?.message ? t(errors.email.message) : undefined}
          {...register('email')}
        />
        <PasswordField
          label={t('auth:password')}
          showLabel={t('web:auth.showPassword')}
          hideLabel={t('web:auth.hidePassword')}
          autoComplete="current-password"
          error={errors.password?.message ? t(errors.password.message) : undefined}
          {...register('password')}
        />
        <Button
          type="submit"
          className="mt-1 min-h-12 w-full text-base"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
        >
          <LogIn aria-hidden className="size-5 rtl:-scale-x-100" />
          {isSubmitting ? t('auth:submitting') : t('web:auth.submit')}
        </Button>
      </form>
      {app === 'ops' ? (
        <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {t('web:ops.secureNote')}
        </p>
      ) : null}
    </div>
  );
}
