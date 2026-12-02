// Extracts the API error codes documented in docs/api and emitted by apps/api, so the typed catalog in
// packages/api-client/src/error-codes.ts can be checked against them (lib.test.mjs).
// The contract types Error.code as a free string, so codes live in examples and prose:
//   openapi.yaml       `code: <x>` in response examples, and "<4xx|5xx> `<x>`" in descriptions
//   STATE_TRANSITIONS  the same prose form, and table columns headed "<status> `code`"
//   apps/api           keys of lang/en/errors.php (every code the backend renders has a message)

const CODE = '[a-z][a-z0-9]*(?:_[a-z0-9]+)*';
const EXAMPLE_LINE = new RegExp(`^\\s+code:\\s*["']?(${CODE})["']?\\s*$`);
const STATUS_PROSE = new RegExp(`\\b[45]\\d\\d \`(${CODE})\``, 'g');
const BACKTICKED = new RegExp(`\`(${CODE})\``, 'g');
const STATUS_CODE_HEADER = /^[45]\d\d `code`$/;

function cells(line) {
  return line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());
}

/** Codes in a Markdown/YAML document: example lines, status-prefixed prose, and `code` table columns. */
export function documentedCodes(text) {
  const codes = new Set();
  let codeColumns = null;
  for (const line of text.split(/\r?\n/)) {
    const isTableRow = line.trim().startsWith('|');
    if (!isTableRow) {
      codeColumns = null;
      const example = EXAMPLE_LINE.exec(line);
      if (example) codes.add(example[1]);
      for (const m of line.matchAll(STATUS_PROSE)) codes.add(m[1]);
      continue;
    }
    const row = cells(line);
    if (row.some((c) => STATUS_CODE_HEADER.test(c))) {
      codeColumns = row.flatMap((c, i) => (STATUS_CODE_HEADER.test(c) ? [i] : []));
      continue;
    }
    if (codeColumns === null) continue;
    for (const i of codeColumns) {
      for (const m of (row[i] ?? '').matchAll(BACKTICKED)) codes.add(m[1]);
    }
  }
  return codes;
}

/** Keys of a Laravel lang file that returns a flat `'key' => 'message'` array. */
export function laravelLangKeys(php) {
  const keys = new Set();
  for (const m of php.matchAll(new RegExp(`^\\s*'(${CODE})'\\s*=>`, 'gm'))) keys.add(m[1]);
  return keys;
}

/** Elements of `a` missing from `b`, sorted. */
export function missing(a, b) {
  return [...a].filter((x) => !b.has(x)).sort();
}
