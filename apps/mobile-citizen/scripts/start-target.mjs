// Starts the Expo dev server against one explicit API target (docs/engineering/API_ENVIRONMENTS.md,
// "Mobile apps"). Cross-platform replacement for `EXPO_PUBLIC_API_TARGET=x expo start`, which does not
// run on Windows shells. Usage: node scripts/start-target.mjs <mock|api> [extra expo start flags]
import { spawn } from 'node:child_process';

const [target, ...flags] = process.argv.slice(2);
if (target !== 'mock' && target !== 'api') {
  console.error('Usage: node scripts/start-target.mjs <mock|api> [expo start flags]');
  process.exit(1);
}

const child = spawn(['expo', 'start', '--dev-client', ...flags].join(' '), {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, EXPO_PUBLIC_API_TARGET: target },
});
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
