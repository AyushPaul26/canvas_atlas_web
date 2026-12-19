import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  Eye,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Target,
  TriangleAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Lesson, Prefs } from '../../../../../packages/protocol/src/classroom';
import type { Study } from '../../../../../packages/protocol/src/study';
import { speak } from '../store';
import { StepArt, artStep } from './StepArt';

type Card =
  | { kind: 'cover' }
  | { kind: 'idea'; i: number }
  | { kind: 'watch'; i: number }
  | { kind: 'quiz'; i: number }
  | { kind: 'end' };
const THEMES = ['ocean', 'sunset', 'forest', 'berry', 'violet'];
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/**
 * A lesson reel: full-screen cards, one idea each, read aloud and moving on by themselves like a phone reel. Tap the
 * right side or swipe for the next card, the left side to go back. Quick checks wait for an answer.
 */
/** Text in parts of at most `max` characters, cut at sentence ends where possible, then at words. */
export function speechParts(text: string, max = 500) {
  const parts: string[] = [];
  let current = '';
  const push = (piece: string) => {
    if ((current + ' ' + piece).trim().length <= max) current = (current + ' ' + piece).trim();
    else {
      if (current) parts.push(current);
      current = piece;
    }
  };
  for (const sentence of text.match(/[^.!?]+[.!?]*\s*/g) ?? [text]) {
    const s = sentence.trim();
    if (!s) continue;
    if (s.length <= max) push(s);
    else for (const word of s.split(/\s+/)) push(word.slice(0, max));
  }
  if (current) parts.push(current);
  return parts;
}

export function Reel({
  pack,
  lesson,
  prefs,
  made,
  close,
  notes,
}: {
  pack: Study;
  lesson: Lesson;
  prefs: Prefs;
  /** Who made the pack, shown on the last card. */
  made: string;
  close: () => void;
  notes: () => void;
}) {
  const cards: Card[] = [
    { kind: 'cover' },
    ...pack.ideas.map((_, i) => ({ kind: 'idea' as const, i })),
    ...pack.watch.map((_, i) => ({ kind: 'watch' as const, i })),
    ...pack.quiz.map((_, i) => ({ kind: 'quiz' as const, i })),
    { kind: 'end' },
  ];
  const [at, go] = useState(0);
  const [paused, pause] = useState(false);
  const [muted, mute] = useState(prefs.voice.provider === 'off');
  // A quick check's chosen option, or -1 once a think-first answer is revealed.
  const [chosen, choose] = useState<Record<number, number>>({});
  const [progress, setProgress] = useState(0);
  const closeButton = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null),
    leave = useRef(close);
  leave.current = close;
  const card = cards[Math.min(at, cards.length - 1)];
  const answered = card.kind !== 'quiz' || chosen[card.i] !== undefined;
  const graded = pack.quiz.filter((q) => q.options.length).length;
  const score = pack.quiz.filter((q, i) => q.options.length && chosen[i] === q.answer).length;
  const next = () => go((a) => Math.min(a + 1, cards.length - 1));
  const back = () => go((a) => Math.max(a - 1, 0));

  const narration = (() => {
    switch (card.kind) {
      case 'cover':
        return pack.title + '. ' + pack.summary;
      case 'idea': {
        const d = pack.ideas[card.i];
        return [d.title + '.', ...d.points, d.term && d.meaning ? d.term + ': ' + d.meaning : ''].join(' ');
      }
      case 'watch':
        return 'Watch out. ' + pack.watch[card.i].mistake + '. ' + pack.watch[card.i].fix;
      case 'quiz': {
        const q = pack.quiz[card.i];
        if (!answered) return q.question;
        const right = !q.options.length ? '' : chosen[card.i] === q.answer ? 'Correct! ' : 'Not quite. ';
        return right + q.why;
      }
      default:
        return (graded ? 'You got ' + score + ' of ' + graded + ' right. ' : 'Well done. ') + (pack.next ?? '');
    }
  })();
  // A card stays long enough to read when nobody taps, and until the voice has finished.
  const seconds = Math.max(card.kind === 'cover' ? 4.5 : 6, (words(narration) * 0.36) / prefs.pace + 1.2);

  useEffect(() => closeButton.current?.focus(), []);
  // Tell the lesson underneath that the reel is speaking, so voice conversation does not listen to it.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('atlas-reel', { detail: true }));
    return () => void window.dispatchEvent(new CustomEvent('atlas-reel', { detail: false }));
  }, []);
  useEffect(() => {
    const ctl = new AbortController();
    let spoken = muted || prefs.voice.provider === 'off';
    let moved = false;
    setProgress(0);
    if (paused) return () => ctl.abort();
    if (!spoken)
      // A long card is spoken in parts: one request to a voice may carry at most 600 characters, and a longer
      // card used to stay silent.
      (async () => {
        for (const part of speechParts(narration)) {
          if (ctl.signal.aborted) return;
          await speak(prefs.voice, part, prefs.pace, ctl.signal);
        }
      })()
        .catch(() => {})
        .finally(() => (spoken = true));
    if (card.kind === 'end' || !answered) return () => ctl.abort();
    const started = performance.now();
    const timer = setInterval(() => {
      const t = (performance.now() - started) / 1000;
      setProgress(Math.min(1, t / seconds));
      if (t >= seconds && spoken && !moved) {
        moved = true;
        next();
      }
    }, 100);
    return () => {
      clearInterval(timer);
      ctl.abort();
    };
    // The card, not each render, starts its narration and timer.
  }, [at, paused, muted, answered]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave.current();
      else if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key)) next();
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) back();
      else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        pause((p) => !p);
      } else return;
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, []);

  function press(e: PointerEvent) {
    if ((e.target as Element).closest('button')) return;
    swipe.current = { x: e.clientX, y: e.clientY };
  }
  function release(e: PointerEvent) {
    const start = swipe.current;
    swipe.current = null;
    if (!start || (e.target as Element).closest('button')) return;
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y;
    if (Math.abs(dx) > 50 || Math.abs(dy) > 50) {
      if (dx < -50 || dy < -50) next();
      else back();
      return;
    }
    const box = e.currentTarget.getBoundingClientRect();
    if (e.clientX - box.left < box.width * 0.3) back();
    else if (answered) next();
  }
  function replay() {
    choose({});
    go(0);
    pause(false);
  }

  const theme =
    card.kind === 'cover'
      ? 'violet'
      : card.kind === 'idea'
        ? THEMES[card.i % THEMES.length]
        : card.kind === 'watch'
          ? 'alert'
          : card.kind === 'quiz'
            ? 'night'
            : 'gold';
  return createPortal(
    <div className="reel" role="dialog" aria-modal="true" aria-label={'Lesson reel: ' + pack.title}>
      <button className="reelNav" aria-label="Previous card" onClick={back} disabled={at === 0}>
        <ChevronLeft />
      </button>
      <div className="reelPhone" onPointerDown={press} onPointerUp={release}>
        <div className="reelBars" aria-hidden>
          {cards.map((_, i) => (
            <i key={i}>
              <b style={{ width: (i < at ? 1 : i === at ? progress : 0) * 100 + '%' }} />
            </i>
          ))}
        </div>
        <div className="reelTop">
          <span>Canvas Atlas · Reel</span>
          <div>
            <button aria-label={muted ? 'Turn the voice on' : 'Mute the voice'} onClick={() => mute(!muted)}>
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button aria-label={paused ? 'Play' : 'Pause'} onClick={() => pause(!paused)}>
              {paused ? <Play /> : <Pause />}
            </button>
            <button ref={closeButton} aria-label="Close the reel" onClick={close}>
              <X />
            </button>
          </div>
        </div>
        <section key={at} className={'reelCard theme-' + theme} aria-live="polite">
          {card.kind === 'cover' && (
            <>
              <span className="reelKicker">Your lesson reel · {lesson.plan.subject}</span>
              <h2 className="reelTitle">{pack.title}</h2>
              <p className="reelLead">{pack.summary}</p>
              <p className="reelChips">
                <span>
                  {pack.ideas.length} key {pack.ideas.length === 1 ? 'idea' : 'ideas'}
                </span>
                {pack.quiz.length > 0 && (
                  <span>
                    {pack.quiz.length} quick {pack.quiz.length === 1 ? 'check' : 'checks'}
                  </span>
                )}
              </p>
              <small className="reelHint">Tap or swipe to move on</small>
            </>
          )}
          {card.kind === 'idea' &&
            (() => {
              const d = pack.ideas[card.i];
              return (
                <>
                  <span className="reelKicker">
                    Key idea {card.i + 1} of {pack.ideas.length}
                  </span>
                  <h2>{d.title}</h2>
                  <StepArt lesson={lesson} step={artStep(pack, card.i)} />
                  <ul className="reelPoints">
                    {d.points.map((p, k) => (
                      <li key={k} style={{ animationDelay: 0.3 + k * 0.6 + 's' }}>
                        {p}
                      </li>
                    ))}
                  </ul>
                  {d.term && (
                    <p className="reelTerm">
                      <b>{d.term}</b>
                      {d.meaning && <span>{d.meaning}</span>}
                    </p>
                  )}
                </>
              );
            })()}
          {card.kind === 'watch' && (
            <>
              <span className="reelKicker">
                <TriangleAlert /> Watch out
              </span>
              <h2>A mistake to remember</h2>
              <p className="reelMistake">
                <CircleX /> {pack.watch[card.i].mistake}
              </p>
              <p className="reelFix">
                <CircleCheck /> {pack.watch[card.i].fix}
              </p>
            </>
          )}
          {card.kind === 'quiz' &&
            (() => {
              const q = pack.quiz[card.i],
                pick = chosen[card.i];
              return (
                <>
                  <span className="reelKicker">
                    Quick check {card.i + 1} of {pack.quiz.length}
                  </span>
                  <h2 className="reelQuestion">{q.question}</h2>
                  {q.options.length > 0 ? (
                    <div className="reelOptions">
                      {q.options.map((o, k) => (
                        <button
                          key={k}
                          disabled={answered}
                          className={answered ? (k === q.answer ? 'right' : k === pick ? 'wrong' : '') : ''}
                          onClick={() => choose((c) => ({ ...c, [card.i]: k }))}
                        >
                          <b>{String.fromCharCode(65 + k)}</b> {o}
                        </button>
                      ))}
                    </div>
                  ) : (
                    !answered && (
                      <button className="reelReveal" onClick={() => choose((c) => ({ ...c, [card.i]: -1 }))}>
                        <Eye /> Think of your answer, then show it
                      </button>
                    )
                  )}
                  {answered && (
                    <p className={'reelWhy' + (q.options.length && pick !== q.answer ? ' missed' : '')}>
                      {q.options.length > 0 && (pick === q.answer ? 'Correct! ' : 'Not quite. ')}
                      {q.why}
                    </p>
                  )}
                </>
              );
            })()}
          {card.kind === 'end' && (
            <>
              <span className="reelKicker">Reel complete</span>
              {graded > 0 ? (
                <div className="reelScore">
                  <b>
                    {score}/{graded}
                  </b>
                  <span>quick checks right</span>
                </div>
              ) : (
                <h2 className="reelTitle">Well done.</h2>
              )}
              {pack.next && (
                <p className="reelNext">
                  <Target /> {pack.next}
                </p>
              )}
              <div className="reelActions">
                <button onClick={replay}>
                  <RotateCcw /> Replay
                </button>
                <button onClick={notes}>
                  <Palette /> Colourful notes
                </button>
                <button className="reelDone" onClick={close}>
                  Done
                </button>
              </div>
              <small className="reelMade">{made}</small>
            </>
          )}
        </section>
      </div>
      <button className="reelNav" aria-label="Next card" onClick={next} disabled={at === cards.length - 1}>
        <ChevronRight />
      </button>
    </div>,
    document.body,
  );
}
