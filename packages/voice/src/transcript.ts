// Shared, platform-neutral helpers for continuous recognition. Used by the browser voice session
// and by the local speech helper. No Node or DOM APIs.

export const RECOGNITION_RATE = 16000;
/** A resident recognizer runs with a reduced audio context that covers about 10.2 s. Stay under it. */
export const MAX_WINDOW_SECONDS = 9;
export const WINDOW_OVERLAP_SECONDS = 0.5;

/** Sample ranges [start, end) that cover `length` samples in windows no longer than `max` seconds. */
export function splitWindows(
  length: number,
  rate = RECOGNITION_RATE,
  max = MAX_WINDOW_SECONDS,
  overlap = WINDOW_OVERLAP_SECONDS,
): [number, number][] {
  const size = Math.floor(max * rate),
    step = size - Math.floor(overlap * rate);
  if (length <= size) return [[0, length]];
  const windows: [number, number][] = [];
  for (let start = 0; start < length; start += step) {
    const end = Math.min(length, start + size);
    windows.push([start, end]);
    if (end === length) break;
  }
  return windows;
}

const normalize = (word: string) => word.toLocaleLowerCase('en').replace(/[^\p{L}\p{N}]/gu, '');

/** Join two transcripts of overlapping audio, removing the repeated words at the seam. */
export function mergeTranscript(previous: string, next: string): string {
  const a = previous.trim(),
    b = next.trim();
  if (!a) return b;
  if (!b) return a;
  const oldWords = a.split(/\s+/),
    newWords = b.split(/\s+/);
  for (let count = Math.min(oldWords.length, newWords.length, 8); count >= 1; count--) {
    const tail = oldWords.slice(-count).map(normalize),
      head = newWords.slice(0, count).map(normalize);
    // A single repeated short word ("a", "the", "six") is too weak to treat as overlap.
    if (count === 1 && tail[0].length < 4) continue;
    if (tail.every((word, i) => word && word === head[i])) return [...oldWords, ...newWords.slice(count)].join(' ');
  }
  return a + ' ' + b;
}

/** Remove recognizer annotations such as [BLANK_AUDIO] or (wind blowing). Returns '' for non-speech. */
export function cleanTranscript(raw: string): string {
  const text = raw
    .replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/[\p{L}\p{N}]/u.test(text)) return '';
  return text.slice(0, 500);
}

/** Peak absolute amplitude of 16-bit samples, from 0 to 1. */
export function peakLevel(samples: Int16Array) {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i]);
    if (v > peak) peak = v;
  }
  return peak / 32768;
}

export function floatToPcm16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out[i] = Math.round(s < 0 ? s * 32768 : s * 32767);
  }
  return out;
}

/** A mono 16-bit PCM WAV file. */
export function pcm16Wav(samples: Int16Array, rate = RECOGNITION_RATE): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i);
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, samples[i], true);
  return bytes;
}
