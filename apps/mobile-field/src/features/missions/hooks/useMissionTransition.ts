// Mission status transitions (FR-032; STATE_TRANSITIONS.md rows 3–5). One explicit operation per step
// through @istigaba/api-client. The screen shows a new status only after the server confirms it: no
// optimistic update. Nothing is retried or queued (a network failure is reported, never resent
// silently); a repeated transition would be a 409 on the server, so a second press is blocked here.
// After the answer the mission and the missions list are refetched from the server, because
// MissionUpdateResult carries the summary only (no step times). No polling; realtime is P7.
// S7 P5a (owner Q10): after a confirmed transition the unit location is sent once, silently and only
// with a location permission that is already granted; its failure never affects the transition.
import { isApiError } from '@istigaba/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';
import { useSendUnitLocation } from '../../unit';
import { missionsApi, type MissionDetail, type MissionUpdate } from '../api/missions.api';
import type { MissionTransition } from '../format';
import { missionsKeys } from './useMissions';

export function useMissionTransition(assignmentId: string) {
  const queryClient = useQueryClient();
  // Blocks a second press before React re-renders the button as busy.
  const inFlight = useRef(false);
  const sendUnitLocation = useSendUnitLocation();

  const refetchMissions = () => queryClient.invalidateQueries({ queryKey: missionsKeys.all });

  const mutation = useMutation<MissionUpdate, unknown, MissionTransition>({
    mutationFn: (transition) => missionsApi[transition](assignmentId),
    retry: false,
    onSuccess: (result) => {
      sendUnitLocation();
      // Only the confirmed status from the answer; everything else stays as the server sent it.
      queryClient.setQueryData<MissionDetail>(missionsKeys.detail(assignmentId), (current) =>
        current
          ? {
              ...current,
              mission_status: result.assignment.mission_status,
              report: { ...current.report, status: result.report_status },
            }
          : current,
      );
      return refetchMissions();
    },
    onError: (error) => {
      // 409: cancelled (D-01, D-03) or moved by another representative; 404: no longer this unit's.
      // Both show the server's current state. Network, 403 and 5xx keep the last confirmed state.
      if (isApiError(error) && (error.status === 409 || error.status === 404)) {
        return refetchMissions();
      }
      return undefined;
    },
  });

  const { mutate } = mutation;
  const run = useCallback(
    (transition: MissionTransition) => {
      if (inFlight.current) return;
      inFlight.current = true;
      mutate(transition, {
        onSettled: () => {
          inFlight.current = false;
        },
      });
    },
    [mutate],
  );

  return { run, isPending: mutation.isPending, error: mutation.error };
}
