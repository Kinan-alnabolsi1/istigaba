<?php

namespace App\Modules\Reporting\Exceptions;

use RuntimeException;

/**
 * A04 validation failure. Callers attach their own validation field path.
 *
 * Not final since S8 (VAL-1): ReportMediaProbeTimedOut and ReportMediaProbeUnavailable extend it, so every
 * existing caller that catches this class keeps its behaviour, while the AI path can tell them apart.
 */
class InvalidReportMedia extends RuntimeException {}
