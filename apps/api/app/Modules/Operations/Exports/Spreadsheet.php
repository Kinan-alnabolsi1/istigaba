<?php

namespace App\Modules\Operations\Exports;

use RuntimeException;
use ZipArchive;

/** Single worksheet, explicit literal text cells, no formulas, macros or external relationships. */
final class Spreadsheet
{
    private const SHEET = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

    private const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

    /** @param iterable<list<string|int|float>> $rows */
    public function render(iterable $rows): string
    {
        $path = tempnam(sys_get_temp_dir(), 'istigaba-');
        if ($path === false) {
            throw new RuntimeException('Temporary export unavailable');
        }
        try {
            $zip = new ZipArchive;
            if ($zip->open($path, ZipArchive::OVERWRITE) !== true) {
                throw new RuntimeException('Archive unavailable');
            }
            try {
                $parts = [
                    '[Content_Types].xml' => '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
                    '_rels/.rels' => $this->relationship('officeDocument', 'xl/workbook.xml'),
                    'xl/workbook.xml' => '<workbook xmlns="'.self::SHEET.'" xmlns:r="'.self::REL.'"><sheets><sheet name="Istigaba" sheetId="1" r:id="rId1"/></sheets></workbook>',
                    'xl/_rels/workbook.xml.rels' => $this->relationship('worksheet', 'worksheets/sheet1.xml'),
                    'xl/worksheets/sheet1.xml' => $this->sheet($rows),
                ];
                foreach ($parts as $name => $data) {
                    if (! $zip->addFromString($name, $data)) {
                        throw new RuntimeException('Archive write failed');
                    }
                }
            } finally {
                if (! $zip->close()) {
                    throw new RuntimeException('Archive finalization failed');
                }
            }

            return file_get_contents($path) ?: throw new RuntimeException('Empty archive');
        } finally {
            if (is_file($path)) {
                unlink($path);
            }
        }
    }

    private function relationship(string $kind, string $target): string
    {
        return '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'.self::REL.'/'.$kind.'" Target="'.$target.'"/></Relationships>';
    }

    /** @param iterable<list<string|int|float>> $rows */
    private function sheet(iterable $rows): string
    {
        $xml = '<worksheet xmlns="'.self::SHEET.'"><cols><col min="1" max="6" width="28" customWidth="1"/></cols><sheetData>';
        $index = 0;
        foreach ($rows as $row) {
            $xml .= '<row r="'.(++$index).'">';
            foreach ($row as $i => $value) {
                $cell = '<c r="'.chr(65 + $i).$index.'"';
                $xml .= is_string($value) ? $cell.' t="inlineStr"><is><t xml:space="preserve">'.htmlspecialchars($value, ENT_XML1 | ENT_SUBSTITUTE | ENT_DISALLOWED, 'UTF-8').'</t></is></c>' : $cell.'><v>'.$value.'</v></c>';
            }
            $xml .= '</row>';
        }

        return $xml.'</sheetData></worksheet>';
    }
}
