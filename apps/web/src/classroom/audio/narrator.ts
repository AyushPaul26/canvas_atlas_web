// Teacher narration through one long-lived Web Audio graph:
//   AudioBufferSourceNode -> duck gain -> speakers
// The duck gain lets the voice session lower Atlas within a few milliseconds when the student starts
// talking, and the AudioContext clock gives the exact playback offset for "what the student heard".
// Playing in the same page lets the browser's echo cancellation subtract Atlas from the microphone.
import { mark } from '../timing.ts';

let context: AudioContext | undefined;
let gain: GainNode | undefined;
let current: { source: AudioBufferSourceNode; started: number; offset: number; rate: number; duration: number } | undefined;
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

export const isNarrating = () => !!current;
export const isDucked = () => ducked;

/** Seconds into the current sentence and its length, measured on the audio clock. */
export function narrationPosition() {
  if (!current || !context) return undefined;
  const seconds = Math.min(current.duration, current.offset + (context.currentTime - current.started) * current.rate);
  return { seconds, duration: current.duration };
}

export function onNarration(listener: (playing: boolean) => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Lower Atlas while the student may be speaking. Returns true if a sentence was playing. */
export function duck(level = 0.22) {
  if (!context || !gain) return false;
  ducked = true;
  gain.gain.cancelScheduledValues(context.currentTime);
  gain.gain.setTargetAtTime(level, context.currentTime, 0.012);
  if (current) mark('audio.ducked');
  return !!current;
}

export function unduck() {
  ducked = false;
  if (!context || !gain) return;
  gain.gain.cancelScheduledValues(context.currentTime);
  gain.gain.setTargetAtTime(1, context.currentTime, 0.05);
}

/**
 * Play one sentence. Resolves when it ends or the signal aborts (playback stops at once).
 * Throws a DOMException named NotAllowedError when the browser blocks audio, so the caller can fall back.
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
  const buffer = await context.decodeAudioData(await audio.arrayBuffer());
  if (options.signal.aborted) return 'interrupted';
  const offset = Math.max(0, Math.min(options.offset ?? 0, Math.max(0, buffer.duration - 0.05)));
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = options.rate;
  source.connect(output);
  return new Promise((resolve, reject) => {
    let finished = false;
    const clip = { source, started: context.currentTime, offset, rate: options.rate, duration: buffer.duration };
    const wallStart = performance.now(),
      clockStart = context.currentTime;
    // Never wait forever for an "ended" event: finish at the expected length plus a margin.
    const deadline = wallStart + ((buffer.duration - offset) / options.rate) * 1000 + 2500;
    const halt = () => {
      try {
        source.stop();
      } catch {
        // Already stopped.
      }
    };
    const settle = (report?: 'completed' | 'interrupted') => {
      if (finished) return false;
      finished = true;
      clearInterval(timer);
      options.signal.removeEventListener('abort', abort);
      if (current === clip) {
        // Report the final position before clearing it, so a resume starts where the student stopped hearing.
        const position = narrationPosition();
        if (position && report)
          options.onTime?.(report === 'completed' ? position.duration : position.seconds, position.duration);
        current = undefined;
        listeners.forEach((l) => l(false));
      }
      return true;
    };
    const done = (result: 'completed' | 'interrupted') => {
      if (settle(result)) resolve(result);
    };
    const timer = setInterval(() => {
      if (current !== clip) return;
      const now = performance.now();
      if (now - wallStart > 1500 && context.currentTime - clockStart < 0.05) {
        // The output device is not running (asleep, removed, or none). Hand over to the <audio> fallback.
        halt();
        if (settle()) reject(new DOMException('Audio output is not running.', 'NotSupportedError'));
        return;
      }
      if (now > deadline) {
        halt();
        done('completed');
        return;
      }
      const position = narrationPosition();
      if (position) options.onTime?.(position.seconds, position.duration);
    }, 50);
    const abort = () => {
      halt();
      done('interrupted');
    };
    options.signal.addEventListener('abort', abort, { once: true });
    source.onended = () => done('completed');
    current = clip;
    source.start(0, offset);
    mark('audio.playing');
    listeners.forEach((l) => l(true));
    options.onStart?.();
  });
}
