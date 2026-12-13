import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/web-e2e',
  outputDir: '.test-tmp/atlas-web/playwright-results',
  workers: 1,
  reporter: 'list',
  use: {
    browserName: 'chromium',
    launchOptions: {
      executablePath: process.env.ATLAS_CHROMIUM,
      args: ['--enable-unsafe-swiftshader', '--no-proxy-server'],
    },
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
