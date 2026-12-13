import { fileURLToPath } from 'node:url';
import { test as base } from '@playwright/test';
import { preview } from 'vite';

export const test = base.extend<{ baseURL: string }, { siteURL: string }>({
  siteURL: [
    // eslint-disable-next-line no-empty-pattern -- This Playwright fixture has no dependencies.
    async ({}, use) => {
      const server = await preview({
        configFile: fileURLToPath(new URL('../../apps/web/vite.config.ts', import.meta.url)),
        preview: { host: '127.0.0.1', port: 0 },
      });
      try {
        const address = server.httpServer.address();
        if (!address || typeof address === 'string') throw new Error('Unable to start the site preview.');
        await use(`http://127.0.0.1:${address.port}`);
      } finally {
        await new Promise<void>((resolve, reject) => {
          server.httpServer.close((error) => (error ? reject(error) : resolve()));
        });
      }
    },
    { scope: 'worker' },
  ],
  baseURL: async ({ siteURL }, use) => {
    await use(siteURL);
  },
});
