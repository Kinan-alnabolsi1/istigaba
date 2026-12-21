// Local only. Never edit environment files, expose inference to LAN or give its key to clients.
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { parseEnv } from 'node:util';

const root = resolve(import.meta.dirname, '..');
const api = join(root, 'apps/api');
const ops = join(root, 'apps/web-ops');
const service = join(root, 'apps/ai-service');
const models = join(homedir(), 'istigaba-models');
const python = join(homedir(), 'istigaba-ai-data/venvs/inference/Scripts/python.exe');
const host = '127.0.0.1';
const version = 's8b-camelbert-mix-v1-critical-dev';

export function localOnly(env) {
  return (
    env.APP_ENV === 'local' &&
    env.DB_CONNECTION === 'pgsql' &&
    env.DB_HOST === host &&
    env.DB_DATABASE === 'istigaba' &&
    !env.DB_URL &&
    !env.APP_CONFIG_CACHE &&
    env.REVERB_HOST === host &&
    env.REVERB_PORT === '8080' &&
    env.REVERB_SCHEME === 'http' &&
    env.BROADCAST_CONNECTION === 'reverb' &&
    env.QUEUE_CONNECTION === 'database' &&
    !env.DB_QUEUE_CONNECTION &&
    !env.REVERB_SCALING_ENABLED?.match(/^(1|true)$/i)
  );
}

export function checkTargets(backend, web) {
  if (
    web.VITE_API_BASE_URL !== 'http://127.0.0.1:8000/api/v1' ||
    ['HOST', 'PORT', 'SCHEME', 'APP_KEY'].some(
      (k) => !backend['REVERB_' + k] || web['VITE_REVERB_' + k] !== backend['REVERB_' + k],
    )
  ) {
    throw new Error('Check Web Ops API and Reverb settings');
  }
}

export function settings() {
  const key = randomBytes(32).toString('hex');
  return {
    // Same process limits as the Windows S3 upload baseline. Laravel owns S8's 5/6 MiB caps.
    phpFlags: [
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
    ],
    ai: {
      AI_INTERNAL_KEY: key,
      AI_STT_ENABLED: 'true',
      AI_STT_DEVICE: 'cuda',
      AI_EXTRACTION_ENABLED: 'true',
      AI_MODELS_DIR: models,
      AI_MODEL_VERSION: version,
      HF_HUB_OFFLINE: '1',
      PYTHONDONTWRITEBYTECODE: '1',
    },
    php: {
      AI_INTERNAL_KEY: key,
      AI_ASSISTANT_ENABLED: 'true',
      AI_SERVICE_URL: 'http://127.0.0.1:8001',
      APP_DEBUG: 'false',
      // Laravel converts unquoted null into a missing driver name.
      LOG_CHANNEL: '"null"',
      NO_PROXY: '127.0.0.1,localhost',
    },
  };
}

async function requireFree(port) {
  const server = createServer();
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, host, () => server.close(ok));
  });
}

const children = new Set();
function stop() {
  for (const child of children) child.kill();
}
function launch(exe, args, cwd, extra, stdio = 'ignore') {
  const child = spawn(exe, args, {
    cwd,
    env: { ...process.env, ...extra },
    windowsHide: true,
    stdio,
  });
  children.add(child);
  child.once('error', () => {
    process.exitCode = 1;
    stop();
  });
  child.once('exit', () => {
    children.delete(child);
  });
  return child;
}

async function ready(child, port, path = '/health') {
  for (let i = 0; i < 180; i++) {
    if (!child.pid || child.exitCode !== null || child.signalCode) break;
    try {
      const response = await globalThis.fetch('http://' + host + ':' + port + path, {
        headers: { Accept: path === '/' ? 'text/html' : 'application/json' },
        redirect: 'error',
        signal: globalThis.AbortSignal.timeout(2000),
      });
      if (response.ok) {
        if (
          path === '/'
            ? (await response.text()).includes('data-app="ops"')
            : (await response.json()).status === 'ok'
        )
          return;
      } else await response.body?.cancel();
    } catch {
      /* Cold model startup. */
    }
    await delay(500);
  }
  throw new Error('Local service unavailable on port ' + port);
}

async function socketReady(child, key) {
  for (let i = 0; i < 45 && child.pid && child.exitCode === null; i++) {
    const ok = await new Promise((done) => {
      const socket = new globalThis.WebSocket(
        'ws://127.0.0.1:8080/app/' +
          encodeURIComponent(key) +
          '?protocol=7&client=js&version=8.4.0',
      );
      const timer = globalThis.setTimeout(() => finish(false), 2500);
      function finish(success) {
        globalThis.clearTimeout(timer);
        socket.close();
        done(success);
      }
      socket.onerror = () => finish(false);
      socket.onmessage = (event) => finish(event.data.includes('pusher:connection_established'));
    });
    if (ok) return;
    await delay(400);
  }
  throw new Error('Local Reverb handshake failed');
}

async function checkVoice(key) {
  // One second of silent mono PCM. A loaded decoder returns no_speech.
  const wav = globalThis.Buffer.alloc(32044);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(32000, 40);
  const form = new globalThis.FormData();
  // Match the gateway's identity-free multipart upload, including its extensionless name.
  form.append('audio', new globalThis.Blob([wav], { type: 'application/octet-stream' }), 'audio');
  const response = await globalThis.fetch('http://127.0.0.1:8001/transcribe', {
    method: 'POST',
    redirect: 'error',
    signal: globalThis.AbortSignal.timeout(30000),
    headers: { 'X-Internal-Key': key },
    body: form,
  });
  if (response.status !== 422 || (await response.json()).code !== 'no_speech')
    throw new Error('Check local Whisper and CUDA');
}

async function main(mode) {
  if (!['--check', '--serve', '--rehearse'].includes(mode))
    throw new Error('Choose --check or --serve');
  const env = parseEnv(readFileSync(join(api, '.env'), 'utf8'));
  if (
    !localOnly(env) ||
    !localOnly({ ...env, ...process.env }) ||
    existsSync(join(api, 'bootstrap/cache/config.php'))
  ) {
    throw new Error('Expected uncached local Laravel configuration');
  }
  const manifest = join(models, 'nlp', 'istigaba-incident@' + version, 'manifest.json');
  const sha = createHash('sha256').update(readFileSync(manifest)).digest('hex');
  if (sha !== 'd3128971d7834adef15d4eacc76a9df65c0fce25f1b8a0f4cba1fbeb7436a1fc')
    throw new Error('Candidate mismatch');
  if (!existsSync(python)) throw new Error('Missing inference environment');
  if (mode === '--rehearse' && !process.env.S8_VOICE_COPY)
    throw new Error('Missing disposable rehearsal audio');
  await requireFree(8001);
  if (mode !== '--rehearse') {
    checkTargets(
      { ...env, ...process.env },
      { ...parseEnv(readFileSync(join(ops, '.env'), 'utf8')), ...process.env },
    );
    for (const port of [8000, 8080, 5173]) await requireFree(port);
  }
  const { ai, php, phpFlags } = settings();
  const inference = launch(
    python,
    ['-m', 'uvicorn', 'app.main:app', '--host', host, '--port', '8001', '--no-access-log'],
    service,
    ai,
  );
  await ready(inference, 8001);
  const response = await globalThis.fetch(php.AI_SERVICE_URL + '/extract', {
    method: 'POST',
    redirect: 'error',
    signal: globalThis.AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', 'X-Internal-Key': ai.AI_INTERNAL_KEY },
    body: JSON.stringify({ text: 'في حريق بالمزة' }),
  });
  if (!response.ok || (await response.json()).nlp_model_version !== version)
    throw new Error('Check local ONNX bundle');
  console.log('Attempt 2 ready on loopback.');
  const executable = process.platform === 'win32' ? 'php.exe' : 'php';
  if (mode === '--rehearse') {
    const test = launch(
      executable,
      [
        'vendor/bin/pest',
        'tests/Feature/AiDrafts/LocalAssistantFlowTest.php',
        '--compact',
        '--colors=never',
      ],
      api,
      { ...php, S8_REHEARSE: '1', QUEUE_CONNECTION: 'sync', BROADCAST_CONNECTION: '"null"' },
      ['ignore', 'ignore', 'pipe'],
    );
    // Never forward response bodies, credentials or transcripts from a failing HTTP assertion.
    const timings = createInterface({ input: test.stderr });
    timings.on('line', (line) => {
      if (/^Local (text|voice) create [\d.]+ ms, confirm [\d.]+ ms$/.test(line)) console.log(line);
    });
    const code = await new Promise((resolveExit) => test.once('close', resolveExit));
    if (code !== 0) throw new Error('Rehearsal failed');
    console.log('Both local rehearsal flows passed.');
    return;
  }
  await checkVoice(ai.AI_INTERNAL_KEY);
  const router = join(
    api,
    'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php',
  );
  const laravel = launch(
    executable,
    [...phpFlags, '-S', host + ':8000', router],
    join(api, 'public'),
    php,
  );
  const reverb = launch(
    executable,
    ['artisan', 'reverb:start', '--host=' + host, '--port=8080'],
    api,
    { APP_DEBUG: 'false' },
  );
  const dashboard = launch(
    process.execPath,
    [join(ops, 'node_modules/vite/bin/vite.js'), '--host', host, '--port', '5173', '--strictPort'],
    ops,
    {},
  );
  await ready(laravel, 8000);
  await socketReady(reverb, env.REVERB_APP_KEY);
  await ready(dashboard, 5173, '/');
  console.log('Laravel ready at http://127.0.0.1:8000/api/v1');
  console.log('Whisper, Reverb and Web Ops ready at http://127.0.0.1:5173');
  if (mode === '--serve') {
    const worker = launch(
      executable,
      ['artisan', 'queue:work', '--queue=broadcasts', '--sleep=1'],
      api,
      { APP_DEBUG: 'false' },
    );
    const input = createInterface({ input: process.stdin });
    input.on('line', (line) => {
      if (line.trim() === 'stop') stop();
    });
    console.log('Type stop and press Enter, or use Ctrl+C to stop all five local services.');
    await Promise.race(
      [inference, laravel, reverb, dashboard, worker].map(
        (child) =>
          new Promise((done) => {
            if (!child.pid || child.exitCode !== null || child.signalCode) done();
            else child.once('close', done);
          }),
      ),
    );
    input.close();
  }
}

if (import.meta.main) {
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    await main(process.argv[2]);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    stop();
  }
}
