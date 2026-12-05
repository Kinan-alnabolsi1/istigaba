import { useMutation, useQueryClient } from '@tanstack/react-query';
import { reportsApi, type CreateManualReportRequest } from '../api/reports.api';

/** The "my reports" list (S3 P4) refetches after a new report. */
export const MY_REPORTS_QUERY_KEY = ['my-reports'] as const;

export function useCreateReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateManualReportRequest) => reportsApi.create(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: MY_REPORTS_QUERY_KEY }),
  });
}
