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
  // CSP img-src for the map tiles (S3): only the origins of the configured light/dark tile URLs.
  const tileOrigins = [
    env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    env.VITE_MAP_TILE_URL_DARK,
  ]
    .filter((url): url is string => Boolean(url))
    .map((url) => new URL(url.replace(/\{[^}]+\}/g, '0')).origin);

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
