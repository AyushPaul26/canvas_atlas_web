// Continuous, interruptible listening for the personal classroom.
// mic (echo-cancelled) -> AudioWorklet at 16 kHz -> Segmenter -> local recognizer -> utterances.
// Audio stays on this computer: it goes only to the loopback speech helper, and nothing is stored.
import { Downsampler, Segmenter } from './segmenter';
import { floatToPcm16, mergeTranscript, RECOGNITION_RATE } from '../../../../../packages/voice/src/transcript';
import { echoOverlap } from '../../../../../packages/teacher/src/live/intent';
import { transcribePcm } from '../speech';
import { duck, unduck } from '../audio/narrator';
import { mark } from '../timing';

export type VoiceState = 'off' | 'starting' | 'listening' | 'hearing' | 'transcribing' | 'muted';
export type Utterance = { id: number; text: string; interrupted: boolean; duringTeacher: boolean };
export type VoiceHandlers = {
  onState: (state: VoiceState) => void;
  onUtterance: (utterance: Utterance) => void;
  /** Confirmed speech while Atlas talks: stop the teacher now. */
  onInterrupt: () => void;
  /** An interruption turned out to be Atlas's own voice or noise: the teacher may continue. */
  onFalseInterrupt: () => void;
  onDraft: (text: string) => void;
  onError: (message: string) => void;
  teacherSpeaking: () => boolean;
  /** What Atlas is saying right now, to recognise its own voice coming back through the speakers. */
  echoReference: () => string;
};

// Downsample to 16 kHz with a box filter and post 20 ms frames to the main thread.
const WORKLET = `
class AtlasCapture extends AudioWorkletProcessor {
  constructor() { super(); this.ratio = sampleRate / ${RECOGNITION_RATE}; this.pos = 0; this.sum = 0; this.n = 0; this.out = new Float32Array(320); this.i = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let k = 0; k < ch.length; k++) {
      this.sum += ch[k]; this.n++; this.pos += 1;
      if (this.pos >= this.ratio) {
        this.pos -= this.ratio; this.out[this.i++] = this.sum / this.n; this.sum = 0; this.n = 0;
        if (this.i === 320) { this.port.postMessage(this.out, [this.out.buffer]); this.out = new Float32Array(320); this.i = 0; }
      }
    }
    return true;
  }
}
registerProcessor('atlas-capture', AtlasCapture);`;

/** The subset of WebCodecs AudioData used here. */
type AudioFrame = {
  numberOfFrames: number;
  sampleRate: number;
  copyTo: (destination: Float32Array, options: { planeIndex: number; format: string }) => void;
  close: () => void;
};
type TrackProcessor = new (init: { track: MediaStreamTrack }) => { readable: ReadableStream<AudioFrame> };

type Pending = {
  id: number;
  parts: Promise<string>[];
  duringTeacher: boolean;
  interrupted: boolean;
  calibration: boolean;
  reference: string;
};

export class VoiceSession {
  private stream?: MediaStream;
  private context?: AudioContext;
  private node?: AudioWorkletNode;
  private reader?: ReadableStreamDefaultReader<AudioFrame>;
  private segmenter: Segmenter;
  private state: VoiceState = 'off';
  private muted = false;
  private calibrating = false;
  private echoHits = 0;
  private current?: Pending;
  private sequence = 0;
  private requests = new AbortController();
  private transcribing = 0;
  /** False when the browser did not apply echo cancellation. */
  echoCancellation = true;

  constructor(private h: VoiceHandlers) {
    this.segmenter = new Segmenter({
      onset: () => this.onset(),
      confirm: () => this.confirm(),
      revert: () => this.revert(),
      chunk: (pcm, final, info) => this.chunk(pcm, final, info.endedAgoMs),
    });
  }

  get echoSuspected() {
    return this.segmenter.strictEcho;
  }

  private set(state: VoiceState) {
    if (this.state === state) return;
    this.state = state;
    this.h.onState(state);
  }

  private idle() {
    this.set(this.muted ? 'muted' : this.segmenter.hearing ? 'hearing' : this.transcribing ? 'transcribing' : 'listening');
  }

  async start() {
    if (this.state !== 'off') return;
    this.set('starting');
    this.requests = new AbortController();
    const base = { channelCount: 1, noiseSuppression: true, autoGainControl: true };
    try {
      try {
        // "all" asks Chrome to cancel everything the computer plays, including Atlas. Older browsers reject it.
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: { ...base, echoCancellation: { ideal: 'all' } as unknown as ConstrainBoolean },
        });
      } catch (e) {
        if (['NotAllowedError', 'NotFoundError', 'SecurityError'].includes((e as DOMException).name)) throw e;
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { ...base, echoCancellation: true } });
      }
      const track = this.stream.getAudioTracks()[0];
      const applied = track.getSettings().echoCancellation as unknown;
      this.echoCancellation = applied !== false;
      if (!this.echoCancellation) this.segmenter.strictEcho = true;
      track.addEventListener(
        'ended',
        () => {
          this.stop();
          this.h.onError('The microphone disconnected. Reconnect it and start voice conversation again, or type.');
        },
        { once: true },
      );
      // Chrome and Edge can read microphone frames straight from the track, independent of the speakers.
      // Other browsers use an AudioWorklet, which needs a working audio output to keep processing.
      const Processor = (globalThis as unknown as { MediaStreamTrackProcessor?: TrackProcessor }).MediaStreamTrackProcessor;
      if (Processor) this.read(new Processor({ track }).readable);
      else await this.worklet(this.stream);
      this.idle();
    } catch (e) {
      this.stop();
      const name = (e as DOMException).name;
      throw Error(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Microphone permission was denied. Allow it in the browser address bar, or type instead.'
          : name === 'NotFoundError'
            ? 'No microphone was found. Connect one, or type instead.'
            : 'The microphone could not start. You can type instead.',
        { cause: e },
      );
    }
  }

  private read(readable: ReadableStream<AudioFrame>) {
    const reader = readable.getReader();
    this.reader = reader;
    const down = new Downsampler();
    void (async () => {
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done || !value) break;
          try {
            const samples = new Float32Array(value.numberOfFrames);
            value.copyTo(samples, { planeIndex: 0, format: 'f32-planar' });
            down.push(samples, value.sampleRate, (frame) => this.frame(frame));
          } finally {
            value.close();
          }
        }
      } catch {
        // The track stopped or the session ended.
      }
    })();
  }

  private async worklet(stream: MediaStream) {
    this.context = new AudioContext();
    await this.context.resume();
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    try {
      await this.context.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const source = this.context.createMediaStreamSource(stream);
    this.node = new AudioWorkletNode(this.context, 'atlas-capture');
    const silent = this.context.createGain();
    silent.gain.value = 0;
    source.connect(this.node).connect(silent).connect(this.context.destination);
    this.node.port.onmessage = (event: MessageEvent<Float32Array>) => this.frame(event.data);
  }

  private frame(samples: Float32Array) {
    if (this.muted || this.state === 'off') return;
    this.segmenter.teacherSpeaking = this.h.teacherSpeaking();
    this.segmenter.push(samples);
  }

  private onset() {
    mark('speech.onset');
    this.current = {
      id: ++this.sequence,
      parts: [],
      duringTeacher: this.h.teacherSpeaking(),
      interrupted: false,
      calibration: this.calibrating,
      reference: this.h.echoReference(),
    };
    // Lower Atlas straight away. It returns to full volume if this turns out to be a cough or an echo.
    if (this.current.duringTeacher && !this.calibrating) duck();
    this.set('hearing');
  }

  private confirm() {
    mark('speech.confirm');
    const u = this.current;
    if (!u) return;
    if (u.calibration) {
      this.echoHits++;
      return;
    }
    if (u.duringTeacher || this.h.teacherSpeaking()) {
      u.interrupted = true;
      this.h.onInterrupt();
      mark('audio.stopped');
    }
    unduck();
  }

  private revert() {
    mark('speech.revert');
    unduck();
    this.current = undefined;
    this.idle();
  }

  private transcribe(pcm: Float32Array) {
    // Very short pieces carry no words and the helper rejects them.
    if (pcm.length < RECOGNITION_RATE * 0.15) return Promise.resolve('');
    return transcribePcm(floatToPcm16(pcm), this.requests.signal).then(
      (r) => r.text,
      (e: Error) => {
        if (!this.requests.signal.aborted) this.h.onError(e.message);
        return '';
      },
    );
  }

  private chunk(pcm: Float32Array, final: boolean, endedAgoMs: number) {
    const u = this.current;
    if (!u) return;
    u.parts.push(this.transcribe(pcm));
    if (!final) {
      void Promise.all(u.parts).then((texts) => {
        if (this.current === u) this.h.onDraft(texts.reduce(mergeTranscript, ''));
      });
      return;
    }
    mark('speech.end', performance.now() - endedAgoMs);
    this.current = undefined;
    this.transcribing++;
    this.idle();
    void Promise.all(u.parts)
      .then((texts) => {
        if (this.state === 'off') return;
        const text = texts.reduce(mergeTranscript, '').trim();
        mark('transcript.final');
        if (u.calibration) return;
        const reference = u.reference + ' ' + this.h.echoReference();
        const echo = u.duringTeacher && echoOverlap(text, reference) > 0.6;
        if (!text || echo) {
          // Atlas heard itself (or nothing intelligible). Be stricter from now on and let it carry on.
          if (echo) this.segmenter.strictEcho = true;
          if (u.interrupted) this.h.onFalseInterrupt();
          return;
        }
        this.h.onUtterance({ id: u.id, text, interrupted: u.interrupted, duringTeacher: u.duringTeacher });
      })
      .finally(() => {
        this.transcribing--;
        if (this.state !== 'off') this.idle();
      });
  }

  /**
   * Play a short line while listening, to find out whether the microphone hears Atlas through the speakers.
   * Returns true when echo was detected; the detector then stays stricter while Atlas talks.
   */
  async calibrate(play: () => Promise<unknown>) {
    this.calibrating = true;
    this.echoHits = 0;
    try {
      await play();
    } finally {
      this.calibrating = false;
    }
    if (this.echoHits > 0) this.segmenter.strictEcho = true;
    return this.echoHits > 0;
  }

  /** Allow longer thinking pauses after Atlas asks a question. */
  setAwaitingAnswer(waiting: boolean) {
    this.segmenter.endSilenceMs = waiting ? 1200 : 700;
  }

  /** Finish the current utterance now. */
  flush() {
    this.segmenter.flush();
  }

  mute(muted: boolean) {
    if (this.state === 'off' || this.muted === muted) return;
    this.muted = muted;
    if (muted) {
      this.segmenter.reset();
      this.current = undefined;
      unduck();
    }
    this.stream?.getAudioTracks().forEach((t) => (t.enabled = !muted));
    this.idle();
  }

  stop() {
    this.requests.abort();
    this.segmenter.reset();
    this.current = undefined;
    void this.reader?.cancel().catch(() => {});
    this.reader = undefined;
    if (this.node) this.node.port.onmessage = null;
    this.node?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {});
    this.node = undefined;
    this.stream = undefined;
    this.context = undefined;
    this.muted = false;
    unduck();
    this.set('off');
  }
}
