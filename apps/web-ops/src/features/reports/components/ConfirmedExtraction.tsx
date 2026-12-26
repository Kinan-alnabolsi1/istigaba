import { FileCheck2, MessageSquareText, Mic } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ReportDetail } from '../api/reports.api';
import { SeverityBadge } from './SeverityBadge';

// Only the approved Q9 projection of the citizen-confirmed fields. Later Ops edits
// change the current report but leave this snapshot intact.
export function ConfirmedExtraction({ report }: { report: ReportDetail }) {
  const { t } = useTranslation();
  const data = report.ai_extraction;
  if (report.source !== 'ai_bot' || !data) return null;
  const voice = data.input_mode === 'voice';
  const ModeIcon = voice ? Mic : MessageSquareText;
  const description = data.extracted_description;
  const title = t('web:ops.detail.confirmedExtraction');

  return (
    <section aria-label={title} className="space-y-3 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-bold">
          <FileCheck2 aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          {title}
        </h3>
        {data.input_mode ? (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-bold">
            <ModeIcon aria-hidden className="size-4" />
            {voice ? t('web:ops.detail.voiceInput') : t('web:ops.detail.textInput')}
          </span>
        ) : null}
      </div>
      <dl className="grid min-w-0 gap-3 rounded-lg bg-muted/60 p-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="mb-1 text-muted-foreground">{t('web:ops.detail.confirmedType')}</dt>
          <dd className="font-bold">
            <bdi>{data.extracted_type?.name ?? t('web:ops.list.none')}</bdi>
          </dd>
        </div>
        <div>
          <dt className="mb-1 text-muted-foreground">{t('web:ops.list.severity')}</dt>
          <dd>
            <SeverityBadge severity={data.extracted_severity} />
          </dd>
        </div>
        {data.extracted_location_text ? (
          <div className="col-span-full">
            <dt className="mb-1 text-muted-foreground">{t('web:ops.detail.locationText')}</dt>
            <dd>
              <bdi>{data.extracted_location_text}</bdi>
            </dd>
          </div>
        ) : null}
        {description && description !== report.description ? (
          <div className="col-span-full">
            <dt className="mb-1 text-muted-foreground">{t('web:ops.detail.description')}</dt>
            <dd dir="auto" className="whitespace-pre-wrap">
              {description}
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}
