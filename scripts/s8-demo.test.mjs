import { expect, it } from 'vitest';
import { localOnly, settings, checkTargets } from './s8-demo.mjs';

it('FR-014 leaves the voice size decision to Laravel even with a 2 MiB PHP default', () => {
  expect(settings().phpFlags).toEqual([
    '-d',
    'upload_max_filesize=51M',
    '-d',
    'post_max_size=253M',
    '-d',
    'memory_limit=256M',
    '-d',
    'max_file_uploads=6',
    '-d',
    'display_errors=0',
  ]);
});

const dev = {
  APP_ENV: 'local',
  DB_CONNECTION: 'pgsql',
  DB_HOST: '127.0.0.1',
  DB_DATABASE: 'istigaba',
  REVERB_HOST: '127.0.0.1',
  REVERB_PORT: '8080',
  REVERB_SCHEME: 'http',
  REVERB_APP_KEY: 'fixture',
  QUEUE_CONNECTION: 'database',
  BROADCAST_CONNECTION: 'reverb',
};

it('NFR-014 refuses a remote database, remote broadcaster, URL overrides or production', () => {
  expect(localOnly(dev)).toBe(true);
  for (const override of [
    { APP_ENV: 'production' },
    { DB_URL: 'postgres://somewhere' },
    { DB_HOST: 'remote' },
    { DB_DATABASE: 'istigaba_test' },
    { REVERB_HOST: 'remote' },
    { QUEUE_CONNECTION: 'redis' },
    { REVERB_SCHEME: 'https' },
  ])
    expect(localOnly({ ...dev, ...override })).toBe(false);
});

it('FR-017 requires the real local operations API and matching WebSocket target', () => {
  const web = {
    VITE_API_BASE_URL: 'http://127.0.0.1:8000/api/v1',
    VITE_REVERB_HOST: dev.REVERB_HOST,
    VITE_REVERB_PORT: dev.REVERB_PORT,
    VITE_REVERB_SCHEME: dev.REVERB_SCHEME,
    VITE_REVERB_APP_KEY: dev.REVERB_APP_KEY,
  };
  expect(() => checkTargets(dev, web)).not.toThrow();
  for (const field of Object.keys(web))
    expect(() => checkTargets(dev, { ...web, [field]: '' })).toThrow();
});

it('FR-015 scopes the version and one ephemeral shared key to the two local services', () => {
  const a = settings();
  expect(a.php.AI_SERVICE_URL).toBe('http://127.0.0.1:8001');
  expect(a.ai.AI_INTERNAL_KEY === a.php.AI_INTERNAL_KEY).toBe(true);
  expect(a.ai.AI_INTERNAL_KEY === settings().ai.AI_INTERNAL_KEY).toBe(false);
  expect(a.ai.AI_MODEL_VERSION).toBe('s8b-camelbert-mix-v1-critical-dev');
  expect(a.php.APP_DEBUG).toBe('false');
});
