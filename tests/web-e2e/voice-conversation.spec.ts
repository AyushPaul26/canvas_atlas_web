// End-to-end voice conversation against a running personal server with its speech helper.
// Chromium's fake microphone plays synthetic speech made with Windows SAPI, the helper transcribes it
// with the resident Whisper recognizer, Kokoro narrates, and guided practice (rule-based, no AI account)
// responds. Nothing here calls a model.
// Waits are generous: before the Windows power-throttling exemption (apps/api/src/power.ts) Kokoro took about 8 s per sentence.
//   $env:ATLAS_VOICE_URL='http://127.0.0.1:4191'; $env:ATLAS_CHROMIUM='<ms-playwright chromium-*/chrome-win64/chrome.exe>'
//   Use full Chromium: the bare headless shell has no audio device, so Web Audio cannot run there.
//   node node_modules/@playwright/test/cli.js test --config playwright.site.config.ts voice-conversation.spec.ts
import { test, expect, chromium, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const site = process.env.ATLAS_VOICE_URL;
const enabled = !!site && process.platform === 'win32';
const pause = (ms: number) => `<break time="${ms}ms"/>`;

/** Synthetic speech as a 16 kHz WAV, made once with Windows SAPI. */
function speech(name: string, ...parts: string[]) {
  const file = resolve('.test-tmp/voice', name + '.wav');
  if (enabled && !existsSync(file)) {
    mkdirSync(resolve('.test-tmp/voice'), { recursive: true });
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ' +
          '$f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono); ' +
          '$s.SetOutputToWaveFile($env:ATLAS_WAV, $f); $s.SpeakSsml($env:ATLAS_SSML); $s.Dispose()',
      ],
      {
        env: {
          ...process.env,
          ATLAS_WAV: file,
          ATLAS_SSML: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">${parts.join('')}</speak>`,
        },
      },
    );
  }
  return file;
}

/** A browser whose microphone plays the given file. Each scenario needs its own, so it is launched here. */
async function withMicrophone(file: string, run: (page: Page) => Promise<void>) {
  const browser = await chromium.launch({
    // Full Chromium: the bare headless shell has no audio device. The config fills ATLAS_CHROMIUM_FULL.
    executablePath: process.env.ATLAS_VOICE_CHROMIUM || process.env.ATLAS_CHROMIUM_FULL || undefined,
    args: [
      '--enable-unsafe-swiftshader',
      '--no-proxy-server',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--use-file-for-fake-audio-capture=' + file,
      '--autoplay-policy=no-user-gesture-required',
      // The audio clock keeps running, but nothing plays through the speakers during tests.
      '--mute-audio',
    ],
  });
  try {
    const context = await browser.newContext({ permissions: ['microphone'], viewport: { width: 1280, height: 800 } });
    await run(await context.newPage());
  } finally {
    await browser.close();
  }
}

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' }).last();
type Mark = { name: string; at: number };
const marks = (page: Page) =>
  page.evaluate(() => (window as unknown as { atlasTiming: { events: () => Mark[] } }).atlasTiming.events());
const timing = (page: Page) =>
  page.evaluate(() => (window as unknown as { atlasTiming: { summary: () => unknown } }).atlasTiming.summary());

async function startGuided(page: Page) {
  await page.goto(site + '/teach/');
  // The connected build opens on sign-in. Guided practice needs no account.
  await button(page, 'Try a sample lesson').click({ timeout: 15000 });
  await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill('Square roots');
  await button(page, 'Try adaptive practice').click();
  await button(page, 'Start teaching').click();
  await expect(page.getByText('Guided practice', { exact: true })).toBeVisible();
  // With the local helper connected, lessons default to Kokoro. If captions are selected, pick Heart.
  if (!/Heart|Michael/.test(await page.locator('.voice-button').innerText())) {
    await page.locator('.voice-button').click();
    await page.locator('.teacherChoices button').first().click();
    await page.getByRole('button', { name: 'Close' }).click();
  }
  await expect(page.locator('.voice-button')).toContainText(/Heart|Michael/);
}

async function startVoice(page: Page) {
  await button(page, 'Start voice conversation').click();
  await expect(page.locator('.voice-bar.on')).toBeVisible();
  // The start-up echo check speaks one line, then the session listens.
  await expect(page.locator('.voice-bar.on .voice-state')).toHaveText(/Listening/, { timeout: 90000 });
}

test.describe('voice conversation', () => {
  test.skip(!enabled, 'Set ATLAS_VOICE_URL to a running personal server on Windows.');

  test('the student answers aloud without pressing a button and the answer is graded once', async () => {
    test.setTimeout(300000);
    await withMicrophone(speech('answer-eighteen', pause(8000), 'Eighteen.', pause(30000)), async (page) => {
      await startGuided(page);
      await expect(page.locator('.activity-strip')).toHaveAttribute('data-phase', 'Your turn', { timeout: 150000 });
      await startVoice(page);
      await expect(page.locator('.student-line')).toContainText(/18|eighteen/i, { timeout: 120000 });
      await expect(page.getByText(/Walk me through/)).toBeVisible({ timeout: 90000 });
      expect((await marks(page)).map((m) => m.name)).toContain('transcript.final');
      // One utterance, one graded turn.
      await button(page, 'History').click();
      await expect(page.locator('.turns article').filter({ hasText: /· answer/ })).toHaveCount(1);
      await page.getByRole('button', { name: 'Close' }).click();
      console.log('hands-free timing', JSON.stringify(await timing(page)));
      await button(page, 'Stop voice conversation').click();
      await expect(button(page, 'Start voice conversation')).toBeVisible();
    });
  });

  test('speaking over Atlas stops it and opens a question on the temporary board, keeping the task', async () => {
    test.setTimeout(300000);
    // The question repeats so at least one repetition lands while Atlas is talking.
    const question = 'Wait, why do both sides need to match?';
    const file = speech('interrupt-why', pause(6000), ...Array(5).fill(question + pause(2500)), pause(20000));
    await withMicrophone(file, async (page) => {
      await startGuided(page);
      await expect(page.locator('.activity-strip')).toHaveAttribute('data-phase', 'Your turn', { timeout: 150000 });
      await startVoice(page);
      // Give Atlas something to say: a typed answer gets a spoken reply.
      await page.getByLabel('Your answer').fill('18');
      await button(page, 'Check answer').click();
      await expect(page.locator('.student-line').filter({ hasText: /both sides/i })).toBeVisible({ timeout: 120000 });
      await expect(button(page, /Back to my work|Restore my work/)).toBeVisible({ timeout: 90000 });
      await expect(page.locator('.pending')).toContainText(/On hold/);
      const events = await marks(page);
      const names = events.map((m) => m.name);
      expect(names).toContain('speech.confirm');
      expect(names).toContain('audio.stopped');
      const stopped = events.find((m) => m.name === 'audio.stopped')!;
      const onset = events.findLast((m) => m.name === 'speech.onset' && m.at <= stopped.at)!;
      expect(stopped.at - onset.at).toBeLessThan(1000);
      console.log('interruption timing', JSON.stringify(await timing(page)));
    });
  });
});
