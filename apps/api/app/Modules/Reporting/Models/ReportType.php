<?php

namespace App\Modules\Reporting\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * DBML `report_types` (FR-008, FR-036). No timestamps and no delete path (D-31). Text columns are stored
 * normalized by App\Support\Text\Normalize::singleLine().
 *
 * @property int $id
 * @property string $category
 * @property string $name
 * @property string $responsible_authority
 */
final class ReportType extends Model
{
    public $timestamps = false;

    protected $table = 'report_types';

    protected $fillable = ['category', 'name', 'responsible_authority'];
}
