// Turns a continuous 16 kHz microphone stream into utterances. Pure logic, no browser APIs, so it is
// unit-tested with synthetic audio. Adapted from the desktop LocalSpeechPipeline energy detector,
// with barge-in in place of muting the microphone while the teacher speaks.
import { MAX_WINDOW_SECONDS, RECOGNITION_RATE } from '../../../../../packages/voice/src/transcript';

export type SegmenterEvents = {
  /** Possible start of speech, first heard `startedAgoMs` ago. The session lowers the teacher's volume. */
  onset: (startedAgoMs: number) => void;
  /** Enough voiced audio to count as real speech. Interrupts the teacher. */
  confirm: () => void;
  /** The sound ended before it was confirmed (cough, click, short "mm"). The teacher continues. */
  revert: () => void;
  /** Audio to transcribe. Long speech arrives in several chunks; the last has final = true. */
  chunk: (pcm: Float32Array, final: boolean, info: { utterance: number; voicedMs: number; endedAgoMs: number }) => void;
};

export type SegmenterOptions = {
  rate?: number;
  onsetMs?: number;
  confirmMs?: number;
  confirmWhileTeacherMs?: number;
  endSilenceMs?: number;
  preRollMs?: number;
  softChunkSeconds?: number;
  maxChunkSeconds?: number;
};

type Active = {
  id: number;
  chunk: Float32Array[];
  chunkSamples: number;
  chunkVoicedMs: number;
  totalSamples: number;
  voicedMs: number;
  quietMs: number;
  confirmed: boolean;
};

const HISTORY = 250; // 5 s of 20 ms frames
const FLOOR_MAX = 0.03; // about -30 dBFS: louder steady noise than this is a very loud room

export class Segmenter {
  /** True while Atlas is speaking: thresholds rise so residual echo does not count as the student. */
  teacherSpeaking = false;
  /** Set when the start-up check heard Atlas through the microphone. */
  strictEcho = false;
  /** Silence that ends an utterance. Longer after a question so the student can think mid-answer. */
  endSilenceMs: number;
  private readonly rate: number;
  private readonly o: Required<Omit<SegmenterOptions, 'endSilenceMs' | 'rate'>>;
  private floor = 0.003;
  private candidateMs = 0;
  private preRoll: Float32Array[] = [];
  private active: Active | undefined;
  private sequence = 0;
  private levels = new Float32Array(HISTORY);
  private filled = 0;
  private cursor = 0;

  constructor(
    private events: SegmenterEvents,
    options: SegmenterOptions = {},
  ) {
    this.rate = options.rate ?? RECOGNITION_RATE;
    this.endSilenceMs = options.endSilenceMs ?? 700;
    this.o = {
      onsetMs: options.onsetMs ?? 100,
      confirmMs: options.confirmMs ?? 220,
      confirmWhileTeacherMs: options.confirmWhileTeacherMs ?? 400,
      preRollMs: options.preRollMs ?? 300,
      softChunkSeconds: options.softChunkSeconds ?? 7,
      maxChunkSeconds: options.maxChunkSeconds ?? MAX_WINDOW_SECONDS,
    };
  }

  get hearing() {
    return !!this.active;
  }

  /** Background level used for thresholds (for tests and diagnostics). */
  get noiseFloor() {
    return this.floor;
  }

  push(frame: Float32Array) {
    if (!frame.length) return;
    const ms = (frame.length * 1000) / this.rate;
    let sum = 0;
    for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
    const rms = Math.sqrt(sum / frame.length);
    this.learn(rms);
    const gate = this.teacherSpeaking ? (this.strictEcho ? 3 : 1.8) : 1;
    const onset = Math.max(0.012, this.floor * 3.5) * gate;
    const base = Math.max(0.006, this.floor * 2);
    // While Atlas talks, leaked echo must not keep a cough "voiced" long enough to interrupt.
    const release = this.teacherSpeaking ? Math.max(base * 1.4, onset * 0.6) : base;
    const a = this.active;
    if (!a) {
      const voiced = rms >= onset;
      this.preRoll.push(new Float32Array(frame));
      let kept = this.preRoll.reduce((n, f) => n + f.length, 0);
      while (this.preRoll.length > 1 && kept > (this.o.preRollMs * this.rate) / 1000) kept -= this.preRoll.shift()!.length;
      if (!voiced) {
        this.candidateMs = 0;
        // Learn the room's background noise only while Atlas is silent. Its echo is not background noise,
        // and absorbing it would stack on the raised threshold and make interrupting harder.
        if (!this.teacherSpeaking) this.floor = this.floor * 0.96 + Math.min(rms, FLOOR_MAX) * 0.04;
        return;
      }
      this.candidateMs += ms;
      if (this.candidateMs < this.o.onsetMs) return;
      const chunk = this.preRoll;
      this.preRoll = [];
      const samples = chunk.reduce((n, f) => n + f.length, 0);
      this.active = {
        id: ++this.sequence,
        chunk,
        chunkSamples: samples,
        chunkVoicedMs: this.candidateMs,
        totalSamples: samples,
        voicedMs: this.candidateMs,
        quietMs: 0,
        confirmed: false,
      };
      const startedAgoMs = this.candidateMs;
      this.candidateMs = 0;
      this.events.onset(startedAgoMs);
      this.checkConfirm();
      return;
    }
    a.chunk.push(new Float32Array(frame));
    a.chunkSamples += frame.length;
    a.totalSamples += frame.length;
    if (rms >= release) {
      a.voicedMs += ms;
      a.chunkVoicedMs += ms;
      a.quietMs = 0;
    } else a.quietMs += ms;
    this.checkConfirm();
    if (a.quietMs >= this.endSilenceMs || a.totalSamples >= this.rate * 30) {
      this.finish();
      return;
    }
    // Keep each chunk inside the recognizer's window: split at a pause after a while, or force it.
    const seconds = a.chunkSamples / this.rate;
    if (a.confirmed && seconds >= this.o.softChunkSeconds && a.quietMs >= 250) this.emitChunk(a, false, 0);
    else if (a.confirmed && seconds >= this.o.maxChunkSeconds) this.emitChunk(a, false, 0.5);
  }

  /** End the current utterance now (for example the student pressed Enter or said "done"). */
  flush() {
    if (this.active) this.finish();
  }

  /** Drop any speech in progress (muted, stopped, or teacher control changed). */
  reset() {
    this.active = undefined;
    this.preRoll = [];
    this.candidateMs = 0;
  }

  /**
   * Let the background level rise in a noisy room (fan, TV): every 0.5 s, if even the quietest tenth of the
   * last 5 s is above the floor, raise it a little. Speech has gaps between words, so it does not count.
   */
  private learn(rms: number) {
    if (this.teacherSpeaking) return;
    this.levels[this.cursor] = rms;
    this.cursor = (this.cursor + 1) % HISTORY;
    this.filled = Math.min(HISTORY, this.filled + 1);
    if (this.cursor % 25 || this.filled < 100) return;
    const sorted = Array.from(this.levels.subarray(0, this.filled)).sort((x, y) => x - y);
    const quiet = sorted[Math.floor(sorted.length * 0.1)];
    if (quiet > this.floor * 1.15) this.floor = Math.min(FLOOR_MAX, this.floor * 1.25, quiet);
  }

  private checkConfirm() {
    const a = this.active;
    if (!a || a.confirmed) return;
    if (a.voicedMs >= (this.teacherSpeaking ? this.o.confirmWhileTeacherMs : this.o.confirmMs)) {
      a.confirmed = true;
      this.events.confirm();
    }
  }

  private emitChunk(a: Active, final: boolean, overlapSeconds: number) {
    const pcm = new Float32Array(a.chunkSamples);
    let at = 0;
    for (const f of a.chunk) {
      pcm.set(f, at);
      at += f.length;
    }
    // Trailing silence beyond 200 ms adds recognition time without words. A final piece that holds only
    // silence (after a split) is sent empty: Whisper tends to invent words like "you" for silence.
    const trim = final ? Math.max(0, Math.floor(((a.quietMs - 200) * this.rate) / 1000)) : 0;
    const silent = final && a.chunkVoicedMs < 120;
    const audio = silent ? new Float32Array(0) : trim > 0 && trim < pcm.length ? pcm.subarray(0, pcm.length - trim) : pcm;
    const keep = Math.floor(overlapSeconds * this.rate);
    a.chunk = keep ? [pcm.slice(pcm.length - keep)] : [];
    a.chunkSamples = keep;
    a.chunkVoicedMs = 0;
    this.events.chunk(audio, final, {
      utterance: a.id,
      voicedMs: Math.round(a.voicedMs),
      endedAgoMs: final ? Math.round(a.quietMs) : 0,
    });
  }

  private finish() {
    const a = this.active!;
    // Clear the utterance first, so listeners see "not hearing" when they react to the events below.
    this.active = undefined;
    this.preRoll = [];
    this.candidateMs = 0;
    // A confirmed utterance always ends with a final chunk, even an empty one, so the session can finish it.
    if (a.confirmed) this.emitChunk(a, true, 0);
    else this.events.revert();
  }
}

/** Box-filter downsampler to 16 kHz frames of 20 ms. Mirrors the AudioWorklet fallback. */
export class Downsampler {
  private pos = 0;
  private sum = 0;
  private n = 0;
  private out: Float32Array;
  private i = 0;
  constructor(
    private target = RECOGNITION_RATE,
    private size = 320,
  ) {
    this.out = new Float32Array(size);
  }
  push(input: Float32Array, rate: number, emit: (frame: Float32Array) => void) {
    const ratio = Math.max(1, rate / this.target);
    for (let k = 0; k < input.length; k++) {
      this.sum += input[k];
      this.n++;
      this.pos += 1;
      if (this.pos < ratio) continue;
      this.pos -= ratio;
      this.out[this.i++] = this.sum / this.n;
      this.sum = 0;
      this.n = 0;
      if (this.i === this.size) {
        emit(this.out);
        this.out = new Float32Array(this.size);
        this.i = 0;
      }
    }
  }
}
