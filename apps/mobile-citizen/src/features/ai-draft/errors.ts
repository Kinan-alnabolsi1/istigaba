// What a failed AI draft call means for the flow (docs/plans/S8-mobile.md §13.2). Pure: no React.
import { toApiError } from '@istigaba/api-client';

/**
 * True only for 503 `ai_component_unavailable`: the speech-to-text or extraction component is down
 * and the citizen is offered the manual form (FR-014, NFR-020). Any other 503 or 5xx is a generic
 * failure. `ApiError` does not carry the contract's `fallback` field (S8-G6), so the status and code
 * decide.
 */
export function isAiUnavailable(error: unknown): boolean {
  if (error === undefined || error === null) return false;
  const { status, code } = toApiError(error);
  return status === 503 && code === 'ai_component_unavailable';
}
