import { isApiError } from '@istigaba/api-client';
import type { operations } from '@istigaba/api-types';
import { Button, Card, CardTitle } from '@istigaba/web-ui';
import { FileDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '../../../lib/api';

type Params = operations['exportReports']['parameters']['query'];
const mime = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
export function ExportPanel({
  filters,
  disabled,
}: {
  filters: Omit<Params, 'dataset' | 'format'>;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const [dataset, setDataset] = useState<Params['dataset']>('statistics');
  const [format, setFormat] = useState<Params['format']>('pdf');
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), [controller]);
  const { mutate, reset, error, isPending, isSuccess } = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: async (params: Params) => {
      const abort = new AbortController();
      controller.current = abort;
      const data: unknown = await api.request('get', '/operations/exports', {
        query: params,
        config: { responseType: 'blob', signal: abort.signal },
      });
      if (abort.signal.aborted) return;
      if (!(data instanceof Blob) || !data.size || data.type.split(';')[0] !== mime[params.format])
        throw new Error('Invalid export');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(data);
      link.download = 'istigaba-' + params.dataset + '.' + params.format;
      try {
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(link.href), 0);
      }
    },
  });
  const limited = isApiError(error) && error.status === 429;
  const seconds = limited ? error.retryAfterSeconds : undefined;
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(reset, seconds * 1000);
    return () => clearTimeout(timer);
  }, [seconds, reset]);
  return (
    <Card className="grid min-w-0 items-end gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_auto]">
      <CardTitle className="md:col-span-full">{t('web:ops.stats.export')}</CardTitle>
      {(['dataset', 'format'] as const).map((key) => (
        <fieldset key={key} disabled={isPending} className="min-w-0">
          <legend className="mb-2 text-sm font-semibold">{t(`web:ops.stats.${key}`)}</legend>
          <div className="flex flex-wrap gap-2">
            {(key === 'dataset'
              ? (['statistics', 'reports'] as const)
              : (['pdf', 'xlsx'] as const)
            ).map((value) => (
              <label
                key={value}
                className="flex min-h-10 flex-1 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-semibold has-checked:border-primary has-checked:bg-muted has-checked:ring-1 has-checked:ring-primary"
              >
                <input
                  type="radio"
                  name={key}
                  value={value}
                  checked={value === (key === 'dataset' ? dataset : format)}
                  onChange={() => {
                    if (value === 'statistics' || value === 'reports') setDataset(value);
                    else setFormat(value);
                    if (!limited) reset();
                  }}
                />
                {t(`web:ops.stats.${value}`)}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <p className="text-sm text-muted-foreground md:col-span-full xl:row-start-3">
        {t('web:ops.stats.notice')}
      </p>
      <div role="status" className="text-sm empty:hidden md:col-span-full xl:row-start-4">
        {disabled
          ? t('web:ops.stats.pending')
          : limited
            ? t('web:ops.stats.quota')
            : error
              ? t('web:ops.stats.failed')
              : isSuccess
                ? t('web:ops.stats.done')
                : null}
      </div>
      <Button
        type="button"
        className="xl:col-start-3 xl:row-start-2"
        disabled={disabled || isPending || !!seconds}
        onClick={() => mutate({ ...filters, dataset, format })}
      >
        <FileDown aria-hidden className="size-4" />
        {t('web:ops.stats.download')}
      </Button>
    </Card>
  );
}
