import { Settings2 } from 'lucide-react';
// One system setting (design Admin p06, SOS card; the other two keys reuse it, needs review). Title,
// description and unit label come from i18n by key (rev 2 change 6), never from the DB description.
// Client checks mirror the API (canonical integer within range); the API stays the authority.
import { Alert, Badge, Button, Card, TextField } from '@istigaba/web-ui';
import { errorMessage } from '@istigaba/web-ui/auth';
import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '../../../lib/format';
import {
  SETTING_RANGES,
  useUpdateSetting,
  type Setting,
  type SettingKey,
} from '../api/settings.api';

const CANONICAL_INT = /^(0|[1-9][0-9]*)$/;

export function SettingCard({ setting, settingKey }: { setting: Setting; settingKey: SettingKey }) {
  const { t } = useTranslation();
  const update = useUpdateSetting();
  const [value, setValue] = useState(setting.value);
  const [clientError, setClientError] = useState<string | undefined>(undefined);
  const [saved, setSaved] = useState(false);
  const { min, max } = SETTING_RANGES[settingKey];
  const prefix = `web:admin.settings.keys.${settingKey}`;

  useEffect(() => setValue(setting.value), [setting.value]);

  function save() {
    setSaved(false);
    const n = Number(value);
    if (!CANONICAL_INT.test(value) || n < min || n > max) {
      setClientError(t('web:admin.settings.allowed', { min, max }));
      return;
    }
    setClientError(undefined);
    update.mutate({ key: setting.key, value }, { onSuccess: () => setSaved(true) });
  }

  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold">
          <Settings2 className="size-4 shrink-0" aria-hidden />
          {t(`${prefix}.title`)}
        </h2>
        <Badge tone="code" dir="ltr">
          {setting.key}
        </Badge>
      </div>
      <p className="text-sm text-muted-foreground">{t(`${prefix}.description`)}</p>
      <form
        className="flex flex-wrap items-start gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <TextField
          className="w-36"
          inputClassName="num text-center text-lg font-bold"
          label={t(`${prefix}.unit`)}
          inputMode="numeric"
          dir="ltr"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          hint={t('web:admin.settings.allowed', { min, max })}
          error={clientError}
        />
        <Button
          type="submit"
          className="mt-6 flex-1"
          disabled={update.isPending || value === setting.value}
        >
          <Check aria-hidden />
          {t('web:admin.settings.save')}
        </Button>
      </form>
      {update.isError ? (
        <Alert tone="danger" role="alert">
          {errorMessage(t, update.error)}
        </Alert>
      ) : null}
      {saved ? (
        <Alert tone="success" role="status">
          {t('web:admin.saved')}
        </Alert>
      ) : null}
      <p className="border-t border-border pt-3 text-xs text-muted-foreground">
        {setting.updated_by
          ? t('web:admin.settings.lastChanged', {
              name: setting.updated_by.full_name,
              date: formatDateTime(setting.updated_at),
            })
          : t('web:admin.settings.neverChanged')}
      </p>
    </Card>
  );
}
