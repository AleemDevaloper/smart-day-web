import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const appVersion = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? '0000000';
const versionDocument = JSON.stringify({ version: appVersion });

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'smart-day-app-version',
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          if (request.url?.split('?')[0] !== '/app-version.json') {
            next();
            return;
          }
          response.setHeader('Cache-Control', 'no-store');
          response.setHeader('Content-Type', 'application/json');
          response.end(versionDocument);
        });
      },
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'app-version.json',
          source: versionDocument,
        });
      },
    },
  ],
})
