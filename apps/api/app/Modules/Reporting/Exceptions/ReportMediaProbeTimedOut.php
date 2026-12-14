<?php

namespace App\Modules\Reporting\Exceptions;

/** FFprobe was stopped by its timeout: the file was not shown to be invalid (S8 VAL-1). */
final class ReportMediaProbeTimedOut extends InvalidReportMedia {}
