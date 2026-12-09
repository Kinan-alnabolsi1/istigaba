<?php

namespace App\Modules\Reporting\Exceptions;

use RuntimeException;

/** A04 validation failure. Callers attach their own validation field path. */
final class InvalidReportMedia extends RuntimeException {}
