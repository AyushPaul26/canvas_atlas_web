// The reel's music and small sounds, made in the browser with Web Audio: soft chords, a plucked line and a light pulse.
// It steps back while the teacher speaks. Everything also goes to the recorder when a video is being saved.
const CHORDS = [
  [220, 261.63, 329.63, 392],
  [174.61, 220, 261.63, 329.63],
  [261.63, 329.63, 392, 493.88],
  [196, 246.94, 293.66, 392],
];
const BEAT = 60 / 96;

export class Score {
  private readonly context: AudioContext;
  /** Everything the score plays: the speakers and a recording both take it from here. */
  private readonly out: GainNode;
  private readonly speakers: GainNode;
  private readonly music: GainNode;
  private timer: ReturnType<typeof setInterval> | undefined;
  private next = 0;
  private step = 0;
  private readonly noise: AudioBuffer;
  constructor(context: AudioContext) {
    this.context = context;
    this.out = context.createGain();
    this.speakers = context.createGain();
    this.out.connect(this.speakers).connect(context.destination);
    this.music = context.createGain();
    this.music.gain.value = 0.0001;
    this.music.connect(this.out);
    this.noise = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  /** Also sends the sound to a recording. Returns how to stop that. */
  tap(node: AudioNode) {
    this.out.connect(node);
    return () => this.out.disconnect(node);
  }
  play() {
    if (this.timer) return;
    this.next = this.context.currentTime + 0.06;
    this.level(0.5);
    this.timer = setInterval(() => {
      // Notes are placed a little ahead, so a busy page never makes the music stumble.
      while (this.next < this.context.currentTime + 0.35) {
        this.bar(this.next, this.step++);
        this.next += BEAT / 2;
      }
    }, 90);
  }
  pause() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.level(0.0001, 0.12);
  }
  restart() {
    this.step = 0;
  }
  speaking(on: boolean) {
    if (this.timer) this.level(on ? 0.17 : 0.5);
  }
  /** Silences the speakers only: a video saved meanwhile still has its music. */
  mute(on: boolean) {
    this.speakers.gain.setTargetAtTime(on ? 0 : 1, this.context.currentTime, 0.03);
  }
  private level(value: number, pace = 0.18) {
    this.music.gain.setTargetAtTime(value, this.context.currentTime, pace);
  }
  private note(at: number, frequency: number, length: number, volume: number, type: OscillatorType, to: AudioNode = this.music) {
    const o = this.context.createOscillator(),
      g = this.context.createGain();
    o.type = type;
    o.frequency.value = frequency;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(volume, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g).connect(to);
    o.start(at);
    o.stop(at + length + 0.05);
  }
  private hiss(at: number, length: number, volume: number, from: number, to: number, out: AudioNode) {
    const s = this.context.createBufferSource(),
      f = this.context.createBiquadFilter(),
      g = this.context.createGain();
    s.buffer = this.noise;
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + length);
    g.gain.setValueAtTime(volume, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    s.connect(f).connect(g).connect(out);
    s.start(at);
    s.stop(at + length);
  }
  private bar(at: number, step: number) {
    const chord = CHORDS[Math.floor(step / 8) % 4],
      k = step % 8;
    if (k === 0) for (const f of chord) this.note(at, f, BEAT * 4.2, 0.05, 'triangle');
    if (k % 4 === 0) this.note(at, chord[0] / 2, BEAT * 1.7, 0.16, 'sine');
    this.note(at, chord[[0, 2, 1, 3, 2, 3, 1, 2][k]] * 2, BEAT * 0.9, k % 2 ? 0.045 : 0.07, 'sine');
    if (step >= 16 && k % 2 === 1) this.hiss(at, 0.05, 0.035, 7000, 6000, this.music);
  }
  whoosh() {
    this.hiss(this.context.currentTime, 0.4, 0.09, 500, 3200, this.out);
  }
  right() {
    const t = this.context.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.note(t + i * 0.08, f, 0.5, 0.16, 'triangle', this.out));
  }
  wrong() {
    const t = this.context.currentTime;
    [330, 262].forEach((f, i) => this.note(t + i * 0.14, f, 0.35, 0.13, 'triangle', this.out));
  }
  tick() {
    this.note(this.context.currentTime, 1200, 0.06, 0.05, 'square', this.out);
  }
  close() {
    this.pause();
    setTimeout(() => {
      this.out.disconnect();
      this.speakers.disconnect();
    }, 400);
  }
}
