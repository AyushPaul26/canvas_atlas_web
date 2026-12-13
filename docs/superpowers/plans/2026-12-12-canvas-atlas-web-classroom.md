# Canvas Atlas Web

**Design and implementation plan · Edition 03 · 12 December 2026**

This plan continues the [landing page and orbit lesson](2026-12-11-canvas-atlas-web-frontend.md). All paths and commands are relative to the living-canvas project root. The first release changes the Start learning destination and keeps the orbit sample public.

Start with a ₹0 interactive sample on a Railway Website. It uses a prepared square-roots roadmap, local drawing, optional on-device speech, captions and an independent check. No account, API key or paid domain is needed for this release.

Personalized AI, new photo analysis, private uploads, cross-device progress and hosted speech come later. They depend on service access, consent and usage limits. We intend to use each learner’s eligible ChatGPT plan for generation. Hosting and voice have separate budgets.

This is a proposal. The current site has a landing page and an orbit sample. The 36-tile study is a separate demonstration. The account, live lesson and upload screens show the intended design.

**First release**  Start learning → Sample lesson → Edit prepared roadmap → Start teaching → Ask, try and explain → Print or save locally.

**Approved classroom**  Start learning → Continue with ChatGPT → Authorize eligible plan usage → Enter a topic or upload a source → Create roadmap → Start teaching → Quick Ask → Save and resume.

The illustrated edition includes 15 screen designs and a standalone 36-tile study. This checklist is self-contained.

## First implementation checklist

Begin in living-canvas. Keep the public sample on the included Railway address. Launch a separate connected site only when access and privacy checks pass.

- [ ] **Route the first lesson**  Add apps/web/teach/index.html and its Vite entry. Keep apps/web/learn/orbits/index.html public. Make Start learning open /teach/ in the sample release. Test direct URLs and refresh.
- [ ] **Author one complete lesson**  Add a versioned lesson under apps/web/src/lesson. Prepare the 25-tile drawing, 36-tile retry, fixed help prompts and independent 49 m² problem. Use the existing scene timeline.
- [ ] **Add recovery and replay**  Support keyboard and touch controls, captions, optional local voice, print view, opt-in save and Clear progress. Run without browser storage and verify the lesson still finishes.
- [ ] **Test without paid services**  Run npm run typecheck, npm run test:unit, npm run build:site and npm run test:e2e:site from living-canvas. Add a Playwright test in tests/web-e2e that blocks off-origin requests and checks the sample makes no /api or /auth calls.
- [ ] **Rehearse publishing**  Check apps/web/out for secrets and private files. Set it as the Railway Website output with no start command. Check the included HTTPS URL at phone and laptop widths. Practice restoring the prior static version.
- [ ] **Prepare the OpenAI application**  Prepare the hosted OpenAI request, callback plan and consent screens. Keep the sample independent of any approval date. Test real accounts and provided keys only in an authorized environment.

## Release overview

- **Teach a complete sample** Use a prepared square-roots lesson. Draw 25 tiles, explore a mistake with 36 and ask for the side of a 49 m² garden.
- **Keep it on the device** Run the board, captions and answer checks in the browser. Offer a local voice when available. Save only if the learner asks.
- **Add accounts in a private pilot** Test the server with invented records. Request hosted ChatGPT access in parallel. Enable real sign-in only after approval.
- **Measure before paying** Track server usage, database size, stored files and voice minutes separately. Pause optional work before reaching a limit.

## Hosting and data flow

- **Learner’s browser**  Ink, equations and 3D run here. The sample needs only local state after loading.
- **Public lesson**  A Railway Website serves the prepared lesson. No API call, account or remote voice is needed.
- **Connected classroom**  One Railway service runs Fastify. It serves the connected interface, /auth and /api on one origin.
- **Supabase**  PostgreSQL holds progress. Private buckets hold files. Check ownership before access.
- **OpenAI**  Verify sign-in. Send eligible requests only after separate plan consent.
- **Gnani or another voice**  Receive the narration phrase only. Return audio or use captions on failure.

The sample runs independently of the student database. Keep a public link to the sample for use during outages.

[Railway · Websites](https://docs.railway.com/websites) · [Railway · Free](https://docs.railway.com/pricing/free-plan) · [Supabase · Private files](https://supabase.com/docs/guides/storage/buckets/fundamentals) · [Hosted access](https://developers.openai.com/siwc/token-sharing-open-source) · [Gnani · Streaming](https://docs.gnani.ai/api/TTS/tts-sse)

## Pilot budget

| Component | Platform | Free allowance | Operating rule |
|---|---|---|---|
| Public site | Railway Website | ₹0 | Use the included HTTPS address. Publish only the built site. The sample needs no server process. |
| Pilot server | Railway Free | $5 monthly credit | Compute and transfer share this credit. Expect idle sleep. The service stops when the credit runs out. |
| Student records | Supabase Free | 500 MB database | Use a test project with invented records first. A free project can pause after one inactive week. |
| Private files | Supabase Free | 1 GB of files | Track 5 GB egress and 5 GB cached egress separately. Use small test files and limit downloads. |
| AI lessons | ChatGPT plan | Conditional | Hosted access, eligible usage and consent are required. Prepared lessons make no model calls. |
| Teacher voice | Gnani | 500 starter minutes | Verify introductory API terms before use. Keep local speech or captions as the default for the sample. |
| Domain and CDN | Railway address | ₹0 | Use the included address. A branded domain adds registration and renewal costs. Cloudflare is optional. |

Reviewed 12 December 2026. Confirm free limits and eligibility again before launch. Taxes and usage beyond paid plans are extra.

[Railway · Free](https://docs.railway.com/pricing/free-plan) · [Railway · Websites](https://docs.railway.com/websites) · [Supabase · Pricing](https://supabase.com/pricing) · [Plan eligibility](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites) · [Gnani · Trial](https://www.gnani.ai/text-to-speech) · [Cloudflare · Domains](https://www.cloudflare.com/domains/)

## Implementation plan

### 1. Five phases with a test for each release

Build the public sample first. Apply for hosted access in parallel. If approval takes longer, continue testing the sample and the private backend with invented records.

- [ ] **1   Public sample**  Build /teach/ as an account-free sample. Keep the orbit lesson. A learner must complete 25 → 36 → 49, replay, clear progress and print notes with the backend unavailable. Confirm zero calls to AI, cloud storage and hosted voice services.

- [ ] **2   Private pilot**  Add a Fastify service and a Supabase test project. Use two synthetic accounts in isolated tests. Prove isolation, saves, restores, deletion and quota recovery. Public builds must exclude test logins and credentials.

- [ ] **3   Live teaching**  After approvals, connect real sign-in and separate plan consent. Add valid model choices, syllabus uploads, generated roadmaps and Quick Ask. Test a misread symbol and a revoked grant. Keep the student’s work and avoid any automatic change of payer.

- [ ] **4   Voice and 3D**  Add optional Gnani narration and supported personal voice connections. Start with one Earth experiment. Verify speech fallback, camera takeover and preserved time across views. Pilot with eligible learners after privacy review.

- [ ] **5   Revision and scale**  Add synchronized notes and optional recap videos. Start a separate worker only when the workload and budget justify it. Measure use per completed lesson. Test a failed export, restore and rollback before opening access more widely.

> Pilot test    •    Ask a learner to explain why the garden side is 7 m without a hint, then reopen their result.

[OpenAI · Interest form](https://openai.com/form/sign-in-with-chatgpt-interest/) · [Railway · Free](https://docs.railway.com/pricing/free-plan) · [Supabase · Pricing](https://supabase.com/pricing)

### 2. Build a lesson that works for ₹0

Students can move tiles, draw and answer questions in a prepared lesson. Save progress on this device. Live AI, automatic handwriting reading and cross-device saving come later.

- [ ] **1   Add the routes**  Keep /learn/orbits/ public. Add a classroom entry to apps/web/vite.config.ts and link Start learning in apps/web/index.html to /teach/. Provide a prepared topic and a visible Sample lesson label. Keep the astronaut and Earth unchanged.

- [ ] **2   Write the lesson**  Add a versioned fixture for 25, 36 and 49. Validate through packages/protocol. Offer an editable roadmap, diagrams and fixed Quick Ask choices. Use a prepared handwriting sample. Exclude sign-in, uploads, live grading and provider calls from this build.

- [ ] **3   Check reasoning**  Reveal 5 × 5, invite a prediction, then try 2 × 18, 3 × 12 and 6 × 6. Keep the division visible. Accept 7 m for the garden and check the reason using a choice such as 7 × 7 = 49. Record any hint separately. Free-form answers remain ungraded.

- [ ] **4   Save by choice**  Add an opt-in IndexedDB checkpoint with lesson version, last step and answers. Offer Clear progress. If storage fails or the student uses a shared device, continue in memory. Make printable notes from completed steps in the browser.

- [ ] **5   Ship the sample**  From living-canvas, run npm run typecheck, npm run test:unit, npm run build:site and npm run test:e2e:site. Publish apps/web/out as a Railway Website with no start command. Test /, /learn/orbits/ and /teach/ on refresh. Keep the prior release for rollback.

> Release check    •    Disable the API, block third-party requests and reload the site. Finish the lesson on a phone.

[Railway · Websites](https://docs.railway.com/websites) · [MDN · IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) · [MDN · Device voices](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService)

### 3. Turn a new question into a live lesson

In the hosted version, a student starts with one question. Atlas proposes a level and roadmap. Learners can stop the explanation at the exact point where they become confused.

**01   Entry**  After approval, link Start learning to the connected site. Open /sign-in or resume a verified session at /teach/. Keep Try a sample lesson available. Preserve drafts through sign-in and check plan permission before generating anything.

**02   Lesson brief**  In the Start teaching workspace, ask “What did you learn today?” Accept a topic, a question, a PDF or a photo. Offer a syllabus and level without forcing a profile survey. If the goal is ambiguous, ask one short question.

**03   Create roadmap**  At /roadmaps/:id, propose 3–5 editable questions. Give each a visual preview, approximate time, source and check. Explain the starting point. Keep uploads and the draft when editing or retrying. Require review before teaching.

**04   Start teaching**  Start teaching opens /lessons/:id at the first confirmed step. Combine a drawing with a short explanation. Keep pause, speed, Quick Ask and Explain it another way nearby. Check understanding before moving on.

**05   Return**  My lessons restores the last board or opens notes. A lesson that began in Know Your Universe keeps the selected object, question and source. Use the previous result and any helpful representation to suggest the next lesson.

> A first-time student can begin with “Why does √25 equal 5?” and complete a lesson without uploading a syllabus.

### 4. From the spacewalk to the board

The opening can be cinematic. The teaching surface needs a stable reference point, a readable diagram and a clear way to pause.

**Type and layout**  Use the existing orbit mark, wide chapter headings, DM Sans copy, Bricolage Grotesque section titles and Consolas labels. Set a 12-column desktop grid, 5–7% outer margins and 8 px spacing. Use four columns on small screens.

**Colour and motion**  Keep the red and blue edges on large titles. Use blue for selections, amber for the current idea and mint for a confirmed result. Always pair colour with a label or shape. Board and Paper share object positions and cue order.

**Transition**  Keep the astronaut at sign-in, lower the Earth horizon behind the prompt and fade to the board. Aim for 180–280 ms control changes. Stop decorative motion during reading, writing and questions. Reduced motion shows complete static poses.

**Board and mobile**  Use a dark dotted work area, a tool strip on the left and playback underneath. A 420–460 px Quick Ask panel opens beside the selected object on wide screens. On phones use a bottom sheet, reframe the selection and keep the keyboard clear.

**Interaction states**  Use visible focus, named controls and touch targets of at least 44 px. Provide keyboard navigation, transcript, selectable math and a text list for the graph. Announce loading and errors. Retain the draft on cancellation, retry or offline recovery.

> At 390 px the selection, explanation and primary action must all remain reachable, including with the keyboard open.

### 5. Run the pilot on one application server

Keep the public sample available independently. When the pilot is ready, a separate Railway service can serve the connected app and its API under one HTTPS address.

**Repository**  Use Node.js 24.11.1 or later. Keep npm run build:site for the Vite site. Register apps/api as a workspace and add dedicated scripts for the hosted build and start. Exclude Electron, desktop credentials, test uploads and the private folder from the deployment.

**Service boundary**  Use Fastify, TypeScript and Zod. Bind to the platform port. Serve the connected Vite build, /auth, /api and a minimal /health endpoint. Route classroom deep links explicitly. Send private, no-store headers for all authenticated and generated responses.

**Shared packages**  Reuse packages/protocol for schemas, teacher for planning, scene for cues, simulation for state and voice for contracts. Replace Electron IPC and file paths with authenticated requests. Load Konva, Rough.js, KaTeX and Three.js only as needed.

**Background work**  Start with small bounded requests and browser printing. Avoid a polling worker or an open database connection that keeps the free service awake. Later add apps/worker and a Postgres job queue for long extraction and recap exports, with deduplication and retry limits.

**Provisioning**  Keep the sample independent of container routing. Select a Supabase region before creating the pilot. Railway Free has no region choice. If location is mandatory, verify both hosts and external processors before real uploads. Consider Singapore for co-location on an eligible tier.

> A direct link to a saved lesson works in a clean browser after sign-in. A stopped server must leave the public sample reachable.

[Railway · Monorepos](https://docs.railway.com/deployments/monorepo) · [Railway · Websites](https://docs.railway.com/websites) · [Railway · Free](https://docs.railway.com/pricing/free-plan) · [Supabase · Regions](https://supabase.com/docs/guides/platform/regions) · [Railway · Regions](https://docs.railway.com/deployments/regions)

### 6. Identity and permission to use a plan

Apply for website sign-in and hosted ChatGPT plan usage. OpenAI limits access to selected partners. The desktop connection provides neither permission for the hosted service.

**Approval**  Submit the OpenAI interest form for website sign-in and hosted ChatGPT plan usage. Register exact HTTPS callbacks for separate test and public clients when enabled. Test with permitted accounts, complete review and publish the approved client.

**Identity**  Use OpenID Connect with authorization code, PKCE, state and nonce. Verify the callback and ID token. Bind issuer, client ID and subject to an Atlas account. Issue a Secure, HttpOnly, SameSite=Lax cookie for a revocable Atlas session.

**Model permission**  Verify the plan grant and its scope separately before inference. Record consent and expiry. Eligible requests can use the learner’s allowance or permitted credits. Keep the design free of an Atlas-funded generation key. Never import a desktop token.

**Recovery**  Show Using ChatGPT plan and Manage usage next to generation. Confirm first use once. On decline or expiry, preserve saved work and offer the sample. On a limit, stop new calls and make Manage usage the primary action. Revoke the local session on logout.

**Student access**  Check eligibility at launch. A free ChatGPT account does not fund commercial app usage under current rules. Apply age and guardian requirements. Keep the sample open without login. Never request passwords or import private conversations.

> Verify both hosted permissions with an eligible test account before enabling live AI for the public.

[OpenAI · Interest form](https://openai.com/form/sign-in-with-chatgpt-interest/) · [Website sign-in](https://developers.openai.com/siwc/website) · [Client approval](https://developers.openai.com/siwc/request-client-id) · [Hosted access](https://developers.openai.com/siwc/token-sharing-open-source) · [Plan eligibility](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites) · [OpenAI · Students](https://help.openai.com/en/articles/8313401-is-chatgpt-safe-for-all-ages)

### 7. Show only models the student can use

Settings → AI & Models shows connection status, current payer and allowed choices. Auto, Quick Ask and Deep explanation are teaching preferences. A model name appears only after verification.

**Check capabilities**  Create a server-side catalogue from the hosted agreement and tested capabilities. Check text, streaming, image inputs and structured replies separately. Do not copy the desktop model list. A successful sign-in supplies identity only.

**Choose a model**  GET /api/capabilities returns permitted model IDs, supported inputs, voice options and a clear reason for disabled actions. Offer Auto by default. In manual mode validate the selected model on every request, including after a reconnect.

**Match the task**  Use a responsive option for short questions. Require verified image support to read a board crop and a validated response for a roadmap. If a feature is unavailable, accept typed work, retry later or return to the sample. Keep the draft.

**Control usage**  Store preferences separately from the encrypted grant. Show the actual selected model and payer. Offer explicit confirmation before a different provider or payment source can be used. Never fall back to a developer billing key.

**Handle interruption**  On denial, revocation, expiry or quota errors, stop live generation and retain the last accepted step. Let students read prior notes or replay permitted saved content. Restore the same check after reconnection and avoid duplicate requests.

> Test identity only, eligible access, no vision, unavailable model, expired grant and exhausted usage with separate fixtures.

[OpenAI · Availability](https://developers.openai.com/siwc/quickstart) · [Plan eligibility](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites) · [Usage interface](https://developers.openai.com/siwc/ui-ux-guidelines)

### 8. Separate learning records from files

The static sample uses only local progress. Enable Supabase for the connected pilot. Begin with synthetic students and private test materials. Review retention and data locations before real uploads.

**Accounts and syllabus**  Use PostgreSQL migrations for users, sessions and provider connections. Relate syllabus versions to concepts, prerequisite edges and page citations. Give every private record an owner. Preserve the exact material and syllabus versions behind each roadmap.

**Progress**  Store roadmaps, lessons, steps, board events, snapshots, questions and attempts. Enforce a unique session and event sequence. Save model and voice preferences separately. Save evidence of independent work separately from guided attempts.

**File flow**  Authorize a purpose and object path before upload. Validate file size and type, isolate extraction and use private buckets for materials, narration and exports. Record owner, hash and retention date in PostgreSQL. Issue expiring links after checking access.

**Isolation**  Use a restricted database role and row policies for user-scoped access. Bind the verified Atlas account to each transaction. Server keys can bypass row policies. Require an owner check for every signed link, privileged operation, stream and job.

**Recovery**  Back up database rows and file objects separately. Test restoring a lesson with a source page and a diagram. On deletion, remove files, derived data and access links according to the retention policy. Preserve a deletion record for later restores.

> Use two accounts. Neither can fetch the other’s lesson, change an owner ID, subscribe to its live events or sign a file link.

[Supabase · Private files](https://supabase.com/docs/guides/storage/buckets/fundamentals) · [Supabase · Row security](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Supabase · Server keys](https://supabase.com/docs/guides/api/api-keys) · [Supabase · Backups](https://supabase.com/docs/guides/platform/backups)

### 9. Protect credentials on the server

A public sample build needs no credentials. In the connected pilot, the server owns application secrets and student authorization. The browser receives only the information needed for the current task.

**Development**  Use an ignored backend .env for local work and a committed .env.example with names only. Separate DATABASE_URL, SESSION_SECRET and storage credentials. Never place private values in VITE_ variables, public assets, test fixtures, logs or the lesson plan.

**Deployment**  Use Railway sealed variables on the service that needs them. Set OPENAI_CLIENT_ID and the registered callback URL. Add OPENAI_CLIENT_SECRET only for a confidential client. Configure GNANI_API_KEY only when Atlas-funded narration is enabled.

**Individual connections**  Protect each grant or personal key in a server-only store such as Supabase Vault. Restrict the decrypted view and functions to the backend roles that need them. Keep only the secret reference, provider, status and a masked identifier in account settings.

**Connect and disconnect**  Provide Add, Test, Replace and Remove. Use HTTPS, a short test phrase and a clear account label before a billable preview. Clear the form immediately. Never return saved secrets to the browser. On disconnect, cancel jobs and remove the stored key.

**Release tests**  Separate test and production credentials. Protect write requests against forgery. Redact prompts and tokens in error reports. Scan the static build, browser storage and logs. Rotate a test secret and confirm the old value stops working.

> A student can reconnect a voice account without revealing the prior key. A static build must pass with all secrets absent.

[Railway · Sealed variables](https://docs.railway.com/variables) · [Vite · Environment](https://vite.dev/guide/env-and-mode) · [Supabase · Vault](https://supabase.com/docs/guides/database/vault) · [Supabase · Server keys](https://supabase.com/docs/guides/api/api-keys) · [Website sign-in](https://developers.openai.com/siwc/website)

### 10. Give students a voice choice and a fallback

Settings → Teacher voice shows the provider, model, compatible voices, language, pace, a short preview and who pays. Captions remain available in every mode.

**Device first**  Start with captions and manual stepping. Offer speech synthesis when an installed voice reports localService. If no suitable on-device voice exists, keep captions. Do not send private text to a remote browser voice without clear permission.

**Gnani**  Reuse packages/protocol/src/gnani-speech.ts. Refresh supported model, voice and language combinations from the current catalogue. Test Timbre v3.0 with Shivani in Hindi. Start with short WAV clips and validate streaming separately.

**Connection choices**  Offer a capped Atlas allowance only when funded. Let a learner connect a supported Gnani or ElevenLabs key after eligibility and usage-rights checks. Name the account charged for each preview. Never share a personal key with other students.

**Additional providers**  Define a provider adapter for voice discovery, validation, preview, synthesis and cancellation. Register each integration with an approved HTTPS destination. Add custom providers through reviewed adapters. Do not execute uploaded model code or accept arbitrary server URLs.

**Failure handling**  Send only the phrase to speak. Cancel on interruption and pause for questions. On a rejected key, quota limit or failed stream, preserve the text and board. Offer local speech or captions. Require explicit action before charging a different account.

> Run the same step with no key, a supported voice, an invalid pair, a revoked key and zero balance. The lesson always continues.

[MDN · Device voices](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService) · [Gnani · Voices](https://docs.gnani.ai/api/TTS/available-voices) · [Gnani · REST](https://docs.gnani.ai/api/TTS/tts-inference) · [Gnani · Streaming](https://docs.gnani.ai/api/TTS/tts-sse) · [ElevenLabs · Plans](https://elevenlabs.io/pricing)

### 11. Build a roadmap from the student’s work

For the connected classroom, use the syllabus, question and prior reasoning to choose an example. Record why it fits. During the free sample, use a prepared outline and a local choice of starting point.

**1   Read sources**  POST /api/materials accepts pasted text or a validated upload. Extract text and page references from readable PDFs. Use supported vision for scans or cropped photos. Show the transcription, let the student correct it, and keep a photo scoped to the current question by default.

**2   Review connections**  Propose a syllabus outline with units, objectives, concept IDs, prerequisite edges and source references. Show edits before saving a version. Reject duplicate edges and cycles. Support a text outline alongside the graph. A source link must open the original page.

**3   Find a starting point**  Match the query to the reviewed outline and recent evidence for this learner. If two topics fit, ask which one. Without a syllabus, ask for level only when it changes the explanation. Without prior work, use a brief prediction or the student’s own starting claim.

**4   Plan the lesson**  POST /api/roadmaps takes the topic, material IDs, syllabus version and any exploration state. Check permissions, request a structured plan and validate steps, prerequisites, sources and supported visuals. Save edits as a new version before starting a session.

**5   Update tomorrow**  Save the view that helped, the student’s reasoning, hints and fresh attempts. After guided work, offer an unaided check. If the student explains √49 independently, try estimating √50. A page view alone cannot establish understanding.

> Two learners who enter the same topic should get different starting points when their earlier answers justify it.

### 12. Choose the visual before drawing

The visual director is a planning step within the tutor. It matches the learning goal to a supported drawing, experiment or 3D scene. The browser owns the animation.

**Plan**  Extend packages/teacher/src/story-planner.ts and visual-instructions.ts. For each short explanation, specify a question, intended insight, focus object, spoken cue, action, check and fallback. Reuse the preceding scene when possible.

**Choose a view**  Prefer a grid for area, a plot for a changing function and a cutaway for a hidden structure. Select from a tested catalogue using the learning goal, device support and learner preference. Offer a short alternative if the first view fails.

**Validate**  Extend the versioned contracts in packages/protocol/src/visual-story.ts and visuals.ts. Validate shot links, object IDs, claims, timing and source references with Zod. Reject unknown actions and model-generated scripts. Retry once, then fall back to text and a diagram.

**Prepare the shot**  Compile through packages/scene/src/story/compiler.ts. Resolve each focus ID to real objects. Fit the swept bounds and label boxes in the viewport. Keep an accessible ending pose. Preview a start, transition and final frame for new templates.

**Change the explanation**  Explain it another way offers a drawing, practical example, equation or experiment when supported. Carry over the same quantities, objective and pending check. Keep the choice reversible and never count a change of view as an answer.

> A request to “show me the maths” must preserve the diagram’s values and return to the same question.

### 13. Match each cue to what students hear

The current scheduler anchors cues to the start, end or fraction of a speech segment. Improve precision where the timing of an individual phrase changes the meaning.

**Start and stream**  POST /api/lessons pins a reviewed plan version. GET /api/lessons/:id/events streams numbered events. Use turn and request IDs to ignore duplicate or obsolete replies. Buffer one step ahead and cancel unused audio when a learner interrupts.

**Speak naturally**  For enabled Gnani sessions, send approved phrases through the backend with separate voice credentials and costs. Speak “square root of thirty-six” and write √36. Test timing support by voice and language. Give the sample equivalent caption steps.

**Resolve timing**  Extend packages/scene/src/visual-schedule.ts. Prefer verified speech marks, then measured phrase clips. Use forced alignment for saved narration if needed. Flag estimates. If timing is uncertain, reveal the whole phrase and avoid word-level highlighting.

**Draw and pause**  Extend packages/scene/src/timeline.ts so stroke reveals, labels and emphasis derive from the playback position. Keep maths selectable beneath the pen effect. Stop at questions, even after a seek. Provide captions and manual stepping when audio fails.

**Adjust the pace**  Use the same clock for audio, captions and visual cues. After repeated pauses offer a slower replay or smaller steps. Let the learner choose. Recalculate timing after any narration change. Pause background animation while a student writes.

> Test at 0.75×, 1× and 1.5×. Replaying a step must restore its drawing once, with no doubled voice or annotations.

[Gnani · Speech synthesis](https://www.gnani.ai/text-to-speech-api) · [Gnani · Streaming](https://docs.gnani.ai/api/TTS/tts-sse) · [MDN · Device voices](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService)

### 14. Make the student’s reasoning visible

Quick Ask preserves the open problem. Animate my mistake is an optional explanation built from the confirmed work. The learner retains control over the original board.

**1   Freeze and select**  Save the step, active cue, audio offset, viewport, selected IDs, simulation tick, inputs and pending check. Accept a short typed question about an object, or let the learner circle ink and crop a homework photo.

**2   Read and confirm**  Preserve the original strokes on a separate layer. Send only the relevant crop to authorized vision after confirmation. Highlight an ambiguous sign or exponent and wait for an edit. Accept a typed transcription if vision is unavailable. Never grade an uncertain read.

**3   Diagnose**  POST /api/lessons/:id/questions includes the selected work, lesson step and relevant source. Check arithmetic deterministically when possible. Explain why 36 ÷ 2 = 18 is valid division but gives two rows of 18, leaving the square problem open.

**4   Animate a retry**  Show the original rectangle. Let the student rearrange all 36 tiles. A 3 × 12 choice prompts a side comparison. A 6 × 6 choice traces two equal edges. Save the animation as a temporary layer. Add it to the board only when the learner chooses.

**5   Return and assess**  Restore the open check. POST /api/lessons/:id/attempts records the reasoning and hint use once. Keep follow-up questions separate. Try a 49 m² garden without hints before recommending the next objective.

> The original calculation stays visible. A guided solution and an independent answer must remain distinct records.

### 15. Use camera movement to answer a question

A useful camera move reveals scale, a hidden part or a changing relationship. Each supported scene needs a student control, a prediction and an equivalent diagram.

**Earth first**  Start from the orbit demo’s shared phase. Add independent spin and revolution, with a clear simulation rate and simplified scale. Keep selected object, time, view and source when switching between diagram and 3D. Quick Ask freezes both clocks.

**From whole to part**  Use stable object IDs and parent links for a plant, leaf, cell and chloroplast. Show a small outline of the parent and a way back. Load a cutaway only when it clarifies structure. Label illustrative enlargements and cite any measured scale.

**Camera control**  Choose one move at a time. Frame, follow or move closer to the named object. Stop when a student drags, zooms, selects or writes. Restore teacher control on request. Keep the target visible when the question panel opens.

**Accurate experiments**  Let model state drive the plot, numbers and moving parts. For two meshed gears, show the tooth counts and opposite directions together. Validate the ratio as speed changes. Use JSXGraph or Matter.js only where the lesson benefits from that model.

**Rendering choices**  Start with Three.js and existing orbital assets. Use Blender for selected reusable models. Keep motion in the shared timeline. Use GSAP only as a seekable presentation layer if needed. Serve a labelled 2D view if WebGL fails.

> Pause, change the view and ask a question. The object, values and simulation time must agree in both representations.

[NASA · Earth facts](https://science.nasa.gov/earth/facts/)

### 16. Let the next lesson build on this one

Keep the explanation that worked, the student’s own work and the evidence of understanding together. The same saved steps can support a replay, printable notes or an optional video.

**Save and restore**  For hosted accounts, store versioned events and periodic snapshots. Include board objects, separate ink layers, chosen representation, pending question, narration offset, sources and model state. Restore from the last snapshot and apply later events exactly once.

**Choose a starting point**  Record whether an example was viewed, attempted, solved with assistance or explained independently. Let students revisit or change a helpful visual. A preference for tiles can guide the next example without fixing a permanent learning style.

**Generate notes**  In the sample, generate a browser print view with one source-linked worked example, corrected reasoning and a next question. For the connected lesson, add private PDF export using saved events. Include learner handwriting only by choice.

**Create an optional recap**  Offer a 60-second recap on request. Use 5 seconds for the question, 30 for the key change, 15 for the correction and 10 for a new check. Render saved events in a worker. Compare HyperFrames and Remotion on one sample. Check exports with FFmpeg.

**Control cost and privacy**  Reuse approved audio when possible. Regenerate only changed segments. Show what the export contains and keep it private. Allow cancel, retry and delete. Export jobs must respect source removal and revoked access. Never publish a student’s work automatically.

> After reload, replay and PDF notes must match the taught steps. An export failure must never interrupt a live lesson.

### 17. Test learning and motion together

Treat the checks below as proposed release criteria. The 36-tile example is an isolated visual study. It does not test production voice, student accounts, vision or model generation.

**Visual correctness**  Use Vitest to check the plan, actions and sampled animation frames. Assert 36 unique tiles, no overlaps at rest, correct labels and an accurate final pose. Check camera bounds, clipped terms, stroke order and readability on every transition.

**Timing and recovery**  Use known speech fixtures at 0.75×, 1× and 1.5×. Compare audio and highlight onsets. Target a 95th percentile gap of at most 150 ms for verified cues. Test seek, replay, a late response, a dropped connection and a usage limit while speaking.

**Web and mobile**  Use Playwright at 390 px, tablet and laptop widths. Verify keyboard use, captions, 44 px touch targets, object selection behind Quick Ask, reduced motion and a WebGL failure. Inspect frames at the beginning, middle and end of each new scene.

**Learning evidence**  Measure success on a fresh problem, assisted versus independent solutions, correction of a misread symbol and return to the paused step. Review difficult examples with a teacher. A completed replay does not count as demonstrated understanding.

**Privacy and reliability**  Disable all paid adapters and stop the pilot API. Finish the sample without network calls beyond its static assets. Test storage denial, two-user isolation, consent refusal, quota exhaustion, token expiry, deletion and a failed video job. Avoid logging private content.

> Pilot decision    •    Compare the animated explanation with a still version on the same fresh problem before expanding.

### 18. Protect student work and original assets

The classroom is a proposal. Live AI requests, learner accounts, storage and voice still require implementation, testing and provider setup. No access request has been submitted.

**Eligibility**  Check local age, guardian and school rules. ChatGPT requires age 13 or the higher local minimum, plus guardian permission under 18. Adults must handle ChatGPT interactions for younger learners. Keep the sample accessible without sign-in.

**Data controls**  Use short-lived file links, file and size checks, isolated extraction and per-learner access. Treat uploaded text as source material. Set retention limits and support export, deletion and disconnect. Keep credentials, voice and private work out of analytics.

**Animation references**  The editorial references are Scale with Luv’s Faceless YouTube Studio with Claude, pp. 10–19 and 26, and the Lemo-Opuscar gallery by Lemomo (LemoLab). Write original teaching instructions and scenes for Canvas Atlas. No Claude installation is required for learners.

**Licensing decision**  Lemo-Opuscar separates MIT code from its CC BY-NC documentation and prompts. The extra permission for producing films has limits. Obtain permission before embedding those materials or adaptations in a commercial service. Check third-party assets individually.

**Art and data**  The screens reuse the project’s astronaut, orbit poster, fonts and Three.js Earth. The surface uses NASA Blue Marble. The Solar System Scope cloud map was converted to WebP and adjusted for contrast under CC BY 4.0. Earth measurements use NASA Earth Facts.

> Release review    •    Track the creator, licence, permitted use and changes for every imported asset and voice.

[OpenAI · Account terms](https://openai.com/policies/row-terms-of-use/) · [OpenAI · Students](https://help.openai.com/en/articles/8313401-is-chatgpt-safe-for-all-ages) · [Lemo-Opuscar · Licence](https://github.com/lemomo-ai/lemo-opuscar#licence) · [NASA · Earth facts](https://science.nasa.gov/earth/facts/) · [NASA · Blue Marble](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/) · [Solar System Scope · Clouds](https://www.solarsystemscope.com/textures/) · [Cloud licence · CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

### 19. Upgrade only at a measured limit

Assign one owner to review hosting, database, file transfer and voice usage weekly during the pilot. Set separate limits for each. The thresholds below are proposed operating choices.

**Monitor**  For the pilot, count completed lessons, time to first drawing, speech minutes, API failures, storage and traffic. Track operator costs separately from student-funded usage. Use manual feedback for the static sample. Keep raw learning content out of reports.

**Control spending**  At 70% of any limit, review the forecast. At 90%, pause optional work against that allowance. Reserve capacity to save progress and warn before a hard stop. Recheck balances before a job. Require budget approval before any paid upgrade or top-up.

**Server and storage**  If sleep interrupts lessons or a region must be selected, evaluate Railway Hobby at $5 a month where suitable. Consider Supabase Pro from $25 a month for storage, backups or availability. Upgrade each separately. Recheck terms before purchase.

**Production example**  Railway Pro at $20 plus Supabase Pro from $25 gives a $45 monthly starting estimate. Usage beyond allowances, voice, domain, taxes and additional compute are extra. A future Cloudflare setup may cache public assets. Bypass private pages, /auth and /api.

**Recover**  If a release fails, route new visitors to the static sample and disable affected integrations. Restore the previous compatible build. Check the last saved step, object links and account isolation before resuming. Do not replay provider charges during recovery.

> Launch decision    •    Keep the pilot capped until lesson completion, privacy tests, provider approvals and monthly spend are reviewed.

[Railway · Free](https://docs.railway.com/pricing/free-plan) · [Railway · Plans](https://docs.railway.com/pricing/plans) · [Supabase · Pricing](https://supabase.com/pricing) · [Cloudflare · Domains](https://www.cloudflare.com/domains/) · [Cloudflare · Cache](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/)

## Release status

Provider terms and pricing reviewed on 12 December 2026. Verify availability, credits, model access and school requirements again before using real student work.

## Screen walkthrough

These 15 designs illustrate the intended classroom. The first release uses a smaller guided sample.

- **Visual direction**  Edition 03 starts with a ₹0 sample lesson. Pages 2–15 show the full classroom design. Jump to page 16 for the release plan or page 22 for hosting.
- **Sign in**  Target design for approved sign-in. Until then, Start learning opens a labelled sample with no login. Keep the orbit lesson available separately.
- **First lesson**  The sample offers a prepared topic. With hosted access, accept a question, photo or syllabus. Only an eligible, authorized plan can power live generation.
- **Lesson brief**  A returning student can change the syllabus, attach a class photo or resume a lesson. Create roadmap sends only the selected context.
- **Review the plan**  In the demo, learners can rearrange prepared examples. The live tutor can generate and revise a source-linked roadmap from a new question.
- **Live teaching**  On “five tiles across”, trace the upper edge. On “five rows”, complete the grid. Pause before revealing the root. See page 19 for the cue sequence.
- **Read the work**  In the sample, learners confirm prepared handwriting. Live reading needs authorized image support. Preserve the original ink and confirm uncertain signs.
- **Try again**  Animate my mistake keeps the original calculation in view. Compare rectangles with a square using the same tiles. See the three arrangements on page 17.
- **Evidence and revision**  Keep worked examples, guided attempts and independent solutions separate. Generate notes from the taught steps. A short animated recap is planned for phase 5.
- **Syllabus review**  An optional branch from Start teaching. Review topics and prerequisite links against the uploaded page, then save and return to the same draft.
- **Explore first**  Starting from Earth passes the view, source and question into a roadmap. Preserve the chosen object across changes in scale. Measurements follow NASA Earth Facts.
- **Science experiment**  Stop the orbit and let Earth spin. Explain it another way switches between a diagram and 3D at the same instant. See the camera and state rules on page 20.
- **Return tomorrow**  Demo progress stays in this browser when enabled. The hosted classroom restores the board and open question across devices after sign-in.
- **Account states**  Keep identity separate from plan access. The sample remains available when permission is absent or a limit is reached. Never switch billing sources automatically.
- **Small screens**  On phones the controls move below the diagram. Quick Ask slides up as a sheet, with the selected line and current question kept in view.
## Illustrated teaching examples

### A student answers 18 for √36

Keep the learner’s division visible. Confirm that it correctly splits 36 into two groups. Ask what 18 measures in that picture.

- **Two rows of 18.** The 18 counts tiles along one edge. Point to the edge with only two tiles.
- **Three rows of 12.** Keep all the tiles. The edges still differ. Which arrangement could make them equal?
- **Six rows of six.** Count six across and six down. Both sides match, so 6 × 6 = 36 and √36 = 6.

Show a fresh problem without hints. A square garden covers 49 m². How long is one side? Explain why. Record the reasoning separately from the guided attempt.

### Board and Paper

Open the offline study included with the design kit. Try 2 × 18, 3 × 12 and 6 × 6. Switch between Board and Paper, then replay. The example uses fixed choices, with no microphone, handwriting recognition or live tutor. In the classroom, keep student ink, playback and selection when changing the surface.

### Draw to the spoken phrase

Use the 25-tile example before the 36-tile correction. The time ranges illustrate the sequence. Align production playback to measured speech.

| Moment | Narration | Canvas action |
|---|---|---|
| 0–2 s | “Count the tiles in the top row.” | Trace the five tiles together. Leave the rest of the grid faint. |
| 2–4 s | “Now count how many rows there are.” | Reveal each remaining row once, keeping the first edge in place. |
| PAUSE | “What is the length of one side?” | Stop the voice and the pen. Accept a tap, a written answer or a number. |
| AFTER REPLY | “Five across and five down make 25.” | Connect both edges to the equation. If the answer differs, ask for a recount first. |

Keep the answer hidden while the question is open. If speech is late, offer the full phrase, a still diagram and manual advance.

### The Earth experiment

**Prediction**  If we pause the orbit in this simplified model, can Earth still turn?

Freeze revolution and let Earth spin. Focus the camera on a marked point, then switch back to the diagram at the same instant. A drag gives control to the learner. Quick Ask pauses both motions. This extension requires independent controls beyond the current shared phase.

## How to choose a visualization

Choose by learning goal. Treat the references as inspiration for original classroom scenes. History can pair a comic scene with an annotated source page.

| Topic | Visual references | Teaching use |
|---|---|---|
| Maths and proofs | [Marker on paper](https://lemomo-ai.github.io/lemo-opuscar/styles/marker-paper/) · [Sketchnote](https://lemomo-ai.github.io/lemo-opuscar/styles/sketchnote/) · [Chalkboard](https://lemomo-ai.github.io/lemo-opuscar/styles/chalkboard/) | Draw one operation, then link its symbols to sides or areas. Leave the previous line visible. |
| Graphs and waves | [Oscilloscope maths](https://lemomo-ai.github.io/lemo-opuscar/styles/oscilloscope-math/) · [Data storytelling](https://lemomo-ai.github.io/lemo-opuscar/styles/dataviz/) | Tie the moving point and numeric label to the same function. Let students change one variable. |
| Biology and scale | [Coloured pencil](https://lemomo-ai.github.io/lemo-opuscar/styles/colored-pencil/) · [Microscope](https://lemomo-ai.github.io/lemo-opuscar/styles/microscope/) | Move from a leaf to a cell. Keep an outline of the parent visible and distinguish illustration from measurement. |
| Machines | [Cutaway](https://lemomo-ai.github.io/lemo-opuscar/styles/hardcore-info/) · [Exploded view](https://lemomo-ai.github.io/lemo-opuscar/styles/teardown/) · [Colour by function](https://lemomo-ai.github.io/lemo-opuscar/styles/precise-mechanism/) | Separate parts, label their roles and reassemble. Let students stop a gear and predict the result. |
| Space and geography | [Scale zoom](https://lemomo-ai.github.io/lemo-opuscar/styles/flat-space-explainer/) · [3D map](https://lemomo-ai.github.io/lemo-opuscar/styles/map-explainer/) | Move from a whole system to one object. Mark changes of scale and keep a way back to the original view. |
| Fields and weather | [Flow lines](https://lemomo-ai.github.io/lemo-opuscar/styles/flow-field/) · [Watercolour](https://lemomo-ai.github.io/lemo-opuscar/styles/watercolor/) | Trace direction with arrows and a legend. Offer a still view of the same pattern. Keep scenery behind the data. |
| History | [Comic history](https://lemomo-ai.github.io/lemo-opuscar/styles/comic-history/) · Annotated sources | Move through a dated map and its evidence. Offer an original page beside each interpreted scene. |

[View the original gallery](https://lemomo-ai.github.io/lemo-opuscar/)
