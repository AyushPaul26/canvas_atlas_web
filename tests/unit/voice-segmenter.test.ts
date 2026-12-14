import { describe, expect, it } from 'vitest';
import { Segmenter } from '../../apps/web/src/classroom/voice/segmenter';
import {
  controlIntent,
  echoOverlap,
  heardPrefix,
  isBackchannel,
  isConfusion,
  isEcho,
  isFiller,
  isQuestion,
  looksLikeAnswer,
} from '../../packages/teacher/src/live/intent';

const RATE = 16000,
  FRAME = 320; // 20 ms
const tone = (amplitude: number) => {
  const f = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i++) f[i] = amplitude * Math.sin((2 * Math.PI * 220 * i) / RATE);
  return f;
};
const quiet = () => tone(0.001);
const voice = () => tone(0.2); // rms ~0.14

function run(segmenter: Segmenter, plan: [frame: () => Float32Array, ms: number][]) {
  for (const [make, ms] of plan) for (let t = 0; t < ms; t += 20) segmenter.push(make());
}
function recorder() {
  const log: string[] = [];
  const chunks: { seconds: number; final: boolean; endedAgoMs: number }[] = [];
  const events = {
    onset: () => log.push('onset'),
    confirm: () => log.push('confirm'),
    revert: () => log.push('revert'),
    chunk: (pcm: Float32Array, final: boolean, info: { endedAgoMs: number }) => {
      log.push(final ? 'final' : 'chunk');
      chunks.push({ seconds: pcm.length / RATE, final, endedAgoMs: info.endedAgoMs });
    },
  };
  return { log, chunks, events };
}

describe('voice segmenter', () => {
  it('turns a spoken sentence into onset, confirm and one final chunk after the end silence', () => {
    const r = recorder();
    const s = new Segmenter(r.events);
    run(s, [
      [quiet, 600],
      [voice, 1500],
      [quiet, 900],
    ]);
    expect(r.log).toEqual(['onset', 'confirm', 'final']);
    // Includes ~300 ms of pre-roll, the speech and at most 200 ms of trailing silence.
    expect(r.chunks[0].seconds).toBeGreaterThan(1.5);
    expect(r.chunks[0].seconds).toBeLessThan(2.1);
    expect(r.chunks[0].endedAgoMs).toBeGreaterThanOrEqual(700);
  });

  it('ignores a short click or cough and reports it as a false start', () => {
    const r = recorder();
    const s = new Segmenter(r.events);
    run(s, [
      [quiet, 600],
      [voice, 140],
      [quiet, 900],
    ]);
    expect(r.log).toEqual(['onset', 'revert']);
    expect(r.chunks).toHaveLength(0);
  });

  it('needs longer speech to interrupt while the teacher talks, so a short "mm" does not stop Atlas', () => {
    const r = recorder();
    const s = new Segmenter(r.events);
    run(s, [[quiet, 600]]);
    s.teacherSpeaking = true;
    run(s, [
      [voice, 300],
      [quiet, 900],
    ]);
    expect(r.log).toEqual(['onset', 'revert']);
    run(s, [
      [voice, 800],
      [quiet, 900],
    ]);
    expect(r.log.slice(2)).toEqual(['onset', 'confirm', 'final']);
  });

  it('raises the start threshold while the teacher talks, and more after an echo check', () => {
    const r = recorder();
    const s = new Segmenter(r.events);
    run(s, [[quiet, 600]]);
    s.teacherSpeaking = true;
    s.strictEcho = true;
    run(s, [[() => tone(0.03), 1000]]); // rms ~0.021: quiet residual echo
    expect(r.log).toEqual([]);
    s.teacherSpeaking = false;
    run(s, [[() => tone(0.03), 400]]);
    expect(r.log).toEqual(['onset', 'confirm']);
  });

  it('waits longer after a question before deciding the answer is finished', () => {
    const r = recorder();
    const s = new Segmenter(r.events);
    s.endSilenceMs = 1200;
    run(s, [
      [quiet, 400],
      [voice, 800],
      [quiet, 900], // thinking pause
      [voice, 600],
      [quiet, 1300],
    ]);
    expect(r.log).toEqual(['onset', 'confirm', 'final']);
    expect(r.chunks).toHaveLength(1);
  });

  it('splits long answers into chunks the resident recognizer can handle, at a pause when possible', () => {
    const r = recorder();
    const s = new Segmenter(r.events);
    const plan: [() => Float32Array, number][] = [[quiet, 400]];
    for (let i = 0; i < 6; i++) plan.push([voice, 1800], [quiet, 300]); // phrases with short pauses
    plan.push([quiet, 900]);
    run(s, plan);
    expect(r.log.filter((e) => e === 'chunk').length).toBeGreaterThanOrEqual(1);
    expect(r.log.at(-1)).toBe('final');
    for (const c of r.chunks) expect(c.seconds).toBeLessThanOrEqual(9.01);
  });

  it('forces a split with overlap when there is no pause', () => {
    const r = recorder();
    const s = new Segmenter(r.events);
    run(s, [
      [quiet, 400],
      [voice, 12000],
      [quiet, 900],
    ]);
    expect(r.chunks[0]).toMatchObject({ final: false });
    expect(r.chunks[0].seconds).toBeCloseTo(9, 1);
    expect(r.chunks.at(-1)!.final).toBe(true);
  });

  it('always closes a confirmed utterance with a final chunk, flushes on request and resets cleanly', () => {
    const r = recorder();
    const s = new Segmenter(r.events);
    run(s, [
      [quiet, 400],
      [voice, 600],
    ]);
    s.flush();
    expect(r.log).toEqual(['onset', 'confirm', 'final']);
    run(s, [[voice, 400]]);
    s.reset();
    run(s, [[quiet, 2000]]);
    expect(r.log).toEqual(['onset', 'confirm', 'final', 'onset', 'confirm']);
  });
});

describe('local intent', () => {
  it('recognizes short control phrases without a model', () => {
    expect(controlIntent('Pause.')).toBe('pause');
    expect(controlIntent('okay, hold on please')).toBe('pause');
    expect(controlIntent('Go on')).toBe('resume');
    expect(controlIntent('Can you repeat that?')).toBe('repeat');
    expect(controlIntent('a bit slower please')).toBe('slower');
    expect(controlIntent('back to my work')).toBe('back');
    expect(controlIntent("That's my answer")).toBe('done');
    expect(controlIntent("Let's move on")).toBe('next');
  });
  it('never treats real content as a control phrase', () => {
    expect(controlIntent('Wait, why do both sides need to match?')).toBeUndefined();
    expect(controlIntent('I think it is six because six times six is thirty six')).toBeUndefined();
    expect(controlIntent('stop the rotation but keep it orbiting')).toBeUndefined();
  });
  it('spots acknowledgements and questions', () => {
    expect(isBackchannel('Mm-hmm')).toBe(true);
    expect(isBackchannel('Okay.')).toBe(true);
    expect(isBackchannel('Okay, but why?')).toBe(false);
    expect(isQuestion('Wait, why do both sides need to match')).toBe(true);
    expect(isQuestion('I divided by two')).toBe(false);
  });
  it('measures how much of a transcript repeats what Atlas was saying', () => {
    const atlas = 'Two rows of eighteen make thirty six, but the top edge is eighteen long.';
    expect(echoOverlap('two rows of eighteen make thirty six', atlas)).toBeGreaterThan(0.8);
    expect(echoOverlap('why do both sides need to match', atlas)).toBeLessThan(0.3);
    expect(echoOverlap('yes', atlas)).toBe(0);
  });
  it('estimates the words heard from the playback position', () => {
    const text = 'Two rows of eighteen make thirty six.';
    expect(heardPrefix(text, 0, 3)).toBe('');
    expect(heardPrefix(text, 1.5, 3)).toBe('Two rows of');
    expect(heardPrefix(text, 3, 3)).toBe(text);
  });
});

describe('downsampler', () => {
  it('turns one second at 48 kHz or 44.1 kHz into 50 frames of 20 ms at 16 kHz, preserving level', async () => {
    const { Downsampler } = await import('../../apps/web/src/classroom/voice/segmenter');
    for (const rate of [48000, 44100]) {
      const input = new Float32Array(rate).fill(0.25);
      const frames: Float32Array[] = [];
      const d = new Downsampler();
      // Feed in uneven pieces, as browsers deliver 10 ms blocks.
      for (let i = 0; i < input.length; i += 441) d.push(input.subarray(i, i + 441), rate, (f) => frames.push(new Float32Array(f)));
      // A non-integer ratio (44.1 kHz) can land one sample short of the 50th frame.
      expect(frames.length).toBeGreaterThanOrEqual(49);
      expect(frames.length).toBeLessThanOrEqual(50);
      expect(frames[10][5]).toBeCloseTo(0.25, 5);
    }
  });
});

describe('voice segmenter fixes from the 14 December audit', () => {
  it('reports "not hearing" by the time a false start or a final chunk is announced (V4)', () => {
    const seen: boolean[] = [];
    const s: Segmenter = new Segmenter({
      onset: () => {},
      confirm: () => {},
      revert: () => seen.push(s.hearing),
      chunk: (_pcm, final) => final && seen.push(s.hearing),
    });
    run(s, [
      [quiet, 600],
      [voice, 140],
      [quiet, 900],
      [voice, 800],
      [quiet, 900],
    ]);
    expect(seen).toEqual([false, false]);
  });

  it('dates the onset back to the first voiced frame', () => {
    let ago = -1;
    const s = new Segmenter({ onset: (ms) => (ago = ms), confirm: () => {}, revert: () => {}, chunk: () => {} });
    run(s, [
      [quiet, 400],
      [voice, 300],
    ]);
    expect(ago).toBeGreaterThanOrEqual(100);
    expect(ago).toBeLessThan(140);
  });

  it('learns a steady noisy room instead of producing endless utterances (V8)', () => {
    const r = recorder();
    const s = new Segmenter(r.events);
    run(s, [
      [quiet, 600],
      [() => tone(0.025), 15000], // a fan or TV at about -37 dBFS
    ]);
    const utterances = r.log.filter((e) => e === 'final').length;
    expect(utterances).toBeLessThanOrEqual(1);
    expect(s.noiseFloor).toBeGreaterThan(0.012);
    // Speech well above the noise is still heard.
    r.log.length = 0;
    run(s, [
      [voice, 900],
      [() => tone(0.025), 1500],
    ]);
    expect(r.log).toEqual(['onset', 'confirm', 'final']);
  });

  it('does not let leaked echo keep a short cough going long enough to interrupt Atlas (V5)', () => {
    const r = recorder();
    const s = new Segmenter(r.events);
    run(s, [[quiet, 600]]);
    s.teacherSpeaking = true;
    s.strictEcho = true;
    run(s, [
      [() => tone(0.02), 400], // residual echo of Atlas
      [voice, 140], // a cough
      [() => tone(0.02), 1500],
    ]);
    expect(r.log).not.toContain('confirm');
  });

  it('sends nothing for a final piece that is only silence after a split (V16)', () => {
    const r = recorder();
    const s = new Segmenter(r.events);
    run(s, [
      [quiet, 400],
      [voice, 7400],
      [quiet, 1000],
    ]);
    expect(r.log).toEqual(['onset', 'confirm', 'chunk', 'final']);
    expect(r.chunks.at(-1)!.seconds).toBe(0);
  });
});

describe('speech rules from the 14 December audit', () => {
  const atlas = 'Two rows of eighteen make thirty six, but the top edge is eighteen long.';
  it('treats only a near-exact repeat of Atlas as echo (V2)', () => {
    expect(isEcho('two rows of eighteen make thirty six', atlas)).toBe(true);
    expect(isEcho('There are eighteen tiles along the top edge', atlas)).toBe(false);
    expect(isEcho('Why do two rows of eighteen make thirty six?', atlas)).toBe(false);
    expect(isEcho('Wait, why is the top edge eighteen long?', atlas)).toBe(false);
    expect(isEcho('eighteen tiles', atlas)).toBe(false);
  });
  it('recognizes fillers and recognizer inventions (V3)', () => {
    for (const t of ['Hmm.', 'Um', 'Thank you.', 'you', 'Thanks for watching!']) expect(isFiller(t)).toBe(true);
    for (const t of ['Six', 'Hmm, is it six?', 'Thank you, I get it now']) expect(isFiller(t)).toBe(false);
  });
  it('recognizes confusion and tentative answers (V11)', () => {
    expect(isConfusion("I don't get it")).toBe(true);
    expect(isConfusion("I'm confused about the edges")).toBe(true);
    expect(isConfusion('I divided by two')).toBe(false);
    expect(looksLikeAnswer('Eighteen?')).toBe(true);
    expect(looksLikeAnswer('Is it 6?')).toBe(true);
    expect(looksLikeAnswer('Why do both sides need to match?')).toBe(false);
  });
});
