// The quiz game's small sounds, made with Web Audio: nothing to download, and silent when audio is not available.
let context: AudioContext | undefined;
const TUNES = {
  right: [523.25, 659.25, 783.99],
  streak: [523.25, 659.25, 783.99, 1046.5, 1318.5],
  wrong: [311.13, 233.08],
  pop: [880],
  clue: [659.25, 987.77],
  beaten: [392, 523.25, 659.25, 783.99, 1046.5],
  win: [523.25, 523.25, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.5],
};
export function chime(kind: keyof typeof TUNES) {
  try {
    context ??= new AudioContext();
    void context.resume();
    const at = context.currentTime;
    TUNES[kind].forEach((f, i) => {
      const o = context!.createOscillator(),
        g = context!.createGain(),
        t = at + i * (kind === 'wrong' ? 0.2 : 0.085);
      o.type = kind === 'wrong' ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(f, t);
      if (kind === 'wrong') o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.3);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(kind === 'wrong' ? 0.05 : 0.13, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      o.connect(g).connect(context!.destination);
      o.start(t);
      o.stop(t + 0.42);
    });
  } catch {
    // No audio device, or audio is blocked: the game is played without sound.
  }
}
