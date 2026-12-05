import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '../api/reports.api';

export const REPORT_TYPES_QUERY_KEY = ['report-types'] as const;

export function useReportTypes() {
  return useQuery({
    queryKey: REPORT_TYPES_QUERY_KEY,
    queryFn: () => reportsApi.listTypes(),
    staleTime: 5 * 60_000,
  });
}
