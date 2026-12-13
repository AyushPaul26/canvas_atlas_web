# Canvas Atlas live classroom pilot

The original landing page leads to the same classroom shell. Build and launch from the living-canvas folder with Node 24 and the workspace dependencies installed.

```powershell
npm run build:classroom
npm run start:personal -- 4189
```

Open [the personal classroom](http://127.0.0.1:4189/teach/). Run the start command only when the port is free. Use the same browser profile and port when returning to a saved lesson. Browser storage is origin-specific. Signing in uses a separate local library for that account.

## Try a guided lesson

Open [the learning workspace](http://127.0.0.1:4189/teach/#home) as a guest. Type “We learned square roots today”, choose **Create roadmap**, then **Start teaching**. The explicit **Try adaptive practice** button also works on the public sample build. Other prepared lessons and old saves still use the original player.

1. Enter “18”. Atlas asks about the method. Enter “36 ÷ 2 = 18”. Look for two rows of 18.
2. Try three rows of 12. Type a draft, select an edge and ask “Why not two rows?” through **Quick Ask**. Return to your draft. Your arrangement and writing should remain.
3. Try six rows of six. Submit “6 because 6 × 6 = 36”. On the next goal try “7 m by 7 m makes 49 m²”. Save on this device, reload and start another square roots roadmap. Independent transfer moves estimation to the start.
4. Try 64 or 81 tiles, equations, a quadratic graph or Earth. In **Know your universe**, switch views or rotate Earth before making a roadmap. The model uses simplified sizes and speeds.

Guided practice uses local rules for supported activities and English answer patterns. It can ask for a clearer method when it does not recognize a valid explanation. It cannot answer arbitrary questions.

## Use the connected teacher

Choose **Continue with ChatGPT** and approve plan use with an eligible account. Select **Teaching model** under the topic box, on the roadmap, in Settings or in the Atlas panel. Refresh the list with the circular arrow. Canvas Atlas shows the models available to this connection in the order supplied by [OpenAI](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference). Hosted installations also apply the operator’s configured model list. If the connection offers only one model, the picker says so. Models marked **Vision** accept handwriting.

**Create roadmap** asks for goals. **Start teaching** requests the first explanation. Use **Quick Ask** to interrupt, **Back to my work** to restore the original board and draft, and **Keep teaching** or **Continue from my question** for a new explanation. Selecting a model affects the next request. Check the last turn under the selector to see the model reported by the provider. When the provider omits the model ID, Atlas only shows the requested ID.

Roadmaps, handwriting recognition, teaching turns and follow-ups can each use your ChatGPT allowance. Changing the model, editing a draft and resuming the current explanation do not request another teaching turn. Review file sharing before planning.

The activity strip reports microphone, request, drawing and speech events. Atlas validates the response for one turn before drawing it. It can draw selectable shapes, arrows, labels and paths as it explains, or change a supported interactive board. It waits for your response at each check. The personal microphone starts only when you press **Speak**.

- **Speak** records up to 20 seconds. Click again to stop, or focus the button and hold Space. Check and edit the transcript before submitting, or enable **Auto-send** to send the transcript after a pause or Stop. Use **Cancel recording** to discard the current recording. **Type** returns focus to the text box. The personal Windows installation needs the verified English Whisper runtime and model from the desktop installation. The companion uses a temporary WAV file during recognition and attempts to remove it immediately afterwards. No microphone input is sent to a cloud transcription service.
- **Draw** and **Select handwriting** let the learner choose a crop. Use **Read selection** to preview it. A vision-capable model reads only after confirmation to send. Resolve any uncertain symbols before using the draft. The photo tool follows the same review step. Without model access the learner can type the working.
- Voice choices depend on installed assets and settings. Heart and Michael use the local Kokoro engine. Gnani and ElevenLabs require their own configured credentials and may incur separate charges.
- **Save progress** opts into local browser storage. The hosted service uses the configured private repository. **PDF notes** uses browser printing. Review the included work and optional handwriting before printing. The one-minute recap is silent.

## Pilot boundaries

This is a local pilot. Real account eligibility, model quality and provider billing must be verified with an authorized learner before rollout. The test suite uses controlled upstream responses. The drawing vocabulary includes supported simulations, tiles, equations, plots, labelled diagrams and bounded vector sketches. It does not generate arbitrary 3D assets.

The service accepts validated turns through the existing authenticated AI route. A finite event stream can replay a specific completed command after a lost response on servers advertising event replay. The in-memory retry window is 20 entries per lesson for up to 30 minutes of inactivity. A server restart clears this window. Saved lesson histories retain the most recent 100 turns and the library holds up to 40 lessons. A durable multi-server event store, production hosting, expanded curriculum mapping, hosted recognition and narrated exports remain follow-up work.

## Verification

```powershell
node --test apps/api/test/*.test.ts
node node_modules/vitest/vitest.mjs run tests/unit
node node_modules/typescript/bin/tsc --noEmit
npm run build:site
node node_modules/@playwright/test/cli.js test --config playwright.site.config.ts classroom.spec.ts live-teacher.spec.ts connected-teacher.spec.ts
```

Before publishing, review untracked application files, excluded private data and the existing working tree. Keep local registrations, voice models, generated site output and browser test artifacts out of source control.
