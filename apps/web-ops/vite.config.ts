import { istigabaHead } from '@istigaba/web-ui/vite';
import { apiOrigins, apiTargetPlugin, resolveApiTarget } from '@istigaba/web-ui/vite/api-target';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// web-ops: Dispatcher dashboard. Port 5173 (web-admin uses 5174).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // `vite` → real Laravel API (VITE_API_BASE_URL); `vite --mode mock` → Prism (VITE_MOCK_API_BASE_URL).
  const api = resolveApiTarget(mode, env);
  // Configured deployments allow only their tile origins. Local defaults are keyless.
  const tileOrigins = [
    ...(env.VITE_MAP_TILE_URL || env.VITE_MAP_TILE_URL_DARK
      ? []
      : ['https://server.arcgisonline.com', 'https://tile.openstreetmap.org']),
    ...[env.VITE_MAP_TILE_URL, env.VITE_MAP_TILE_URL_DARK]
      .filter((url): url is string => Boolean(url))
      .flatMap((url) =>
        (url.includes('{s}') ? ['a', 'b', 'c', 'd'] : ['']).map(
          (sub) => new URL(url.replace('{s}', sub).replace(/\{[^}]+\}/g, '0')).origin,
        ),
      ),
  ];
  // CSP connect-src for the Reverb WebSocket (S6), from VITE_REVERB_* (absent in mock mode).
  const realtimeOrigins =
    env.VITE_REVERB_APP_KEY && env.VITE_REVERB_HOST
      ? [
          `${(env.VITE_REVERB_SCHEME ?? 'https') === 'https' ? 'wss' : 'ws'}://${env.VITE_REVERB_HOST}:${
            env.VITE_REVERB_PORT || ((env.VITE_REVERB_SCHEME ?? 'https') === 'https' ? '443' : '80')
          }`,
        ]
      : [];
  return {
    plugins: [
      react(),
      tailwindcss(),
      apiTargetPlugin(api),
      istigabaHead({
        connectSrc: [...apiOrigins(api), ...realtimeOrigins],
        imgSrc: [...new Set(tileOrigins)],
      }),
    ],
    server: { host: 'localhost', port: 5173, strictPort: true },
    preview: { host: 'localhost', port: 4173, strictPort: true },
    test: {
      environment: 'jsdom',
      setupFiles: ['./test/setup.ts'],
      // Tests never open a real socket, whatever the local .env holds (S6 realtime).
      env: { VITE_REVERB_APP_KEY: '' },
    },
  };
});
