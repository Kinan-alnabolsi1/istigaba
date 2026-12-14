import type { Translate } from '@istigaba/mobile-auth';
import { z } from 'zod';
import type { CreateManualReportRequest } from '../api/reports.api';

export const LOCATION_TEXT_MAX_LENGTH = 255;
/** CreateManualReportRequest.description: trimmed, at most 4000 code points (S6-D2). */
export const DESCRIPTION_MAX_LENGTH = 4000;

export function createReportSchema(translate: Translate) {
  return z.object({
    // The contract types it as a plain integer (no minimum); the server checks that it exists.
    report_type_id: z.number({ error: translate('mobile:reports.form.typeRequired') }).int(),
    description: z
      .string()
      .trim()
      .min(1, translate('validation:required'))
      .refine((text) => Array.from(text).length <= DESCRIPTION_MAX_LENGTH, {
        message: translate('validation:tooLong'),
      }),
    location_text: z.string().trim().max(LOCATION_TEXT_MAX_LENGTH, translate('validation:tooLong')),
    location: z.object({ latitude: z.number(), longitude: z.number() }).nullable(),
    is_anonymous: z.boolean(),
  });
}

export type ReportFormInput = z.input<ReturnType<typeof createReportSchema>>;
export type ReportFormValues = z.output<ReturnType<typeof createReportSchema>>;
export type ReportFormField = keyof ReportFormInput;

/** Empty optional fields are left out of the body. */
export function toCreateRequest(values: ReportFormValues): CreateManualReportRequest {
  return {
    report_type_id: values.report_type_id,
    description: values.description,
    ...(values.location_text !== '' ? { location_text: values.location_text } : {}),
    ...(values.location ? { location: values.location } : {}),
    is_anonymous: values.is_anonymous,
  };
}
