// Notification → mission lookup (S7 P6: FR-011, FR-031; owner Q12 while Track A N-G4 is open).
// `Notification` carries `report_id` only, while field reads go by assignment id. The unit's own
// assignments (listFieldAssignments, x-ownership: the server returns only the caller's unit) are
// searched for that report: the active ones first, then the unit's full list, because the contract
// does not define `active=false` yet (S7-G3) and an unfiltered call is "all assignments of my unit".
// The newest match by `assigned_at` wins. Nothing is cached or stored: the detail screen loads the
// mission itself and handles a 404.
import {
  missionsApi,
  type ListFieldAssignmentsQuery,
  type MissionSummary,
} from './api/missions.api';

/** The contract maximum of `per_page` (PerPageParam, D-27). */
const LOOKUP_PAGE_SIZE = 100;
/** Upper bound of pages read per list, so one tap never walks an unbounded history. */
const MAX_LOOKUP_PAGES = 5;

async function matchesIn(
  filter: Pick<ListFieldAssignmentsQuery, 'active'>,
  reportId: string,
): Promise<MissionSummary[]> {
  const matches: MissionSummary[] = [];
  for (let page = 1; page <= MAX_LOOKUP_PAGES; page += 1) {
    const result = await missionsApi.list({ ...filter, page, per_page: LOOKUP_PAGE_SIZE });
    matches.push(...result.data.filter((m) => m.report_id === reportId));
    const { per_page: perPage, total } = result.meta;
    if (result.data.length === 0 || page * perPage >= total) break;
  }
  return matches;
}

function newest(matches: MissionSummary[]): MissionSummary | undefined {
  return matches.reduce<MissionSummary | undefined>(
    (best, m) => (!best || Date.parse(m.assigned_at) > Date.parse(best.assigned_at) ? m : best),
    undefined,
  );
}

/**
 * The id of the unit's newest assignment for `reportId`, searching the active missions first and
 * then the unit's full list; null when the unit has none. Errors (network, 401, 5xx) propagate.
 */
export async function findMissionForReport(reportId: string): Promise<string | null> {
  const active = newest(await matchesIn({ active: true }, reportId));
  if (active) return active.id;
  return newest(await matchesIn({}, reportId))?.id ?? null;
}
