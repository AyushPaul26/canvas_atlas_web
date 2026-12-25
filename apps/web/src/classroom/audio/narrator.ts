// Teacher narration through one long-lived Web Audio graph:
//   <audio> element (keeps pitch at any speed) -> MediaElementSource -> duck gain -> speakers
// The duck gain lets the voice session lower Atlas within a few milliseconds when the student starts
// talking, and the element's clock gives the playback offset for "what the student heard".
// Playing in the same page lets the browser's echo cancellation subtract Atlas from the microphone.
// Only one teacher voice plays at a time: a new sentence stops any older one.
import { mark } from '../timing.ts';

let context: AudioContext | undefined;
let gain: GainNode | undefined;
let current: { element: HTMLAudioElement; duration: number; stop: () => void } | undefined;
const listeners = new Set<(playing: boolean) => void>();
let ducked = false;

function graph() {
  if (!context) {
    context = new AudioContext();
    gain = context.createGain();
    gain.connect(context.destination);
  }
  return { context, gain: gain! };
}

/** Call from a click handler (Start teaching, Start voice conversation) so later playback is allowed. */
export async function unlockAudio() {
  if (typeof AudioContext === 'undefined') return false;
  const { context } = graph();
  if (context.state === 'suspended') await context.resume().catch(() => {});
  return context.state === 'running';
}

/** The page's one audio context, for sounds that play beside the teacher (the reel's music). */
export const audioContext = () => graph().context;
/** Also sends the teacher's voice to a recording. Returns how to stop that. */
export function tapNarration(node: AudioNode) {
  const { gain } = graph();
  gain.connect(node);
  return () => gain.disconnect(node);
}

export const isNarrating = () => !!current;
export const isDucked = () => ducked;

/** Seconds into the current sentence and its length. */
export function narrationPosition() {
  if (!current) return undefined;
  return { seconds: Math.min(current.duration, current.element.currentTime), duration: current.duration };
}

export function onNarration(listener: (playing: boolean) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Lower Atlas while the student may be speaking. Returns true if a sentence was playing. */
export function duck(level = 0.22) {
  if (!context || !gain) return false;
  ducked = true;
  gain.gain.cancelScheduledValues(context.currentTime);
  gain.gain.setTargetAtTime(level, context.currentTime, 0.012);
  return !!current;
}

export function unduck() {
  ducked = false;
  if (!context || !gain) return;
  gain.gain.cancelScheduledValues(context.currentTime);
  gain.gain.setTargetAtTime(1, context.currentTime, 0.05);
}

/** Stop whatever Atlas is saying (used before a new sentence starts). */
export function stopNarration() {
  current?.stop();
}

function loaded(element: HTMLAudioElement) {
  return new Promise<void>((resolve, reject) => {
    if (element.readyState >= 1 && Number.isFinite(element.duration)) return resolve();
    const timer = setTimeout(() => reject(new DOMException('Audio did not load.', 'NotSupportedError')), 5000);
    element.addEventListener('loadedmetadata', () => (clearTimeout(timer), resolve()), { once: true });
    element.addEventListener('error', () => (clearTimeout(timer), reject(new DOMException('Audio could not load.', 'NotSupportedError'))), {
      once: true,
    });
  });
}

/**
 * Play one sentence. Resolves when it ends or the signal aborts (playback stops at once).
 * Throws a DOMException (NotAllowedError or NotSupportedError) when the browser blocks audio or the output
 * device is not running, so the caller can fall back.
 */
export async function playClip(
  audio: Blob,
  options: {
    signal: AbortSignal;
    rate: number;
    offset?: number;
    onStart?: () => void;
    onTime?: (seconds: number, duration: number) => void;
  },
): Promise<'completed' | 'interrupted'> {
  const { context, gain: output } = graph();
  if (context.state === 'suspended') await context.resume().catch(() => {});
  if (context.state !== 'running') throw new DOMException('Audio is blocked until you interact with the page.', 'NotAllowedError');
  const url = URL.createObjectURL(audio);
  const element = new Audio();
  element.preload = 'auto';
  element.preservesPitch = true;
  element.src = url;
  const source = context.createMediaElementSource(element);
  source.connect(output);
  const release = () => {
    element.pause();
    source.disconnect();
    element.removeAttribute('src');
    element.load();
    URL.revokeObjectURL(url);
  };
  try {
    await loaded(element);
  } catch (e) {
    release();
    throw e;
  }
  if (options.signal.aborted) {
    release();
    return 'interrupted';
  }
  const duration = element.duration;
  element.playbackRate = options.rate;
  const offset = Math.max(0, Math.min(options.offset ?? 0, Math.max(0, duration - 0.05)));
  if (offset > 0) element.currentTime = offset;
  current?.stop();
  return new Promise((resolve, reject) => {
    let finished = false,
      started = 0;
    const clip = { element, duration, stop: () => done('interrupted') };
    const settle = (report?: 'completed' | 'interrupted') => {
      if (finished) return false;
      finished = true;
      clearInterval(timer);
      options.signal.removeEventListener('abort', abort);
      if (current === clip) {
        // Report the final position before clearing it, so a resume starts where the student stopped hearing.
        if (report) options.onTime?.(report === 'completed' ? duration : Math.min(duration, element.currentTime), duration);
        current = undefined;
        listeners.forEach((l) => l(false));
      }
      release();
      return true;
    };
    function done(result: 'completed' | 'interrupted') {
      if (settle(result)) resolve(result);
    }
    const fail = (error: DOMException) => {
      if (settle()) reject(error);
    };
    const abort = () => done('interrupted');
    // Never wait forever for "ended", and hand over if the output device never starts the clock.
    const deadline = performance.now() + ((duration - offset) / options.rate) * 1000 + 2500;
    const timer = setInterval(() => {
      if (current !== clip) return;
      const now = performance.now();
      if (started && now - started > 1500 && element.currentTime - offset < 0.05)
        return fail(new DOMException('Audio output is not running.', 'NotSupportedError'));
      if (now > deadline) return done('completed');
      options.onTime?.(Math.min(duration, element.currentTime), duration);
    }, 50);
    options.signal.addEventListener('abort', abort, { once: true });
    element.addEventListener('ended', () => done('completed'), { once: true });
    element.addEventListener('error', () => fail(new DOMException('Audio could not play.', 'NotSupportedError')), {
      once: true,
    });
    element.addEventListener(
      'playing',
      () => {
        if (finished) return;
        mark('audio.playing');
        options.onStart?.();
      },
      { once: true },
    );
    current = clip;
    listeners.forEach((l) => l(true));
    element.play().then(
      () => {
        started = performance.now();
      },
      (error: DOMException) =>
        fail(
          error.name === 'NotAllowedError'
            ? error
            : new DOMException('Audio could not start.', 'NotSupportedError'),
        ),
    );
  });
}
