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
  // CSP img-src for the map tiles (S3): Esri's tile host (the local development default, see
  // src/components/map/tiles.ts) plus the origins of any configured VITE_MAP_TILE_URL(_DARK).
  const tileOrigins = [
    'https://server.arcgisonline.com',
    ...[env.VITE_MAP_TILE_URL, env.VITE_MAP_TILE_URL_DARK]
      .filter((url): url is string => Boolean(url))
      .flatMap((url) =>
        (url.includes('{s}') ? ['a', 'b', 'c', 'd'] : ['']).map(
          (sub) => new URL(url.replace('{s}', sub).replace(/\{[^}]+\}/g, '0')).origin,
        ),
      ),
  ];
  return {
    plugins: [
      react(),
      tailwindcss(),
      apiTargetPlugin(api),
      istigabaHead({ connectSrc: apiOrigins(api), imgSrc: [...new Set(tileOrigins)] }),
    ],
    server: { host: 'localhost', port: 5173, strictPort: true },
    preview: { host: 'localhost', port: 4173, strictPort: true },
    test: {
      environment: 'jsdom',
      setupFiles: ['./test/setup.ts'],
    },
  };
});
