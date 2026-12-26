<?php

namespace App\Modules\Operations\Exports;

use Transliterator;

/** Paginated landscape table using standard PDF fonts. Print controlled English labels
 * and transliterate custom categories. ActualText retains the original UTF-16 value. */
final class PdfTable
{
    private const CATEGORIES = [
        'الطوارئ المدنية' => 'Civil emergencies', 'الحوادث المرورية' => 'Traffic accidents', 'البلاغات الأمنية' => 'Security reports',
        'المخاطر الصحية' => 'Health hazards', 'طوارئ عامة' => 'General emergency',
    ];

    /** @param iterable<list<string|int|float>> $rows */
    public function render(iterable $rows): string
    {
        $latin = Transliterator::create('Any-Latin; Latin-ASCII');
        $objects = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
        $pages = [];
        $header = '';
        $content = '';
        $y = 0;
        foreach ($rows as $row) {
            if ($header === '') {
                $header = $this->line($row, 520, $latin);

                continue;
            }
            if ($y < 45) {
                if ($content !== '') {
                    $this->page($objects, $pages, $content);
                }
                $content = $this->heading(count($pages) + 1).$header;
                $y = 495;
            }
            $content .= $this->line($row, $y, $latin);
            $y -= 19;
        }
        $this->page($objects, $pages, $content ?: $this->heading(1).$header);
        $objects[1] = '<< /Type /Pages /Kids ['.implode(' ', $pages).'] /Count '.count($pages).' >>';
        $pdf = "%PDF-1.4\n";
        $xref = "xref\n0 ".(count($objects) + 1)."\n0000000000 65535 f \n";
        foreach ($objects as $index => $object) {
            $xref .= sprintf("%010d 00000 n \n", strlen($pdf));
            $pdf .= ($index + 1)." 0 obj\n".$object."\nendobj\n";
        }

        return $pdf.$xref."trailer\n<< /Root 1 0 R /Size ".(count($objects) + 1)." >>\nstartxref\n".strlen($pdf)."\n%%EOF\n";
    }

    private function heading(int $page): string
    {
        return "0.06 0.17 0.27 rg 0 540 842 55 re f 1 g BT /F1 16 Tf 30 562 Td (Istigaba    /    Operations report) Tj ET BT /F1 10 Tf 755 562 Td (Page $page) Tj ET 0.92 g 26 512 790 25 re f 0.12 g\n";
    }

    /** @param list<string|int|float> $row */
    private function line(array $row, int $y, ?Transliterator $latin): string
    {
        $start = count($row) === 3 ? [32, 290, 650, 815] : [32, 130, 384, 510, 618, 720, 815];
        $line = '';
        foreach ($row as $i => $value) {
            $raw = (string) $value;
            $text = self::CATEGORIES[$raw] ?? ($latin?->transliterate($raw) ?: $raw);
            $text = (string) preg_replace('/[^\x20-\x7e]/', '?', $text);
            $escaped = strtr($text, ['\\' => '\\\\', '(' => '\(', ')' => '\)']);
            $size = min(10, ($start[$i + 1] - $start[$i] - 6) / max(1, strlen($text)));
            $actual = bin2hex(mb_convert_encoding($raw, 'UTF-16BE', 'UTF-8'));
            $line .= "/Span << /ActualText <FEFF$actual> >> BDC BT /F1 $size Tf $start[$i] $y Td ($escaped) Tj ET EMC\n";
        }

        return $line;
    }

    /** @param list<string> $objects
     * @param  list<string>  $pages
     */
    private function page(array &$objects, array &$pages, string $data): void
    {
        $id = count($objects) + 1;
        $pages[] = $id.' 0 R';
        $objects[] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 3 0 R >> >> /Contents '.($id + 1).' 0 R >>';
        $objects[] = '<< /Length '.strlen($data)." >>\nstream\n".$data.'endstream';
    }
}
