<?php

use App\Support\Text\Normalize;

/*
| docs/plans/S2.md B1 (rev 3 change 2). singleLine() is what gets STORED; key() is only for comparing
| report types (reserved SOS name, duplicate detection).
*/

it('FR-036 singleLine trims and collapses every run of Unicode whitespace to one space', function (string $in, string $out) {
    expect(Normalize::singleLine($in))->toBe($out);
})->with([
    'plain' => ['حريق', 'حريق'],
    'trailing space' => ['حريق ', 'حريق'],
    'inner double space' => ['تسرب  غاز', 'تسرب غاز'],
    'tab and newline' => ["Mazzeh\tPolice\n2", 'Mazzeh Police 2'],
    'no-break space' => ["SOS\u{00A0}عام", 'SOS عام'],
    'leading and trailing mixed' => ["\u{2003} SOS عام \u{00A0}", 'SOS عام'],
])->group('FR-036');

it('FR-036 singleLine keeps case, tatweel and invisible marks (storage is not folded)', function () {
    expect(Normalize::singleLine("Sos\u{200B} عـام"))->toBe("Sos\u{200B} عـام");
})->group('FR-036');

it('FR-036 key folds every variant of the reserved SOS name to the same value', function (string $variant) {
    expect(Normalize::key($variant))->toBe(Normalize::key('SOS عام'));
})->with([
    'double space' => ['SOS  عام'],
    'padded' => [' SOS عام '],
    'no-break space' => ["SOS\u{00A0}عام"],
    'zero-width space' => ["SOS\u{200B} عام"],
    'right-to-left mark, no space' => ["SOS\u{200F}عام"],
    'tatweel' => ['SOSـ عام'],
    'lower case' => ['sos عام'],
    'full-width Latin (NFKC)' => ['ＳＯＳ عام'],
    'tatweel inside the Arabic word' => ['SOS عـام'],
])->group('FR-036', 'D-25');

it('FR-036 key keeps different names apart', function () {
    expect(Normalize::key('حريق'))->not->toBe(Normalize::key('حرائق'))
        ->and(Normalize::key('SOS عام'))->not->toBe(Normalize::key('SOS'));
})->group('FR-036');
