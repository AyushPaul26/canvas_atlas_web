import { describe, expect, it } from 'vitest';
import { defaultFlags, parseFlags } from '../../apps/web/src/classroom/flags';
import { mark, measure, percentile, resetTiming, summary, syncError } from '../../apps/web/src/classroom/timing';

describe('feature switches', () => {
  it('uses the defaults when nothing is overridden', () => {
    expect(parseFlags(null, null)).toEqual(defaultFlags);
  });
  it('applies saved overrides, then query overrides, and ignores unknown names', () => {
    const saved = JSON.stringify({ narrator: false, timingOverlay: true, other: true });
    expect(parseFlags(null, saved)).toMatchObject({ narrator: false, timingOverlay: true });
    expect(parseFlags('-voiceConversation,+narrator,bogus', saved)).toMatchObject({
      voiceConversation: false,
      narrator: true,
      timingOverlay: true,
    });
  });
  it('recovers from damaged storage and resets on ?flags=default', () => {
    expect(parseFlags(null, '{oops')).toEqual(defaultFlags);
    expect(parseFlags('default', JSON.stringify({ narrator: false }))).toEqual(defaultFlags);
  });
});

describe('timing marks', () => {
  it('computes nearest-rank percentiles', () => {
    expect(percentile([5, 1, 3, 2, 4], 50)).toBe(3);
    expect(percentile([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 95)).toBe(100);
    expect(Number.isNaN(percentile([], 50))).toBe(true);
  });
  it('derives duck, stop, transcript and first-audio latency from marks only', () => {
    resetTiming();
    mark('speech.onset', 1000);
    mark('audio.ducked', 1090);
    mark('audio.stopped', 1260);
    mark('speech.end', 3000);
    mark('transcript.final', 3400);
    measure('T5 transcript', 400); // paired per utterance by the voice session
    mark('command.sent', 3420);
    mark('turn.composing', 5420);
    mark('audio.playing', 6500);
    mark('audio.playing', 9000); // a later sentence of the same turn is not a new sample
    syncError(7000, 7120);
    const s = summary();
    expect(s['T1 duck']?.last).toBe(90);
    expect(s['T2 stop']?.last).toBe(260);
    expect(s['T5 transcript']?.last).toBe(400);
    expect(s['T6b model first text']?.last).toBe(2000);
    expect(s['T6 first audio']).toMatchObject({ n: 1, last: 3500 });
    expect(s['T8 sync']?.last).toBe(120);
  });
  it('measures first audio from the request when no speech caused it', () => {
    resetTiming();
    mark('command.sent', 100);
    mark('audio.playing', 2100);
    expect(summary()['T6 first audio']?.last).toBe(2000);
  });
});
