<?php

namespace App\Modules\AiDrafts\Enums;

/**
 * The 12 FR-008 incident types as ai-service labels (C1, approved; feasibility §5.1). No SOS (D-25).
 * Laravel maps a slug to `report_types.id` (H5); any other label is a protocol error.
 */
enum IncidentSlug: string
{
    case Fire = 'fire';
    case GasLeak = 'gas_leak';
    case Collapse = 'collapse';
    case Flood = 'flood';
    case TrafficAccident = 'traffic_accident';
    case Theft = 'theft';
    case SuspiciousActivity = 'suspicious_activity';
    case Harassment = 'harassment';
    case Blackmail = 'blackmail';
    case MissingPerson = 'missing_person';
    case MedicalEmergency = 'medical_emergency';
    case HealthHazard = 'health_hazard';
}
