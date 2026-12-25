import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { createServer } from "vite";
import { wav16 } from "../../apps/api/src/kokoro";
import { samples } from "../../packages/protocol/src/eleven";

for (const [provider, demo] of [['ElevenLabs', false], ['Gnani', false], ['ElevenLabs', true], ['Gnani', true]] as const) {
  test(
    (demo ? "public " : "personal ") +
      provider +
      " preview and new lessons share a saved language and voice",
    async ({ page }) => {
      test.setTimeout(90000);
      const server = await createServer({
        configFile: fileURLToPath(
          new URL("../../apps/web/vite.config.ts", import.meta.url),
        ),
        mode: "connected",
        server: { host: "127.0.0.1", port: 0, hmr: false },
      });
      await server.listen();
      try {
        const account = {
          id: "owner",
          name: "Learner",
          granted: true,
          planAvailable: false,
          tutor: true,
          eventReplay: true,
          liveEvents: true,
          models: [{ id: "fixture", name: "Fixture", image: false }],
          local: true,
          hostedVoice: false,
          keys: [],
          storage: false,
        };
        await page.route("**/api/capabilities*", (r) =>
          r.fulfill({ json: { login: !demo, local: !demo, demo, account: demo ? { ...account, id: 'demo', provider: 'Groq' } : account } }),
        );
        await page.route("**/api/class", (r) =>
          r.fulfill({ json: { enabled: false } }),
        );
        const id = "11111111-2222-4333-8444-555555555555";
        await page.route("**/voice-*.json", (r) =>
          r.fulfill({ json: { port: "51429", id } }),
        );
        const audio: {
          voice: { elevenVoice: string; elevenLanguage: string };
          text: string;
        }[] = [];
        const headers = {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "content-type,x-atlas-voice",
        };
        await page.route(demo ? "**/api/speech/**" : "http://127.0.0.1:51429/**", async (r) => {
          if (r.request().method() === "OPTIONS")
            return r.fulfill({ headers, status: 204 });
          const path = new URL(r.request().url()).pathname.replace(/^\/api\/speech/, '');
          if (demo) {
            expect(r.request().headers()['x-atlas']).toBe('classroom');
            expect(r.request().headers()['x-atlas-voice']).toMatch(/^[a-f0-9-]{36}$/);
          }
          if (path === "/status") return r.fulfill({ headers, json: { id } });
          if (path === "/connections")
            return r.fulfill({
              headers,
              json: { keys: [provider.toLowerCase()] },
            });
          if (path === "/eleven-voices")
            return r.fulfill({
              headers,
              json: [{ id: "mine", name: "Teacher", category: "cloned" }],
            });
          if (path === "/voice") {
            audio.push(r.request().postDataJSON());
            const pcm = new Float32Array(4800);
            pcm[0] = 0.05;
            return r.fulfill({
              headers,
              contentType: "audio/wav",
              body: wav16(pcm, 24000),
            });
          }
          return r.fulfill({ headers, json: {} });
        });
        await page.goto(server.resolvedUrls!.local[0] + "teach/#home");
        const settings = page.getByRole("button", {
          name: "Settings",
          exact: true,
        });
        await settings.click();
        await page
          .getByLabel(provider + " API key", { exact: true })
          .fill("fake-key-for-test");
        await page.getByRole("checkbox", { name: /I understand that/ }).check();
        await page
          .getByRole("button", { name: "Save " + provider + " key" })
          .click();
        const language = page.getByRole("combobox", {
          name: "Teaching language",
        });
        const voice = page.getByRole("combobox", {
          name: provider + " voice",
          exact: true,
        });
        const eleven = provider === "ElevenLabs";
        if (eleven) {
          await expect(
            language.locator('optgroup[label="Indian languages"] option'),
          ).toHaveCount(18);
          await language.selectOption("Bengali");
          await voice.selectOption("mine");
        } else {
          await language.selectOption("bn-IN");
          await expect(voice.locator("option")).toHaveCount(34);
          await expect(
            voice.locator('optgroup[label="Recommended for Bengali"]'),
          ).toContainText("Kalpana");
          await page.getByLabel("Speech model").selectOption("timbre-v2.5");
          await expect(voice.locator("option")).toHaveCount(2);
          await voice.selectOption("Dhruva");
        }
        await expect(page.getByLabel("Preview text")).toHaveValue(samples.bn!);
        await page.getByRole("button", { name: "Preview voice" }).click();
        await expect.poll(() => audio.length).toBe(1);
        const chosen = eleven
          ? {
              provider: "elevenlabs",
              elevenLanguage: "bn",
              elevenVoice: "mine",
            }
          : {
              provider: "gnani",
              model: "timbre-v2.5",
              language: "bn-IN",
              voice: "Dhruva",
              payer: "own",
            };
        expect(audio[0]).toMatchObject({ voice: chosen, text: samples.bn });
        expect(JSON.stringify(audio)).not.toContain("fake-key-for-test");
        await expect(
          page.getByRole("button", { name: "Preview voice" }),
        ).toBeVisible();
        await page.goto(server.resolvedUrls!.local[0] + "teach/#home");
        await settings.click();
        await expect(language).toHaveValue(eleven ? "Bengali" : "bn-IN");
        await expect(voice).toHaveValue(eleven ? "mine" : "Dhruva");
        await page.goto(server.resolvedUrls!.local[0] + "teach/#home");
        await page
          .getByRole("textbox", { name: "What do you want to learn?" })
          .fill("Photosynthesis");
        const planned = page.waitForRequest("**/api/ai", { timeout: 12000 });
        await page.route("**/api/ai", (r) =>
          r.fulfill({ status: 503, json: { message: "End of fixture" } }),
        );
        await page.getByRole("button", { name: "Create roadmap" }).click();
        expect(
          JSON.parse((await planned).postDataJSON().context).language,
        ).toBe("Bengali");
      } finally {
        await server.close();
      }
    },
  );
}
