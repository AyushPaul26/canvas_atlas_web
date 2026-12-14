import { defineConfig } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Use ATLAS_CHROMIUM when set. Otherwise pick the newest installed Playwright browser, so a browser
// download that is newer than this Playwright release still works. Voice tests need full Chromium
// (the headless shell has no audio device), so they prefer it.
function installedChromium(kind: 'shell' | 'full') {
  const root = join(process.env.LOCALAPPDATA ?? join(process.env.HOME ?? '', '.cache'), 'ms-playwright');
  if (!existsSync(root)) return undefined;
  const prefix = kind === 'shell' ? 'chromium_headless_shell-' : 'chromium-';
  const exe =
    kind === 'shell'
      ? ['chrome-headless-shell-win64', 'chrome-headless-shell.exe']
      : ['chrome-win64', 'chrome.exe'];
  const found = readdirSync(root)
    .filter((d) => d.startsWith(prefix))
    .sort((a, b) => Number(b.slice(prefix.length)) - Number(a.slice(prefix.length)))
    .map((d) => join(root, d, ...exe))
    .find(existsSync);
  return found;
}
if (!process.env.ATLAS_CHROMIUM_FULL) process.env.ATLAS_CHROMIUM_FULL = installedChromium('full') ?? '';

export default defineConfig({
  testDir: 'tests/web-e2e',
  outputDir: '.test-tmp/atlas-web/playwright-results',
  workers: 1,
  reporter: 'list',
  use: {
    browserName: 'chromium',
    launchOptions: {
      executablePath: process.env.ATLAS_CHROMIUM || installedChromium('shell'),
      args: ['--enable-unsafe-swiftshader', '--no-proxy-server'],
    },
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
