<?php

use App\Support\Priority\PriorityMatrix;

/** The approved table (docs/plans/S3-pre-approval-review.md §3), by seeded id: [low, medium, high, critical]. */
const S6_APPROVED_SCORES = [
    1 => [185, 285, 385, 485], 2 => [190, 290, 390, 490], 3 => [190, 290, 390, 490], 4 => [175, 275, 375, 475],
    5 => [170, 270, 370, 470], 6 => [120, 220, 320, 420], 7 => [130, 230, 330, 430], 8 => [150, 250, 350, 450],
    9 => [140, 240, 340, 440], 10 => [160, 260, 360, 460], 11 => [185, 285, 385, 485], 12 => [155, 255, 355, 455],
];

it('FR-022 gives the 48 approved scores for the seeded manual types', function () {
    foreach (S6_APPROVED_SCORES as $id => $row) {
        foreach (['low', 'medium', 'high', 'critical'] as $i => $severity) {
            expect(PriorityMatrix::score($id, 'any', $severity))->toBe(number_format($row[$i], 2, '.', ''));
        }
    }
})->group('FR-022');

it('FR-022 the SOS type keeps its own row whatever its id', function () {
    expect(PriorityMatrix::score(99, 'SOS عام', 'critical'))->toBe('495.00')
        ->and(PriorityMatrix::score(99, 'SOS عام', 'low'))->toBe('195.00');
})->group('FR-022', 'FR-006');

it('FR-022 an unmapped type or a missing severity is unclassified', function () {
    expect(PriorityMatrix::score(13, 'انزلاق تربة', 'high'))->toBeNull()
        ->and(PriorityMatrix::score(1, 'حريق', null))->toBeNull();
})->group('FR-022');

it('FR-022 a deployment mapping overrides the default ids', function () {
    config(['priority.type_offsets' => ['40' => 85]]);

    expect(PriorityMatrix::score(40, 'حريق', 'medium'))->toBe('285.00')
        ->and(PriorityMatrix::score(1, 'حريق', 'medium'))->toBeNull();
})->group('FR-022');
