import { istigabaHead } from '@istigaba/web-ui/vite';
import { apiOrigins, apiTargetPlugin, resolveApiTarget } from '@istigaba/web-ui/vite/api-target';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// web-admin: System Administrator console. Port 5174 (web-ops uses 5173).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // `vite` → real Laravel API (VITE_API_BASE_URL); `vite --mode mock` → Prism (VITE_MOCK_API_BASE_URL).
  const api = resolveApiTarget(mode, env);

  return {
    plugins: [
      react(),
      tailwindcss(),
      apiTargetPlugin(api),
      istigabaHead({ connectSrc: apiOrigins(api) }),
    ],
    server: { host: 'localhost', port: 5174, strictPort: true },
    preview: { host: 'localhost', port: 4174, strictPort: true },
    test: {
      environment: 'jsdom',
      setupFiles: ['./test/setup.ts'],
    },
  };
});
