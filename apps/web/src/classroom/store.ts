import { checkStudentText } from '../../../../packages/protocol/src/student-safety.ts';
import { joinMistakes } from '../../../../packages/teacher/src/live/mistakes.ts';
import {
  LIBRARY_FORMAT,
  librarySchema,
  salvageLibrary,
  type Access,
  type Library,
  type Material,
  type Voice,
} from '../../../../packages/protocol/src/classroom.ts';
import { hasLocalSpeech, localAudio } from './speech.ts';
import { playClip } from './audio/narrator.ts';
import { flag } from './flags.ts';
declare const __CONNECTED__: boolean;
export const connected = typeof __CONNECTED__ !== 'undefined' && __CONNECTED__;
export const blank = (): Library => ({
  lessons: [],
  prefs: {
    voice: {
      provider: 'off',
      device: '',
      model: 'timbre-v3.0',
      language: 'auto',
      voice: 'Shivani',
      payer: 'own',
      elevenVoice: '',
    },
    pace: 1,
    paper: false,
    ai: 'auto',
    level: 'Class 8',
    language: 'English',
    syllabus: [],
  },
});
const GUEST_KEY = 'atlas-classroom.v1';
let key = GUEST_KEY;
let loadedVersion = 0;
function idb(kind: 'put' | 'get' | 'delete', value?: Library, at = key): Promise<Library | undefined> {
  const own = at === key;
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(at, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('classroom');
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new Error('Storage busy'));
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('classroom', kind === 'get' ? 'readonly' : 'readwrite');
      const s = tx.objectStore('classroom');
      const version = s.get('version');
      let snapshot: Library | undefined;
      let stale = false;
      const expected = loadedVersion;
      version.onsuccess = () => {
        const actual = Number(version.result ?? 0);
        if (kind !== 'get' && actual !== expected) {
          stale = true;
          tx.abort();
          return;
        }
        if (kind === 'get') {
          const req = s.get('library');
          req.onsuccess = () => {
            snapshot = req.result;
          };
        } else {
          if (kind === 'delete') {
            s.delete('library');
            s.delete('version');
            s.delete('set-aside');
          } else {
            s.put(value, 'library');
            s.put(actual + 1, 'version');
          }
        }
      };
      tx.oncomplete = () => {
        db.close();
        if (own) loadedVersion = kind === 'delete' ? 0 : Number(version.result ?? 0) + (kind === 'get' ? 0 : 1);
        resolve(snapshot);
      };
      tx.onabort = () => {
        db.close();
        reject(stale ? Error('Another tab saved changes. Reopen the classroom before saving here.') : tx.error);
      };
    };
  });
}
/**
 * The saved library, with any lesson this version cannot open moved aside (kept in the database, never deleted), and
 * whether a later version wrote it.
 */
// After a crash, the open work is kept in this tab's session storage and recovered on reload. Tab-only work would
// otherwise be lost with the page.
const RESCUE = 'atlas-rescue';
let rescueSource: (() => Library) | undefined;
export const keepForRescue = (source: () => Library) => {
  rescueSource = source;
};
export function rescue() {
  try {
    const library = rescueSource?.();
    if (library) sessionStorage.setItem(RESCUE, JSON.stringify(library));
  } catch {
    // Too large for session storage, or storage is blocked: nothing more can be kept.
  }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** The work kept by a crash in this tab, once. Lessons edited more recently than the saved copy win. */
export function recoverRescue(library: Library, fromStorage: boolean): Library | undefined {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(RESCUE);
    sessionStorage.removeItem(RESCUE);
  } catch {
    return;
  }
  if (!raw) return;
  let kept: Library;
  try {
    kept = salvageLibrary(JSON.parse(raw), blank).library;
  } catch {
    return;
  }
  const lessons = new Map(library.lessons.map((l) => [l.id, l]));
  let changed = false;
  for (const l of kept.lessons) {
    const saved = lessons.get(l.id);
    if (!saved || l.touched > saved.touched) {
      lessons.set(l.id, l);
      changed = true;
    }
  }
  if (!same(kept.mistakes ?? [], library.mistakes ?? [])) changed = true;
  if (!changed && fromStorage) return;
  const mistakes = joinMistakes(library.mistakes, kept.mistakes);
  return {
    ...library,
    ...(mistakes.length ? { mistakes } : {}),
    prefs: fromStorage ? library.prefs : kept.prefs,
    lessons: [...lessons.values()].sort((a, b) => b.touched - a.touched).slice(0, 40),
  };
}
/** The most a hosted save may carry (the server accepts 6 MB), with room for the rest of the request. */
export const SAVE_BYTES = 5.5 * 1024 * 1024;
const sizeOf = (library: Library) => new TextEncoder().encode(JSON.stringify(library)).length;
async function smaller(image: string, side: number, quality: number) {
  const picture = await createImageBitmap(await (await fetch(image)).blob());
  const scale = Math.min(1, side / Math.max(picture.width, picture.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(picture.width * scale));
  c.height = Math.max(1, Math.round(picture.height * scale));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(picture, 0, 0, c.width, c.height);
  picture.close();
  const out = c.toDataURL('image/jpeg', quality);
  return out.length < image.length ? out : image;
}
/**
 * A library small enough for a hosted save. Photos attached to lessons are the bulk of a large library, so the
 * photos of the lessons opened longest ago are stored smaller (still readable), oldest first, until it fits.
 * Returns the same library when it already fits, and `fits: false` when even that is not enough.
 */
export async function fitForSave(library: Library, budget = SAVE_BYTES) {
  if (sizeOf(library) <= budget) return { library, shrunk: 0, fits: true };
  const lessons = [...library.lessons];
  let shrunk = 0;
  const oldest = lessons
    .map((l, i) => ({ i, touched: l.touched }))
    .filter(({ i }) => lessons[i].source?.image)
    .sort((a, b) => a.touched - b.touched);
  for (const { i } of oldest) {
    const l = lessons[i];
    try {
      const image = await smaller(l.source!.image!, 960, 0.6);
      if (image !== l.source!.image) {
        lessons[i] = { ...l, source: { ...l.source!, image } };
        shrunk++;
      }
    } catch {
      // A photo that cannot be redrawn is left as it is.
    }
    if (sizeOf({ ...library, lessons }) <= budget) return { library: { ...library, lessons }, shrunk, fits: true };
  }
  return { library: { ...library, lessons }, shrunk, fits: false };
}
/**
 * Another tab saved since this one loaded. Both tabs' work is kept: the stored library is read again and joined with
 * this tab's, lesson by lesson, against `base` (what this tab last loaded or saved).
 * - Changed in one tab only: that tab's version.
 * - Changed in both: the stored one stays, and this tab's is added as a copy, so neither is lost.
 * Returns the joined library, saved, and how many copies were made.
 */
export async function mergeLocal(mine: Library, base: Library) {
  const stored = salvageLibrary((await idb('get')) ?? blank(), blank).library;
  const was = new Map(base.lessons.map((l) => [l.id, l]));
  const theirs = new Map(stored.lessons.map((l) => [l.id, l]));
  const lessons = new Map(theirs);
  let copies = 0;
  for (const m of mine.lessons) {
    const b = was.get(m.id),
      t = theirs.get(m.id);
    if (b && same(m, b)) continue; // Unchanged here: the stored state stands (including a deletion there).
    if (!t || (b && same(t, b))) lessons.set(m.id, m);
    else if (!same(m, t)) {
      copies++;
      const id = crypto.randomUUID();
      lessons.set(id, {
        ...m,
        id,
        touched: Date.now(),
        plan: { ...m.plan, title: (m.plan.title + ' (other tab)').slice(0, 120) },
      });
    }
  }
  // Deleted here and untouched there: stays deleted.
  for (const [id, b] of was) if (!mine.lessons.some((l) => l.id === id) && same(theirs.get(id), b)) lessons.delete(id);
  const joined = [...lessons.values()].sort((a, b) => b.touched - a.touched);
  if (joined.length > 40)
    throw Error('Another tab saved changes, and the library is full. Delete a lesson, then save again.');
  const library: Library = { ...stored, prefs: same(mine.prefs, base.prefs) ? stored.prefs : mine.prefs, lessons: joined };
  const mistakes = joinMistakes(stored.mistakes, mine.mistakes);
  if (mistakes.length) library.mistakes = mistakes;
  await saveLocal(library);
  return { library, copies };
}
/** Lessons saved on this device before signing in (the signed-out library), that this account does not have. */
export async function guestLessons(have: Library) {
  if (key === GUEST_KEY || localStorage.getItem(GUEST_KEY) !== 'yes') return [];
  try {
    const guest = salvageLibrary((await idb('get', undefined, GUEST_KEY)) ?? blank(), blank).library;
    const ids = new Set(have.lessons.map((l) => l.id));
    return guest.lessons.filter((l) => !ids.has(l.id));
  } catch {
    return [];
  }
}
export async function loadLocal() {
  if (localStorage.getItem(key) !== 'yes') {
    loadedVersion = 0;
    return;
  }
  const opened = salvageLibrary((await idb('get')) ?? blank(), blank);
  if (opened.setAside.length) await keepAside(opened.setAside).catch(() => {});
  return opened;
}
// Lessons that could not be opened stay in their own record, so saving the rest never overwrites them.
function keepAside(records: unknown[]) {
  return new Promise<void>((resolve, reject) => {
    const open = indexedDB.open(key, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('classroom');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('classroom', 'readwrite');
      const s = tx.objectStore('classroom');
      const prior = s.get('set-aside');
      prior.onsuccess = () => {
        const kept: unknown[] = Array.isArray(prior.result) ? prior.result : [];
        const seen = new Set(kept.map((r) => JSON.stringify(r)));
        s.put([...kept, ...records.filter((r) => !seen.has(JSON.stringify(r)))].slice(-200), 'set-aside');
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
export async function saveLocal(library: Library) {
  await idb('put', librarySchema.parse({ ...library, format: LIBRARY_FORMAT }));
  localStorage.setItem(key, 'yes');
}
export async function clearLocal() {
  await idb('delete');
  localStorage.removeItem(key);
}
let owner = '';
/** A failed classroom request. status and code come from the server when it gave them. */
export class RequestError extends Error {
  status?: number;
  code?: string;
  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export type TurnPhase = 'thinking' | 'composing' | 'checking';
async function readTurn<T>(res: Response, progress: (p: TurnPhase) => void, signal?: AbortSignal): Promise<T> {
  if (!res.body) throw new TypeError('Missing turn stream.');
  const stream = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (true) {
      const chunk = await stream.read();
      signal?.throwIfAborted();
      buffer += chunk.value ?? '';
      if (buffer.length > 196608) throw Error('The teaching turn is too large.');
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.error) {
          if ([401, 403].includes(event.error.status)) window.dispatchEvent(new Event('atlas-expired'));
          if (event.error.code === 'plan-limit') window.dispatchEvent(new Event('atlas-plan-limit'));
          throw new RequestError(
            String(event.error.message || 'Could not finish this turn.'),
            Number(event.error.status) || undefined,
            typeof event.error.code === 'string' ? event.error.code : undefined,
          );
        }
        if (event.result) return event.result as T;
        if (['thinking', 'composing', 'checking'].includes(event.phase)) progress(event.phase);
      }
      if (chunk.done) throw new TypeError('The connection ended. Checking for a completed turn.');
    }
  } finally {
    await stream.cancel().catch(() => {});
  }
}
// A visitor's short-lived opaque handle never goes into preferences, prompts or lesson history.
let tutorTab = '';
export async function setNvidiaKey(key: string) {
  if (!tutorTab) tutorTab = crypto.randomUUID();
  await request('nvidia', { key });
  if (!key) tutorTab = '';
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => {
  if (tutorTab) void setNvidiaKey('').catch(() => {});
});

export async function request<T>(
  url: string,
  body?: unknown,
  signal?: AbortSignal,
  progress?: (phase: TurnPhase) => void,
): Promise<T> {
  if (!connected) throw new Error('This feature requires the connected classroom.');
  const tutorRequest = tutorTab && (url === 'nvidia' || url === 'ai' || url.startsWith('capabilities'));
  if (url === 'ai' && body && typeof body === 'object' && 'prompt' in body && typeof body.prompt === 'string')
    checkStudentText(body.prompt);
  const res = await fetch('/api/' + url, {
    ...(tutorRequest ? { redirect: 'error', cache: 'no-store', keepalive: url === 'nvidia' } as const : {}),
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    signal,
    headers: {
      'X-Atlas': 'classroom',
      ...(tutorRequest ? { 'X-Atlas-Tutor': tutorTab } : {}),
      ...(progress ? { Accept: 'application/x-ndjson' } : {}),
      ...(owner ? { 'X-Atlas-Account': owner } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if ([401, 403].includes(res.status) && url === 'ai') window.dispatchEvent(new Event('atlas-expired'));
  if (!res.ok) {
    const problem = await res.json().catch(() => null);
    // The reel and notes are made from the lesson itself when the plan is used up, so they need no explanation.
    if (problem?.code === 'plan-limit' && (body as { task?: string } | undefined)?.task !== 'study')
      window.dispatchEvent(new Event('atlas-plan-limit'));
    throw new RequestError(
      problem?.message || 'The classroom could not connect. Try again.',
      res.status,
      typeof problem?.code === 'string' ? problem.code : undefined,
    );
  }
  if (progress && res.headers.get('content-type')?.startsWith('application/x-ndjson'))
    return readTurn<T>(res, progress, signal);
  if (res.status === 204) return null as T;
  if (res.headers.get('content-type')?.startsWith('text/event-stream')) {
    const payload = (await res.text()).split('\n').find((line) => line.startsWith('data: '));
    if (!payload) throw Error('Incomplete teaching event.');
    return JSON.parse(payload.slice(6)) as T;
  }
  return res.json() as Promise<T>;
}
export async function access() {
  const caps = await request<Access>('capabilities');
  if (owner && caps.account?.id !== owner) throw Error('Account changed. Reload to continue.');
  owner = caps.account?.id ?? '';
  // Signed out, with or without the free model, is one library on this device; each ChatGPT account has its own.
  key = GUEST_KEY + (caps.account?.local && owner !== 'local-guest' ? '.' + owner : '');
  return caps;
}
export function clipText(file?: Material, query = '', page?: number) {
  const terms = [
    ...new Set(
      query
        .toLowerCase()
        .split(/[^\p{L}0-9]+/u)
        .filter((w) => w.length >= 3),
    ),
  ];
  return (file?.pages ?? [])
    .map((p, i) => {
      const t = p.toLowerCase(),
        positions = terms.map((w) => t.indexOf(w)).filter((j) => j >= 0);
      const start = positions.length ? Math.max(0, Math.min(...positions) - 400) : 0;
      return {
        score: (page === i + 1 ? 1000 : 0) + positions.length,
        message: p ? '[Page ' + (i + 1) + '] ' + p.slice(start, start + 2200) : '',
      };
    })
    .sort((a, b) => b.score - a.score)
    .map((p) => p.message)
    .filter(Boolean)
    .join('\n')
    .slice(0, 8800);
}
/**
 * Reads a file the student chose. `note` is told when only part of it could be kept (a long PDF or text file), so
 * nothing is left out silently.
 */
export async function openMaterial(file: File, note?: (message: string) => void): Promise<Material> {
  if (file.size > 10 * 1024 * 1024) throw Error('Choose a file under 10 MB.');
  // A long name is shortened in the middle of its stem, so its type (.pdf, .txt) is still read correctly.
  const dot = file.name.lastIndexOf('.');
  const ending = dot > 0 ? file.name.slice(dot).slice(0, 12) : '';
  const name = file.name.length > 172 ? file.name.slice(0, 172 - ending.length) + ending : file.name;
  if (/image\/(jpeg|png|webp)/.test(file.type)) {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, 1440 / Math.max(image.width, image.height));
    const c = document.createElement('canvas');
    c.width = Math.round(image.width * scale);
    c.height = Math.round(image.height * scale);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(image, 0, 0, c.width, c.height);
    image.close();
    return { name, image: c.toDataURL('image/jpeg', 0.78), pages: [] };
  }
  if (/\.pdf$/i.test(name)) {
    const pdf = await import('pdfjs-dist');
    pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    const task = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useSystemFonts: true });
    try {
      const document = await task.promise;
      // A long document is read up to its first 40 pages, and the student is told.
      const count = Math.min(40, document.numPages);
      let cut = false;
      const pages = [];
      for (let i = 1; i <= count; i++) {
        const page = await document.getPage(i);
        const text = await page.getTextContent();
        const words = text.items
          .map((a) => ('str' in a ? a.str + (a.hasEOL ? '\n' : ' ') : ''))
          .join('')
          .trim();
        cut ||= words.length > 7000;
        pages.push(words.slice(0, 7000));
        page.cleanup();
      }
      if (!pages.some(Boolean))
        throw Error('This PDF contains scans. Use a photo of the page and type the question.');
      if (document.numPages > count)
        note?.('This PDF has ' + document.numPages + ' pages. Atlas read the first 40. Split the file to use the rest.');
      else if (cut) note?.('Some pages are very long. Atlas read the first part of each.');
      return { name, pages };
    } finally {
      await task.destroy();
    }
  }
  if (!/\.(?:md|txt)$/i.test(name)) throw Error('Use a PDF, image, Markdown or text file.');
  const text = (await file.text()).trim();
  if (!text) throw Error('This file is empty.');
  const parts = text.match(/[\s\S]{1,7000}/g) ?? [];
  if (parts.length > 40)
    note?.('This file is long. Atlas read about the first ' + Math.round((40 * 7000) / 1000) + ',000 characters.');
  return { name, pages: parts.slice(0, 40) };
}
export function deviceVoices() {
  return window.speechSynthesis?.getVoices().filter((v) => v.localService) ?? [];
}
// Browsers do not say a voice's gender, so the built-in female English voices are known by name (Windows, Apple).
const femaleNames = new Set(
  (
    'Zira Heera Hazel Susan Catherine Linda Aria Jenny Samantha Karen Moira Tessa Fiona Victoria Allison Ava Serena ' +
    'Kate Veena Female'
  ).split(' '),
);
const isFemale = (name: string) => name.split(/[^A-Za-z]+/).some((w) => femaleNames.has(w));
export async function speak(
  voice: Voice,
  text: string,
  pace: number,
  signal: AbortSignal,
  onPlaying?: () => void,
  offset = 0,
  onTime?: (seconds: number, duration?: number) => void,
) {
  if (voice.provider === 'off' || signal.aborted) return;
  if (voice.provider === 'device') {
    let voices = deviceVoices();
    // Chrome lists its voices a moment after the page loads.
    if (!voices.length && window.speechSynthesis) {
      await new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timer);
          speechSynthesis.removeEventListener('voiceschanged', done);
          resolve();
        };
        const timer = setTimeout(done, 1500);
        speechSynthesis.addEventListener('voiceschanged', done);
      });
      if (signal.aborted) return;
      voices = deviceVoices();
    }
    // Automatic means a female English voice where the device has one, like the default Kokoro voice.
    const english = voices.filter((v) => v.lang.startsWith('en'));
    const selected =
      voices.find((v) => v.voiceURI === voice.device) ||
      english.find((v) => isFemale(v.name)) ||
      english[0] ||
      voices[0];
    if (!selected) throw Error('No on-device voice found. Captions are still available.');
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = selected;
    utterance.rate = pace;
    utterance.lang = selected.lang;
    speechSynthesis.cancel();
    return new Promise<void>((resolve, reject) => {
      signal.addEventListener(
        'abort',
        () => {
          speechSynthesis.cancel();
          resolve();
        },
        { once: true },
      );
      utterance.onstart = () => {
        if (!signal.aborted) onPlaying?.();
      };
      utterance.onend = () => resolve();
      utterance.onerror = () =>
        signal.aborted ? resolve() : reject(Error('Voice stopped. Continuing with captions.'));
      speechSynthesis.speak(utterance);
    });
  }
  let clip: Blob;
  if (hasLocalSpeech() || voice.provider === 'kokoro') clip = await localAudio(voice, text, signal);
  else {
    const { audio, type } = await request<{ audio: string; type: string }>('voice', { voice, text }, signal);
    clip = new Blob([Uint8Array.from(atob(audio), (c) => c.charCodeAt(0))], { type });
  }
  if (signal.aborted) return;
  // Web Audio narration can be ducked instantly and reports exact offsets. An <audio> element is the fallback.
  if (flag('narrator') && typeof AudioContext !== 'undefined') {
    try {
      await playClip(clip, { signal, rate: pace, offset, onStart: onPlaying, onTime });
      return;
    } catch {
      if (signal.aborted) return;
    }
  }
  const url = URL.createObjectURL(clip);
  const player = new Audio();
  player.preload = 'none';
  player.src = url;
  player.playbackRate = pace;
  if (offset > 0) player.currentTime = offset;
  player.ontimeupdate = () => {
    if (!signal.aborted) onTime?.(player.currentTime, player.duration);
  };
  let watchdog: ReturnType<typeof setInterval> | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      player.onplaying = () => {
        if (!signal.aborted) onPlaying?.();
        // A stalled output device never fires "ended". Finish at the clip length plus a margin instead.
        const until = performance.now() + 2500;
        clearInterval(watchdog);
        watchdog = setInterval(() => {
          const length = Number.isFinite(player.duration) ? ((player.duration - offset) / pace) * 1000 : 30000;
          if (performance.now() > until + length) resolve();
        }, 250);
      };
      player.onended = () => resolve();
      player.onerror = () => reject(Error('Audio unavailable. Continuing with captions.'));
      signal.addEventListener(
        'abort',
        () => {
          player.pause();
          resolve();
        },
        { once: true },
      );
      player
        .play()
        .catch((error) =>
          reject(
            error.name === 'NotAllowedError'
              ? new DOMException('Your browser paused audio. Press Play to hear the teacher.', 'NotAllowedError')
              : Error('Audio could not start. Try another voice.'),
          ),
        );
    });
  } finally {
    clearInterval(watchdog);
    player.pause();
    player.removeAttribute('src');
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  }
}
