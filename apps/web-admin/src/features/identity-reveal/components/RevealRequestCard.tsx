// Step 1 (design Admin p09): the report ID only. Nothing is requested from the server here; the reveal
// happens only from the confirmation dialog.
import { Button, Card, TextField } from '@istigaba/web-ui';
import { Check, Eye, Lock } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { reportIdSchema } from '../schemas/reveal.schema';

interface Props {
  onContinue: (reportId: string) => void;
}

export function RevealRequestCard({ onContinue }: Props) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>();

  return (
    <Card className="flex min-w-0 flex-col gap-5 p-4 sm:p-6">
      <div className="flex items-start gap-4">
        <span
          aria-hidden
          className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-callout-danger-bg text-danger-text"
        >
          <Eye className="size-6" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-xl leading-[1.35] font-bold">
            {t('web:admin.identityReveal.request.title')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t('web:admin.identityReveal.request.subtitle')}
          </p>
        </div>
      </div>
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          const parsed = reportIdSchema.safeParse(value);
          if (!parsed.success) {
            setError(t(parsed.error.issues[0]?.message ?? 'validation:required'));
            return;
          }
          setError(undefined);
          onContinue(parsed.data.toLowerCase());
        }}
      >
        <TextField
          label={t('web:admin.identityReveal.request.reportId')}
          hint={t('web:admin.identityReveal.request.reportIdHint')}
          error={error}
          dir="ltr"
          inputClassName="code"
          autoComplete="off"
          spellCheck={false}
          maxLength={36}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <ul className="flex flex-col gap-3 rounded-lg bg-muted p-4 text-sm leading-6">
          {(['factReason', 'factAttempts', 'factRate'] as const).map((key) => (
            <li key={key} className="flex items-start gap-2.5">
              <Check className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span>{t(`web:admin.identityReveal.request.${key}`)}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-end max-sm:[&>button]:w-full">
          <Button type="submit" variant="destructive" size="lg">
            <Lock aria-hidden />
            {t('web:admin.identityReveal.request.continue')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
