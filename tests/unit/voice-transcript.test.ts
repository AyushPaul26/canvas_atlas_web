import { describe, expect, it } from 'vitest';
import {
  cleanTranscript,
  floatToPcm16,
  mergeTranscript,
  pcm16Wav,
  peakLevel,
  splitWindows,
} from '../../packages/voice/src/transcript';
import { decodePcmWav } from '../../packages/voice/src/recognition';

describe('recognition windows', () => {
  it('keeps short speech in one window', () => {
    expect(splitWindows(16000 * 3)).toEqual([[0, 48000]]);
    expect(splitWindows(16000 * 9)).toEqual([[0, 144000]]);
  });
  it('splits long speech into overlapping windows under the reduced context', () => {
    const windows = splitWindows(16000 * 15);
    expect(windows).toEqual([
      [0, 144000],
      [136000, 240000],
    ]);
    for (const [start, end] of windows) expect(end - start).toBeLessThanOrEqual(16000 * 9);
    expect(windows.at(-1)![1]).toBe(240000);
  });
});

describe('transcript merging', () => {
  it('removes words repeated across the overlap', () => {
    expect(mergeTranscript('the top edge and the left edge were both', 'were both six long')).toBe(
      'the top edge and the left edge were both six long',
    );
    expect(mergeTranscript('arranged into six rows', 'Rows, every row had six')).toBe(
      'arranged into six rows every row had six',
    );
  });
  it('does not treat a single short repeated word as overlap', () => {
    expect(mergeTranscript('it is six', 'six times six')).toBe('it is six six times six');
  });
  it('handles empty sides', () => {
    expect(mergeTranscript('', 'hello')).toBe('hello');
    expect(mergeTranscript('hello', '  ')).toBe('hello');
  });
});

describe('transcript cleaning', () => {
  it('drops recognizer annotations and non-speech', () => {
    expect(cleanTranscript(' [BLANK_AUDIO] ')).toBe('');
    expect(cleanTranscript('(wind blowing)')).toBe('');
    expect(cleanTranscript(' Wait, why? [Music] ')).toBe('Wait, why?');
    expect(cleanTranscript('...')).toBe('');
  });
});

describe('PCM helpers', () => {
  it('converts floats to clamped 16-bit samples and measures the peak', () => {
    const pcm = floatToPcm16(new Float32Array([0, 0.5, -1, 2]));
    expect(Array.from(pcm)).toEqual([0, 16384, -32768, 32767]);
    expect(peakLevel(pcm)).toBe(1);
  });
  it('builds a WAV the existing decoder accepts', () => {
    const wav = pcm16Wav(new Int16Array([0, 1000, -1000, 0]));
    const decoded = decodePcmWav(wav);
    expect(decoded.sampleRate).toBe(16000);
    expect(decoded.samples.length).toBe(4);
    expect(decoded.samples[1]).toBeCloseTo(1000 / 32768, 6);
  });
});
