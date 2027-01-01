<?php

use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\Route;
use Tests\Contract\Concerns\ContractValidator;

/*
| P8 (docs/plans/S4.md §2): "privacy suite complete for REST" stays complete. Every registered route whose
| contract operation touches reports or their attachments must name the privacy case that proves an anonymous
| reporter stays hidden on it. A later slice that registers a new report route (S5 SOS, S6 workflow, S7 field,
| S9 chat, S11 export) fails here until it adds its own privacy case to this map.
*/

/** operationId => the privacy test that covers it. */
const REPORT_PRIVACY_CASES = [
    // Citizen, own reports only (ownership is the boundary; FR-010).
    'createManualReport' => 'ReportSurfacesPrivacyTest P1 (anonymous creation) and MyReportsTest ownership',
    'createSosReport' => 'SosPrivacyTest P10 (never anonymous, per-user keys, no body in cache or logs)',
    'listMyReports' => 'RevealAndReportPrivacyTest P2',
    'getMyReport' => 'RevealAndReportPrivacyTest P2',
    'downloadMyReportAttachment' => 'RevealAndReportPrivacyTest P2',
    // Dispatcher projections (ReporterAnonymous).
    'listOperationsReports' => 'ReportSurfacesPrivacyTest P1 and RevealAndReportPrivacyTest P3',
    'getOperationsMapReports' => 'ReportSurfacesPrivacyTest P1',
    'getOperationsCitizenProfile' => 'CitizenVerificationTest named profile excludes anonymous reports',
    'getOperationsReport' => 'ReportSurfacesPrivacyTest P1 and RevealAndReportPrivacyTest P3',
    'downloadOperationsReportAttachment' => 'ReportSurfacesPrivacyTest P1 and RevealAndReportPrivacyTest P3',
    // S6 dispatcher workflow: responses, notifications and audit rows (P12); WebSocket payloads (P11).
    'startReportReview' => 'WorkflowNotificationPrivacyTest P12 and RealtimePrivacyTest P11',
    'updateOperationsReport' => 'WorkflowNotificationPrivacyTest P12 and RealtimePrivacyTest P11',
    'closeReport' => 'WorkflowNotificationPrivacyTest P12 and RealtimePrivacyTest P11',
    // S7 assignments and the field module: REST, WebSocket, notifications, audit and simulated payloads (P13).
    'assignReport' => 'FieldPrivacyTest P13 (anonymous and identified, REST + WebSocket + notifications + audit)',
    'reassignReport' => 'FieldPrivacyTest P13',
    'listFieldAssignments' => 'FieldPrivacyTest P13 (no reporter object at all)',
    'getFieldAssignment' => 'FieldPrivacyTest P13 (ReporterAnonymous; D-19 display name only)',
    'downloadFieldReportAttachment' => 'FieldPrivacyTest P13 and FieldAssignmentsTest (own unit only)',
    'markEnRoute' => 'FieldPrivacyTest P13',
    'markOnSite' => 'FieldPrivacyTest P13',
    'markMissionCompleted' => 'FieldPrivacyTest P13',
    // S8: the AI draft confirmation creates the report (P14: author-only response, operations projection, WebSocket).
    'confirmAiDraft' => 'AiDraftPrivacyTest P14',
    'listMyReportChatMessages' => 'ChatPrivacyTest FR-025 (author only)',
    'listReportChatMessages' => 'ChatPrivacyTest NFR-013 (anonymous and identified projections)',
    'getStatisticsOverview' => 'StatisticsPrivacyTest NFR-013 dashboard',
    'getStatisticsHeatmap' => 'StatisticsPrivacyTest NFR-013 cell projections',
    'exportReports' => 'StatisticsPrivacyTest NFR-013 both datasets in both formats',
    // Admin: the only identity path, and the audit trail that records it.
    'revealAnonymousReporterIdentity' => 'RevealReporterIdentityTest and RevealAndReportPrivacyTest P4–P7',
];

/** @return list<string> operationIds of registered /api/v1 routes whose contract entities include reports */
function s4ReportOperationsInRoutes(): array
{
    $paths = ContractValidator::document()['paths'];
    $found = [];
    /** @var RoutingRoute $route */
    foreach (Route::getRoutes()->getRoutes() as $route) {
        if (! str_starts_with($route->uri(), 'api/v1')) {
            continue;
        }
        $path = '/'.ltrim(substr($route->uri(), strlen('api/v1')), '/');
        foreach ($route->methods() as $method) {
            $operation = $paths[$path][strtolower($method)] ?? null;
            if (! is_array($operation)) {
                continue;
            }
            $entities = $operation['x-entities'] ?? [];
            if (array_intersect(['reports', 'report_attachments'], $entities) !== []) {
                $found[] = (string) $operation['operationId'];
            }
        }
    }

    return array_values(array_unique($found));
}

it('P8 H1 NFR-013 every registered report route has a named privacy case', function () {
    $uncovered = array_values(array_diff(s4ReportOperationsInRoutes(), array_keys(REPORT_PRIVACY_CASES)));

    expect($uncovered)->toBe([]);
})->group('NFR-013', 'FR-009', 'FR-037');

it('P8 the privacy map names only operations that are registered (no stale entries)', function () {
    expect(array_values(array_diff(array_keys(REPORT_PRIVACY_CASES), s4ReportOperationsInRoutes())))->toBe([]);
})->group('NFR-013');
