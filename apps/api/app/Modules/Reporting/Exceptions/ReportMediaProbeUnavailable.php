<?php

namespace App\Modules\Reporting\Exceptions;

/** FFprobe could not be started (missing or not executable): a server fault, not invalid media (S8 VAL-1). */
final class ReportMediaProbeUnavailable extends InvalidReportMedia {}
