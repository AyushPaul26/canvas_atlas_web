# Canvas Atlas Web

The web classroom lives in `apps/web`. Start at `/` for the spacewalk or open `/teach/` to study. The original orbit lesson remains at `/learn/orbits/`. The desktop application has separate credentials and a separate build.

## Connect your own ChatGPT account on this computer

Use Node.js 24.11.1 or newer. From `living-canvas`, install dependencies with `npm ci` if necessary. Then run the connected build and its personal launcher.

```sh
npm run build:classroom
npm run start:personal
```

Open [Canvas Atlas](http://127.0.0.1:4187/) on the same computer. Choose **Start learning** and **Continue with ChatGPT**. Complete the sign-in on OpenAI’s page in the same browser. If you want to use your eligible plan or credits for lessons, approve plan usage. You can also choose a sample without signing in.

The personal launcher uses [Node’s system certificate option](https://nodejs.org/en/learn/http/enterprise-network-configuration) so it can verify OpenAI connections with the operating system’s trusted certificates as well as Node’s bundled roots. After a server restart, start a fresh sign-in from the classroom. A previous authorization link expires and cannot be reused. For troubleshooting, share only the short sign-in message. Keep callback URLs and login codes private.

- Wait for **Using ChatGPT plan** above the example questions. In Settings, Auto follows the order of the models that OpenAI lists for your account. Select a supported model there if you prefer. OpenAI determines eligibility, available models and limits. [Manage usage in ChatGPT](https://chatgpt.com/settings/usage).
- **Going on with credits after the plan limit.** ChatGPT keeps this off by default, and an app cannot turn it on. In ChatGPT, open **Settings → Usage**, allow apps to use credits after included usage runs out, then under **App limits** set Canvas Atlas to 100% ([OpenAI's guide](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites)). The classroom shows these steps when the limit is reached, and **I've done this, continue** sends the refused turn again.
- Type a topic in your own words and select **Create roadmap**. Review the proposed steps, then choose **Start teaching**. Your topic, class settings, syllabus and a short summary of recent lesson progress can be included in planning. The tutor receives selected study material only after confirmation. Reading a photo and generating the lesson are separate AI requests.
- The launcher uses OpenAI’s [local registration flow](https://developers.openai.com/siwc/token-sharing-open-source/sign-in) with the loopback callback. Use the numeric address shown above. No API key, hosted client, desktop credentials, database or voice key is required. If permission was declined, reconnect in Settings. If the model list is unavailable, check the account and workspace before retrying.
- This server listens only on the computer’s loopback address. Keep it running while studying. Session tokens stay in server memory for up to eight hours. A restart requires another sign-in. **Settings → Sign out** clears the session and attempts to revoke its renewable token. The installation ID and registration mapping in `private/web-login/` let the browser use the same registration in future sessions. No access, refresh or ID tokens are saved there.
- Saving lessons in the browser is optional. Each local registration has its own library, separate from guest lessons. Signing out retains saved lessons on this device. Clear progress in Settings before signing out if you want to remove them. Local browser storage is accessible to someone with control of the same browser profile.
- Keep this launcher private. For a public or commercial website use the hosted integration below. A local registration cannot be used as a shared service for other students.

## Quiz game and mistake map

- **Play the quiz game** after a lesson, from **Save** or the lesson review. Your answers change a small world that suits the lesson: a plant grows or wilts, a bridge is built or breaks. A wrong answer shows the idea behind it and what is true, and the question comes back before the end. With AI on, you can ask about any question and get new ones; without it, the game is built from the lesson itself.
- **My mistake map** shows what you have learned and where your mistakes are. A mistake is mastered after two right answers in a row to questions aimed at it, not counting an answer given just after the explanation.
- **The next lesson uses it.** The roadmap lists the past mistakes that matter for the topic and offers a short warm-up. They are also sent to the AI with your lesson requests, so it can teach around them.
- Mistakes are stored with your lessons in this browser, or in the class memory when a student is chosen in **My class**. **Clear progress** removes the ones in the browser.

## Hear the teacher

Open [Settings](http://127.0.0.1:4187/teach/#settings) and scroll to **Teacher voice**. You can also use **Teacher voice** on the roadmap, or the speaker beside the lesson playback controls. Choose a voice, set a speed and press **Preview voice**. Starting a lesson plays narration alongside the captions. Opening the voice panel pauses the lesson. Resuming can repeat the current sentence.

- **Free English voices.** The personal server uses [Kokoro](https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/kokoro.html) on the local CPU. Heart is the default female voice. Michael is the male voice. No provider key is required. Choose **Captions only** to switch off speech.
- **Model location.** If the desktop voice pack is already installed on Windows, the launcher can reuse it from `%APPDATA%/living-canvas/voice/kokoro-multi-lang-v1_0`. On another machine, extract the [pinned model archive](https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2) under `private/voices/` or point `ATLAS_KOKORO_DIR` at the folder containing `model.onnx`. Restart the personal server. It checks the files against `resources/models/kokoro-files.json`. Keep the voice helper on loopback. If the model is unavailable, choose an installed device voice or captions.
- **Optional providers.** Paste a Gnani or ElevenLabs key into the matching masked field under **Voice API keys**. Confirm the credit notice, press **Save**, then choose the service under **Voice provider**. Select a Gnani model, language and speaker, or supply an ElevenLabs voice ID. Saving does not test the key. **Preview voice** and narration send the spoken text to the selected service and can consume credits.
- **Personal key lifetime.** Keys are kept in the local speech service's memory for the current tab. They are excluded from saved lessons. Remove them with **Remove**. After reloading, closing the tab, signing out, restarting the server or an hour without using the connection, paste them again. Hosted account storage is described separately below.

## Run the sample classroom

Use Node.js 24.11.1 or newer. Run these commands from the `living-canvas` directory. With dependencies installed, skip the first line.

```sh
npm ci
npm run dev:site
```

Open [the local classroom](http://127.0.0.1:5174/teach/). For a production preview run `npm run build:site` followed by `npm run preview:site` and open [port 4175](http://127.0.0.1:4175/teach/). Use a local HTTP server to serve the files. The site uses absolute asset paths from the root of its origin.

### Try the teaching experience

1. Choose **Why does √25 equal 5?** and select **Create roadmap**. Review the steps, then click **Start teaching**. You can move, remove or start at a particular step.
2. Tap a tile, open **Quick Ask** and choose **What is area?**. Draw on the board, try the light Paper surface and replay a phrase.
3. In the 36-tile step, try 18. Compare the three arrangements and return to the problem. In the garden problem, give both a length and a reason. The review distinguishes an independent answer from one given after a hint.
4. Use **PDF notes** to open the print dialog. Select Save as PDF. Handwriting is optional. **60-second reel** performs everything studied so far as one film of exactly sixty seconds, on the lesson's own 3D models, maps, graphs and drawings (`study/film.ts` writes the storyboard, `study/Reel.tsx` plays it). Touching the picture pauses the film and lets the student explore it. **Save as a video** plays the reel once more and records it in the browser where MediaRecorder is available; nothing is uploaded. Keep the tab visible during recording. The device's own voice cannot be recorded, so such a video has pictures, captions and music. The reel can show a question the student asked and a mistake they made; raw photos and ink are left out.
5. Try **Know your universe**. Rotate Earth and create a lesson. Compare spin with orbit, switch to 3D and follow the marker. Sizes, distances and speeds are simplified.
6. Add a local PDF with selectable text, a TXT or Markdown file and leave the prompt blank for a recall exercise. Add a photo to crop and display it beside a prepared topic. In sample mode, type written calculations into Quick Ask. The app does not claim to read the image in this mode.

**Syllabus** extracts candidate headings for review and lets you set prerequisites. It keeps the approved list and page references. It does not infer a complete curriculum. The public classroom includes squares and square roots, linear equations, day and night, fractions, slope and the water cycle. Sample answers use authored prompts and bounded arithmetic. Open-topic generation requires a connected account.

## Storage and privacy

- Guest work is held in the tab by default. **Save on this device** enables local browser storage. Anyone with access to the same browser profile could see that work. Settings can clear the saved library and preferences. The classroom still runs if storage is blocked.
- Accepted files include JPEG, PNG, WebP, PDF, TXT and Markdown up to 10 MB. The app retains extracted text from up to 40 pages or a resized picture. It does not keep an original PDF. Review the source and transcription before sending work to a tutor. The connected planner uses a bounded excerpt, so split long chapters. Scans need a separate image or typed text.
- A library holds up to 40 lessons. Hosted saves use versioned PostgreSQL snapshots and a 6 MiB request limit. If a library is too large, remove unneeded attachments or lessons. A stale tab receives a conflict instead of overwriting another save. The current pilot does not merge simultaneous edits or synchronize every individual drawing event.
- Private files use an optional private storage bucket. Clearing progress removes the account's lesson records and queues the corresponding files for cleanup. Voice credentials are separate. Remove them in Settings before signing out if you want those deleted. Signing out invalidates the Atlas session. Provider access can also be managed in ChatGPT.
- Installed local voices depend on the browser and operating system. If speech fails, continue with captions. An interrupted spoken phrase can restart on resume.

## Hosting options

**Public version.** Build with `npm run build:site`. Publish only the contents of `apps/web/out` as a static site at the domain root. In the proposed Railway static site configuration, use this directory as output and leave the start command empty. Preserve directory indexes. Test a direct request to `/teach/`, a refresh and `/learn/orbits/` on HTTPS. Roll back by restoring the prior static artifact. This build uses no application server, inference credentials or hosted voice. Hosting and bandwidth may still cost money.

**Connected pilot.** Use one Node service for both the website and the API. Set the service root to `living-canvas`, install with the lockfile including build dependencies, run `npm run build:classroom` and start with `npm run start:classroom`. The connected website is built into `apps/api/site`. The Fastify server serves these assets and the same-origin API. Set the health check to `/health`. Locally, these commands serve [port 4190](http://127.0.0.1:4190/teach/) in sample mode without a database. For a hosted service set `HOST=0.0.0.0`, let the host supply `PORT`, and set `ATLAS_ORIGIN` to the exact public HTTPS origin with no trailing slash. Keep the previous build and a database backup for rollback.

### Docker and Render

The default container runs the visitor classroom with its existing guided lessons, class memory and optional Groq tutor. Each tab can connect its own ElevenLabs or Gnani key under Teacher voice. The server keeps these keys in process memory for up to one hour of inactivity. Reloading or changing instances requires reconnection. Use HTTPS and leave request bodies and voice headers out of proxy logs.

For a separately approved ChatGPT website, this same image can run the connected classroom. Complete the database, identity and teaching access steps below, set the exact HTTPS origin and set `ATLAS_WEB_MODE=connected` on the host. Verify the registered `/auth/callback`, sign-in, plan consent and model availability in staging. Connected mode uses the private account library and its encrypted provider connections. The visitor classroom has separate student records and quotas. Use the default `demo` mode to keep providing guest access at the original domain.

### Enable services independently

Copy [the example](../apps/api/.env.example) to `apps/api/.env` for a private local pilot or use server-side environment variables in the host. Keep actual values out of browser builds, logs and source control.

1. **Database.** Create a dedicated PostgreSQL database or a private Supabase project. Run [schema.sql](../apps/api/schema.sql) as the owner of the isolated atlas schema. Use its trusted server role for `DATABASE_URL` over a verified TLS connection. Do not expose the atlas schema to the client Data API. The server checks the session owner on protected requests. RLS has no anonymous access policies. Set `ATLAS_ENCRYPTION_KEY` to 32 cryptographically random bytes encoded as base64. Back up this key separately. Losing it makes encrypted data unreadable.
2. **Files.** Create a private Supabase bucket named `atlas-materials`. Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` only in the server. The backend encrypts file payloads before storing them. File attachment is disabled for signed-in accounts without the private bucket.
3. **Hosted identity.** Obtain [website sign-in access](https://developers.openai.com/siwc/website) for the registered site. Register the exact callback `https://your-domain/auth/callback` separately for each environment. Set `OPENAI_CLIENT_ID` and the client authentication method and secret issued for that registration. The adapter uses discovery, authorization code, PKCE, state, nonce and a verified ID token. A successful sign-in opens a private account with sample lessons.
4. **Teaching access.** The app asks separately for permission to use an eligible ChatGPT plan. Leave `ATLAS_PLAN_SCOPES`, `ATLAS_RESPONSES_URL` and the model list disabled until your hosted integration has been approved. Match the issued scopes, model IDs, supported inputs and endpoint to the provider's contract. The current adapter accepts the public Responses endpoint `https://api.openai.com/v1/responses` with streaming and store disabled. Set `ATLAS_MODELS` to an array of approved entries in the shape `[{"id":"verified-model-id","image":true}]`. This string is an example of the format. No inference key or desktop session is used. The agreement and granted scope must permit the requested call. Confirm [usage and eligibility](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites) with approved test accounts before release. The adapter may require updates to match the issued partner contract.
5. **Voice.** Captions are the default. Atlas-funded Gnani speech requires both `GNANI_API_KEY` and a positive `ATLAS_VOICE_DAILY_CHARACTERS`. The shared allowance counts characters reserved per UTC day, including failed upstream requests. Signed-in users may optionally save a Gnani or ElevenLabs key after acknowledging provider costs. Personal connections and hosted voice are separate choices. No other payer takes over when a request fails.
6. **Before a public pilot.** Verify sign-in, student eligibility, data consent and retention, grant denial, expiry, quota recovery, model access, voice pricing, file deletion and restore using authorized test accounts. Review privacy requirements for the intended learners. Test the hosting provider's proxy, rate limits, backups and rollback. No cloud resources, live service verification or production capacity are included in this local implementation.

## Verification

```sh
npm run typecheck
npm run test:unit
npm run test:classroom-api
npm run build:site
npm run test:e2e:site
npm run build:classroom
```

The browser suite uses Playwright Chromium. Install it with `npx playwright install chromium` if needed, or point `ATLAS_CHROMIUM` to an installed compatible browser. The API suite runs PostgreSQL in-process using PGlite, synthetic identities and local provider fixtures. It tests grant separation, revocation, encryption, concurrent save conflicts, private file removal, model validation and voice limits. These tests make no paid calls.
