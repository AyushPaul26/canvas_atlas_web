import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Timer, X } from 'lucide-react';
import type { Statement } from './game';

export const BONUS_SECONDS = 30;
export const BONUS_POINTS = 25;

/**
 * The bonus round: is each statement a fact or a myth? Tap, press an arrow key or swipe. It is for speed and fun, so a
 * slip here is shown but never written to the mistake memory, and the clock can be left out.
 */
export function Bonus({ cards, react, done }: { cards: Statement[]; react: (right: boolean) => void; done: (right: number, played: boolean) => void }) {
  const [state, set] = useState<'ready' | 'play'>('ready');
  const [clock, setClock] = useState(true);
  const [left, tick] = useState(BONUS_SECONDS);
  const [at, move] = useState(0);
  const [right, count] = useState(0);
  const [said, say] = useState<boolean>();
  const card = useRef<HTMLDivElement>(null),
    start = useRef<HTMLButtonElement>(null),
    ended = useRef(false),
    from = useRef<number | undefined>(undefined);
  const now = cards[at];

  const finish = useCallback(
    (n: number, played = true) => {
      if (ended.current) return;
      ended.current = true;
      done(n, played);
    },
    [done],
  );
  const judge = useCallback(
    (fact: boolean) => {
      if (state !== 'play' || said !== undefined || !now) return;
      const ok = fact === now.fact;
      say(ok);
      react(ok);
      if (ok) count((n) => n + 1);
    },
    [state, said, now, react],
  );
  useEffect(() => start.current?.focus({ preventScroll: true }), []);
  // A right answer moves on at once. A wrong one stays long enough to read, and the clock waits for both.
  useEffect(() => {
    if (said === undefined) return;
    const wait = setTimeout(
      () => {
        say(undefined);
        if (at + 1 >= cards.length) finish(right);
        else move(at + 1);
      },
      said ? 650 : 1900,
    );
    return () => clearTimeout(wait);
  }, [said, at, cards.length, right, finish]);
  useEffect(() => {
    if (state !== 'play' || !clock || said !== undefined) return;
    if (left <= 0) {
      finish(right);
      return;
    }
    const wait = setTimeout(() => tick(left - 1), 1000);
    return () => clearTimeout(wait);
  }, [state, clock, said, left, right, finish]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft') judge(false);
      if (e.key === 'ArrowRight') judge(true);
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [judge]);

  const lean = (x: number) => {
    if (card.current) card.current.style.transform = x ? `translateX(${x}px) rotate(${x / 16}deg)` : '';
  };
  const drop = (x: number, pick: boolean) => {
    if (from.current === undefined) return;
    const by = x - from.current;
    from.current = undefined;
    lean(0);
    if (pick && Math.abs(by) > 80) judge(by > 0);
  };
  if (state === 'ready')
    return (
      <div className="gameEnd">
        <h2>Bonus round: fact or myth?</h2>
        <p>
          Earn {BONUS_POINTS} points per correct answer. Swipe right for a fact, left for a myth, or use the arrow keys.
        </p>
        <div className="gameGo">
          <button ref={start} className="primary large" onClick={() => set('play')}>
            <Timer /> Start the clock ({BONUS_SECONDS}s)
          </button>
          <button
            className="outline"
            onClick={() => {
              setClock(false);
              set('play');
            }}
          >
            Play without the clock
          </button>
          <button className="outline" onClick={() => finish(0, false)}>
            Skip
          </button>
        </div>
      </div>
    );
  return (
    <div className="bonus">
      <div className="bonusTop">
        <span>
          {at + 1} of {cards.length}
        </span>
        {clock && (
          <span className={'bonusClock' + (left <= 5 ? ' low' : '')} role="timer" aria-label={left + ' seconds left'}>
            <i style={{ width: (left / BONUS_SECONDS) * 100 + '%' }} />
          </span>
        )}
        <span>{right} right</span>
      </div>
      <div
        ref={card}
        className={'bonusCard' + (said === undefined ? '' : said ? ' good' : ' bad')}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button || said !== undefined) return;
          from.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => e.isPrimary && from.current !== undefined && lean(e.clientX - from.current)}
        onPointerUp={(e) => e.isPrimary && drop(e.clientX, true)}
        onLostPointerCapture={(e) => e.isPrimary && drop(e.clientX, false)}
      >
        <p key={at}>{now.text}</p>
        <b aria-live="polite">{said === undefined ? '' : (said ? 'Yes! ' : 'Not quite. ') + (now.fact ? 'It is a fact.' : 'It is a myth.')}</b>
      </div>
      <div className="bonusPick">
        <button className="myth" disabled={said !== undefined} onClick={() => judge(false)}>
          <X /> Myth
        </button>
        <button className="true" disabled={said !== undefined} onClick={() => judge(true)}>
          <Check /> Fact
        </button>
      </div>
    </div>
  );
}
