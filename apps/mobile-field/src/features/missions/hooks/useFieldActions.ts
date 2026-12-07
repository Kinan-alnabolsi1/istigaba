// Field action reports (FR-033, D-04). Server data stays in the TanStack cache only (never persisted).
// No polling and no realtime: the list loads when the mission detail shows it, after each submit and
// when the mission refetches (foreground, transition answers). A submit is never retried or queued:
// a failure is reported and the user may press Send again.
import { isApiError } from '@istigaba/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { fieldActionsApi, type FieldAction, type SubmitFieldActionInput } from '../api/actions.api';
import { missionsKeys } from './useMissions';

/** Under ['missions'], so a mission refetch after a transition or a 409 refreshes it too. */
export const fieldActionsKey = (assignmentId: string) =>
  ['missions', 'actions', assignmentId] as const;

/** The reports of one assignment; rows of any other assignment are never shown. */
export function useFieldActions(assignmentId: string, enabled: boolean) {
  return useQuery({
    queryKey: fieldActionsKey(assignmentId),
    queryFn: () => fieldActionsApi.list(assignmentId),
    enabled,
    select: (rows: FieldAction[]) => rows.filter((row) => row.assignment_id === assignmentId),
  });
}

export type SubmitResult = { sent: true } | { sent: false; error: unknown };

export function useSubmitFieldAction(assignmentId: string) {
  const queryClient = useQueryClient();
  // Blocks a second press before React re-renders the button as busy.
  const inFlight = useRef(false);
  // Percent of the multipart body sent, or null when nothing is being uploaded.
  const [progress, setProgress] = useState<number | null>(null);

  const mutation = useMutation<FieldAction, unknown, SubmitFieldActionInput>({
    mutationFn: (input) => fieldActionsApi.submit(assignmentId, input, setProgress),
    retry: false,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: fieldActionsKey(assignmentId) }),
    onError: (error) => {
      // 409: the mission is no longer active (D-01, D-03) or not on site yet (D-04); 404: no longer
      // this unit's. Both refetch the mission so the screen shows the server's state.
      if (isApiError(error) && (error.status === 409 || error.status === 404)) {
        return queryClient.invalidateQueries({ queryKey: missionsKeys.all });
      }
      return undefined;
    },
  });

  const { mutateAsync } = mutation;
  /**
   * `sent: true` only once the server stored the report (201). A press while a request runs is
   * ignored (`error: null`); a failure carries the error for the form.
   */
  const submit = useCallback(
    async (input: SubmitFieldActionInput): Promise<SubmitResult> => {
      if (inFlight.current) return { sent: false, error: null };
      inFlight.current = true;
      setProgress(input.attachment ? 0 : null);
      try {
        await mutateAsync(input);
        return { sent: true };
      } catch (error) {
        return { sent: false, error };
      } finally {
        inFlight.current = false;
        setProgress(null);
      }
    },
    [mutateAsync],
  );

  return { submit, isPending: mutation.isPending, progress };
}
