#!/usr/bin/env node
// Regenerates the Expo Router typed-route declarations (.expo/types/router.d.ts)
// without starting Metro, so `tsc` always checks hrefs against the routes in app/.
//
// `expo customize tsconfig.json` writes the file on a debounce timer and only
// logs generator errors (it still exits 0). This script therefore deletes the
// old file first and fails unless a new file exists that declares every route
// file under app/. A stale or missing file would let `tsc` pass unchecked hrefs.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const routesDir = join(appRoot, 'app');
const declarationFile = join(appRoot, '.expo', 'types', 'router.d.ts');

const SOURCE_FILE = /\.[jt]sx?$/;
const GROUP_SEGMENT = /^\(.+\)$/;

function fail(message) {
  console.error(`routes:types: ${message}`);
  process.exit(1);
}

// Same exclusions as Expo Router's typed routes: layouts and `+` files
// (+not-found, +html, API routes) are not navigable hrefs.
function isRouteFile(name) {
  return SOURCE_FILE.test(name) && !name.startsWith('_layout.') && !name.includes('+');
}

function listRouteFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return listRouteFiles(path);
    return isRouteFile(entry.name) ? [path] : [];
  });
}

// app/(tabs)/index.tsx -> "/", app/(auth)/login.tsx -> "/login",
// app/reports/[id].tsx -> "/reports/[id]".
function toPathname(file) {
  const segments = relative(routesDir, file)
    .split(sep)
    .map((segment) => segment.replace(SOURCE_FILE, ''))
    .filter((segment) => !GROUP_SEGMENT.test(segment));
  if (segments.at(-1) === 'index') segments.pop();
  return `/${segments.join('/')}`;
}

rmSync(declarationFile, { force: true });

const expoCli = createRequire(join(appRoot, 'package.json')).resolve('expo/bin/cli');
const result = spawnSync(process.execPath, [expoCli, 'customize', 'tsconfig.json'], {
  cwd: appRoot,
  stdio: ['ignore', 'inherit', 'inherit'],
});
if (result.error) fail(`could not run expo customize: ${result.error.message}`);
if (result.status !== 0) {
  fail(`expo customize tsconfig.json exited with ${result.status ?? result.signal}`);
}
if (!existsSync(declarationFile)) {
  fail(`${relative(appRoot, declarationFile)} was not generated (see the errors above)`);
}

const declarations = readFileSync(declarationFile, 'utf8');
const routes = listRouteFiles(routesDir).map(toPathname);
const missing = routes.filter((pathname) => !declarations.includes(`\`${pathname}\``));
if (routes.length === 0) fail('no route files found under app/');
if (missing.length > 0) fail(`generated declarations are missing routes: ${missing.join(', ')}`);

console.log(
  `routes:types: ${routes.length} routes declared in ${relative(appRoot, declarationFile)}`,
);
