import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { reportsApi, type CreateManualReportRequest } from '../api/reports.api';
import type { LocalAttachment } from '../attachment-limits';

/** The "my reports" list (S3 P4) refetches after a new report. */
export const MY_REPORTS_QUERY_KEY = ['my-reports'] as const;

export interface CreateReportInput {
  body: CreateManualReportRequest;
  attachments: readonly LocalAttachment[];
}

/** JSON without attachments, multipart with them; `progress` is the upload percentage. */
export function useCreateReport() {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<number | null>(null);
  const mutation = useMutation({
    mutationFn: ({ body, attachments }: CreateReportInput) =>
      attachments.length > 0
        ? reportsApi.createWithAttachments(body, attachments, setProgress)
        : reportsApi.create(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: MY_REPORTS_QUERY_KEY }),
    onSettled: () => setProgress(null),
  });
  return { ...mutation, progress };
}
