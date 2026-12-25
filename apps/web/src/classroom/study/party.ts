// What bursts, flies and jumps in the quiz game. Decoration only: nothing here is needed to play, and nothing moves for
// a student who asked their device for less motion.
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLOURS = ['#ffd36b', '#5fe0a0', '#ff8fc0', '#7db4ff', '#ffb45c', '#b18cff'];

function bit(stage: HTMLElement, name: string, text = '') {
  const el = document.createElement('span');
  el.className = name;
  el.textContent = text;
  el.setAttribute('aria-hidden', 'true');
  stage.append(el);
  return el;
}
const play = (el: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) =>
  el
    .animate(frames, options)
    .finished.catch(() => {})
    .then(() => el.remove());

/** Confetti from the middle of the world. */
export function confetti(stage: HTMLElement | null, many = 18) {
  if (!stage || still()) return;
  const { width, height } = stage.getBoundingClientRect();
  for (let i = 0; i < many; i++) {
    const el = bit(stage, 'gameBit');
    el.style.background = COLOURS[i % COLOURS.length];
    const a = Math.random() * Math.PI * 2,
      far = (0.18 + Math.random() * 0.4) * Math.min(width, 900);
    const x = Math.cos(a) * far,
      y = Math.sin(a) * far * 0.55 - height * 0.22;
    void play(
      el,
      [
        { transform: 'translate(0,0) scale(.4)', opacity: 1 },
        { transform: `translate(${x}px,${y}px) rotate(${Math.random() * 500}deg)`, opacity: 1, offset: 0.45, easing: 'ease-in' },
        { transform: `translate(${x * 1.25}px,${y + height * 0.65}px) rotate(${Math.random() * 1200}deg)`, opacity: 0 },
      ],
      { duration: 1300 + Math.random() * 900, easing: 'cubic-bezier(.1,.8,.4,1)' },
    );
  }
}
/** A few words or a picture that float up from the world. */
export function float(stage: HTMLElement | null, text: string, x = 50) {
  if (!stage || still()) return;
  const el = bit(stage, 'gameFloat', text);
  el.style.left = x + '%';
  void play(
    el,
    [
      { transform: 'translate(-50%,20px) scale(.5)', opacity: 0 },
      { transform: 'translate(-50%,-20px) scale(1.15)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%,-90px) scale(1)', opacity: 0 },
    ],
    { duration: 1300, easing: 'ease-out' },
  );
}
/** The world answers a tap with a little squash. */
export function squash(stage: HTMLElement | null) {
  if (!stage || still()) return;
  stage.querySelector('.world[role=img]')?.animate(
    [{ transform: 'none' }, { transform: 'scale(1.03,.96)' }, { transform: 'scale(.98,1.03)' }, { transform: 'none' }],
    { duration: 360, easing: 'ease-out' },
  );
}
/** Throws a picture from where it is into the world, so the student sees what they gave it. */
export async function fly(stage: HTMLElement | null, icon: string, from: DOMRect) {
  if (!stage || still()) return;
  const to = stage.getBoundingClientRect();
  const el = bit(stage.parentElement!, 'gameFly', icon);
  const x = from.left + from.width / 2,
    y = from.top + from.height / 2,
    tx = to.left + to.width / 2,
    ty = to.top + to.height * 0.62;
  await play(
    el,
    [
      { left: x + 'px', top: y + 'px', transform: 'scale(1)' },
      { left: (x + tx) / 2 + 'px', top: Math.min(y, ty) - 70 + 'px', transform: 'scale(1.7) rotate(160deg)' },
      { left: tx + 'px', top: ty + 'px', transform: 'scale(.5) rotate(360deg)', opacity: 0.4 },
    ],
    { duration: 620, easing: 'ease-in-out' },
  );
}
/** A short buzz on phones that can. */
export const buzz = (right: boolean) => {
  try {
    navigator.vibrate?.(right ? 25 : [50, 40, 70]);
  } catch {
    // Not every browser allows it.
  }
};
