// The report a chat belongs to (FR-025, FR-009). `getMyReport` is the source of truth for the status
// and `is_anonymous`: chat messages carry neither. Only `closed` blocks sending (D-18,
// STATE_TRANSITIONS.md §1); `mission_completed` still accepts messages until the operator closes.
import { useMyReport } from '../../my-reports';

export function useChatReport(reportId: string | undefined) {
  const report = useMyReport(reportId);
  const status = report.data?.status;
  return {
    report,
    isClosed: status === 'closed',
    /** False until the report is loaded, and for a closed report. */
    canSend: status !== undefined && status !== 'closed',
  };
}
