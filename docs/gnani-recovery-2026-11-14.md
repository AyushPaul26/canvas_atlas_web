# Canvas Atlas 0.8.6 — Gnani speech recovery

The reported lesson stopped on the first unsuccessful Gnani response and displayed Electron's IPC wrapper. The original HTTP response was not retained, so the screenshot alone cannot distinguish a transient service failure from another HTTP rejection. Gnani documents that HTTP 500 can also represent a request-specific synthesis failure.

The client now retries HTTP 429, 500, 502, 503 and 504 with 0.5-second and 1-second backoff, for at most three attempts. Provider `Retry-After` seconds or dates are honored. The shared request queue remains held throughout retries; the existing 90-second deadline and cancellation apply to queueing, backoff, requests and body reads. Authentication, credit, permission and configuration errors are not retried. Errors expose fixed local wording, numeric HTTP status and attempt count, without response bodies or credentials. HTTP 500 wording no longer assumes an outage.

The player removes the narrow Electron IPC error prefix and retains the actionable provider message. Failed audio still earns no heard/progress credit. Voice choice, stored connections, lesson formats and playback clocks are unchanged. No web image or video feature was implemented.

## Verification

- Full suite: 1,460 passed, one optional skip. The first sandboxed run could not use local mock-auth callbacks or create a Windows junction; the unchanged suite passed with those capabilities available.
- TypeScript, lint and production build passed.
- Three native Electron cases passed: retry recovery/exhaustion, independent Gnani/ElevenLabs settings, and playback recovery. The new recovery case also passed against the actual packaged executable.
- The installed executable and `app.asar` match the tested 0.8.6 package.
- Final installed live check: Gnani Kalpana / Timbre 3.0 / auto returned HTTP 200 for the preview and a saved photosynthesis checkpoint chunk. Actual native preview playback used 24 kHz PCM with audible signal and a 6.88-second buffer. The 93-character lesson chunk decoded to 149,760 samples at 24 kHz. No lesson progress was acknowledged by this diagnostic.
- All 21 saved lesson snapshots, voice preferences and both encrypted voice connection files matched the pre-install snapshot. SQLite `quick_check` returned `ok`. The user's active ElevenLabs selection was restored after temporarily checking Gnani.

An initial preview check started during normal model discovery was canceled before reaching Gnani. Awaiting discovery allowed the provider check to complete. The pre-existing coupling between teaching-connection changes and preview cancellation is separate from this HTTP-recovery repair; this release does not claim to fix that startup race.

Evidence is retained under `.test-tmp/gnani-recovery-install`, `.test-tmp/gnani-recovery-*-verified.log`, `.test-tmp/gnani-recovery-*-final.log` and `.test-tmp/gnani-recovery-*-native.log`. Installer: `release/gnani-recovery-0.8.6/Canvas Atlas Setup 0.8.6.exe`.

Reference: https://docs.gnani.ai/api/introduction/errors
