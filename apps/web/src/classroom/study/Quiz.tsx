import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Brain,
  ChevronLeft,
  CircleHelp,
  HeartPulse,
  LoaderCircle,
  Network,
  RotateCcw,
  Sparkles,
  Star,
  TrendingUp,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import type { Game, Round } from '../../../../../packages/protocol/src/game';
import type { Mistake } from '../../../../../packages/protocol/src/mistakes';
import { MASTERY_STREAK } from '../../../../../packages/teacher/src/live/mistakes';
import { savePractice, type Remembered } from '../memory/book';
import { checkOf, mixItems, WORLD_WORDS } from './game';
import { chime } from './chime';
import { World, type Mood } from './World';
import './game.css';

type Turn = { round: Round; index: number; again: boolean };
type Told = {
  right: boolean;
  happens: string;
  /** The student's answer in words. */
  said: string;
  belief?: string;
  why: string;
  memory?: Remembered;
};
/** What the student asks about: the round on screen and how they answered it. */
export type AskAbout = { question: string; round: Round; said: string; right: boolean };

/**
 * The quiz game. Right answers make the world grow; a wrong one hurts it, shows the belief behind the answer and what
 * is true, and the question comes back at the end of the round. Every answer goes to the learner's mistake memory.
 */
export function Quiz({
  game,
  topic,
  made,
  note,
  mistakes,
  close,
  finished,
  again,
  map,
  ask,
}: {
  game: Game;
  /** The lesson's name, saved with each mistake. A warm-up keeps each mistake's own. */
  topic?: string;
  made: string;
  note?: string;
  mistakes: Mistake[];
  close: () => void;
  finished?: (points: number) => void;
  /** Plays again, with new questions when the AI can write them. */
  again?: { label: string; run: () => void };
  map?: () => void;
  ask?: (about: AskAbout, signal: AbortSignal) => Promise<string>;
}) {
  const words = WORLD_WORDS[game.world];
  const [queue, setQueue] = useState<Turn[]>(() => game.rounds.map((round, index) => ({ round, index, again: false })));
  const [at, setAt] = useState(-1);
  const [told, tell] = useState<Told>();
  const [solved, solve] = useState<Record<number, 'first' | 'later'>>({});
  const [points, score] = useState(0);
  const [combo, chain] = useState(0);
  const [mood, feel] = useState<Mood>('idle');
  const [picked, pick] = useState<string[]>([]);
  const [busy, wait] = useState(false);
  const [mute, setMute] = useState(false);
  const [learned, learn] = useState<{ fixed: Mistake[]; open: Mistake[] }>({ fixed: [], open: [] });
  const [question, write] = useState(''),
    [reply, answer] = useState<{ text: string; busy?: boolean }>();
  const stage = useRef<HTMLDivElement>(null),
    back = useRef<HTMLButtonElement>(null),
    go = useRef<HTMLButtonElement>(null),
    asking = useRef<AbortController | null>(null),
    alive = useRef(true);
  const leave = useRef(close);
  leave.current = close;
  const turn = queue[at];
  const over = at >= queue.length;
  // The mistakes as they were when the game began: that is what "you believed this before" refers to.
  const [before] = useState(mistakes);
  const target = turn && before.find((m) => m.id === turn.round.target);
  const progress = Object.keys(solved).length / game.rounds.length;
  const items = useMemo(
    () => (turn?.round.kind === 'order' ? mixItems(turn.round.items, turn.again ? 'again' : '') : []),
    [turn],
  );

  useEffect(() => {
    alive.current = true;
    back.current?.focus();
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave.current();
    };
    window.addEventListener('keydown', keys);
    return () => {
      alive.current = false;
      asking.current?.abort();
      window.removeEventListener('keydown', keys);
    };
  }, []);
  useEffect(() => {
    if (told || at < 0 || over) go.current?.focus({ preventScroll: true });
  }, [told, at, over]);
  useEffect(() => {
    if (over) finished?.(points);
    // Told once, when the last question is done.
  }, [over]);

  /** Throws the chosen card's picture into the world, so the student sees what they gave it. */
  async function fly(icon: string | undefined, from: HTMLElement | null) {
    const to = stage.current?.getBoundingClientRect(),
      start = from?.getBoundingClientRect();
    if (!icon || !to || !start || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = document.createElement('span');
    el.className = 'gameFly';
    el.textContent = icon;
    stage.current!.parentElement!.append(el);
    const x = start.left + start.width / 2,
      y = start.top + start.height / 2,
      tx = to.left + to.width / 2,
      ty = to.top + to.height * 0.62;
    const flight = el.animate(
      [
        { left: x + 'px', top: y + 'px', transform: 'scale(1)' },
        { left: (x + tx) / 2 + 'px', top: Math.min(y, ty) - 70 + 'px', transform: 'scale(1.7) rotate(160deg)' },
        { left: tx + 'px', top: ty + 'px', transform: 'scale(.5) rotate(360deg)', opacity: 0.4 },
      ],
      { duration: 620, easing: 'ease-in-out' },
    );
    await flight.finished.catch(() => {});
    el.remove();
  }

  async function settle(right: boolean, happens: string, said: string, belief: string | undefined) {
    if (!turn) return;
    const { round, index } = turn;
    if (!mute) chime(right ? (combo >= 2 ? 'streak' : 'right') : 'wrong');
    feel(right ? 'happy' : 'down');
    if (right) {
      solve((s) => ({ ...s, [index]: turn.again ? 'later' : 'first' }));
      score((p) => p + (turn.again ? 50 : 100 + Math.min(combo, 4) * 25));
      chain((c) => (turn.again ? c : c + 1));
    } else {
      chain(0);
      // It comes back at the end, until it is right.
      setQueue((q) => [...q, { round, index, again: true }]);
    }
    const base: Told = { right, happens, said, belief: right ? undefined : (belief ?? target?.belief), why: round.why };
    tell(base);
    const memory = await savePractice({
      topic: topic ?? target?.topic ?? game.title,
      concept: right ? (target?.concept ?? round.concept) : round.concept,
      question: round.question,
      said,
      correct: right,
      // The answer was shown a moment ago: right now is good practice, not yet proof.
      assisted: turn.again,
      ...(round.target ? { target: round.target } : {}),
      ...(right
        ? {}
        : {
            // Without a named belief, what they answered is what they believe.
            belief: belief ?? target?.belief ?? '“' + said + '” answers “' + round.question + '”',
            fix: round.why,
            check: checkOf(round),
          }),
    });
    if (!alive.current) return;
    tell((t) => (t === base ? { ...t, memory } : t));
    const m = memory.mistake;
    if (!m) return;
    if (memory.outcome === 'mastered' || memory.outcome === 'progress')
      learn((l) => ({ fixed: [...l.fixed.filter((x) => x.id !== m.id), m], open: l.open }));
    else if (memory.outcome === 'new' || memory.outcome === 'again')
      learn((l) => ({ fixed: l.fixed.filter((x) => x.id !== m.id), open: [...l.open.filter((x) => x.id !== m.id), m] }));
  }
  async function choose(i: number, card: HTMLElement) {
    if (turn?.round.kind !== 'choose' || busy || told) return;
    const o = turn.round.options[i];
    wait(true);
    await fly(o.icon, card);
    if (!alive.current) return;
    wait(false);
    const right = i === turn.round.answer;
    void settle(right, o.happens ?? (right ? words.right : words.wrong), o.text, o.belief);
  }
  function place(text: string) {
    if (turn?.round.kind !== 'order' || told) return;
    const next = [...picked, text];
    pick(next);
    if (next.length < turn.round.items.length) return;
    const right = turn.round.items.every((o, k) => o.text === next[k]);
    void settle(right, right ? words.right : words.wrong, next.join(' → '), turn.round.belief);
  }
  function next() {
    asking.current?.abort();
    tell(undefined);
    answer(undefined);
    write('');
    pick([]);
    feel('idle');
    setAt((i) => i + 1);
  }
  async function why(e: React.FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || !ask || !turn || !told || reply?.busy) return;
    const ctl = new AbortController();
    asking.current = ctl;
    answer({ text: '', busy: true });
    try {
      const text = await ask({ question: q, round: turn.round, said: told.said, right: told.right }, ctl.signal);
      if (!ctl.signal.aborted) {
        answer({ text });
        write('');
      }
    } catch (error) {
      if (!ctl.signal.aborted) answer({ text: (error as Error).message });
    }
  }
  // 1 to 4 pick a card, as in any quiz game.
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).matches?.('input')) return;
      const card = document.querySelectorAll<HTMLButtonElement>('.gameCards button')[Number(e.key) - 1];
      if (/^[1-5]$/.test(e.key) && card && !card.disabled) card.click();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, []);

  const first = Object.values(solved).filter((s) => s === 'first').length;
  const stars = first >= game.rounds.length ? 3 : first >= game.rounds.length * 0.6 ? 2 : 1;
  const m = told?.memory?.mistake;
  const tag = at < 0 ? game.mission : over ? game.win : told ? told.happens : undefined;
  return createPortal(
    <div className="game" role="dialog" aria-modal="true" aria-label={'Quiz game: ' + game.title}>
      <div className="gameBar">
        <button ref={back} onClick={close} aria-label="Leave the game">
          <ChevronLeft />
        </button>
        <div
          className="gameSteps"
          role="img"
          aria-label={Object.keys(solved).length + ' of ' + game.rounds.length + ' questions done'}
        >
          {game.rounds.map((_, i) => (
            <i key={i} className={solved[i] ? (solved[i] === 'first' ? 'good' : 'back') : turn?.index === i ? 'now' : ''} />
          ))}
        </div>
        <span className="gamePoints">
          <Star /> {points}
        </span>
        <button aria-label={mute ? 'Turn sounds on' : 'Turn sounds off'} onClick={() => setMute(!mute)}>
          {mute ? <VolumeX /> : <Volume2 />}
        </button>
      </div>
      <div className="gameStage" ref={stage}>
        <div className="gameBackdrop">
          <World name={game.world} stage={0} mood="idle" />
        </div>
        <World
          name={game.world}
          stage={over ? 1 : progress}
          mood={over ? 'happy' : mood}
          hero={game.hero}
          prize={game.prize}
          label={mood === 'down' ? words.down : over ? game.win : game.mission}
        />
        {combo > 1 && told?.right && (
          <span className="gameCombo" key={combo}>
            {combo} in a row!
          </span>
        )}
      </div>
      <div className="gameAsk">
        {tag && (
          <p className="gameTag" key={at + tag} aria-live="polite">
            {tag}
          </p>
        )}
        {at < 0 && (
          <div className="gameEnd">
            <h2>{game.title}</h2>
            {note && <p>{note}</p>}
            <div className="gameGo">
              <button ref={go} className="primary large" onClick={next}>
                Play <ArrowRight />
              </button>
            </div>
          </div>
        )}
        {turn && !told && (
          <>
            {turn.again ? (
              <span className="gameBadge">
                <RotateCcw /> Second chance
              </span>
            ) : (
              target && (
                <span className="gameBadge">
                  <Brain /> From your past mistakes
                </span>
              )
            )}
            <h2>{turn.round.question}</h2>
            {turn.round.kind === 'choose' ? (
              <div className={'gameCards' + (turn.round.options.some((o) => o.text.length > 48) ? ' long' : '')}>
                {turn.round.options.map((o, i) => (
                  <button key={o.text} disabled={busy} onClick={(e) => void choose(i, e.currentTarget)}>
                    {o.icon && <span className="icon" aria-hidden="true">{o.icon}</span>}
                    {o.text}
                  </button>
                ))}
              </div>
            ) : (
              <>
                <div className="gameSlots" aria-label="Your order">
                  {turn.round.items.map((_, i) =>
                    picked[i] ? (
                      <button key={i} onClick={() => pick(picked.slice(0, i))} aria-label={'Take back ' + picked[i]}>
                        {i + 1}. {picked[i]}
                      </button>
                    ) : (
                      <span key={i}>{i + 1}</span>
                    ),
                  )}
                </div>
                <div className="gameCards">
                  {items.map((o) => (
                    <button key={o.text} className={picked.includes(o.text) ? 'done' : ''} disabled={picked.includes(o.text)} onClick={() => place(o.text)}>
                      {o.icon && <span className="icon" aria-hidden="true">{o.icon}</span>}
                      {o.text}
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
        {turn && told && (
          <div className="gameTold">
            {told.right ? (
              <p className="fact">
                <b>That’s right</b>
                {told.why}
              </p>
            ) : (
              <>
                <p className="thought">
                  <b>{told.belief ? 'You may be thinking' : 'You chose'}</b>
                  {told.belief ?? told.said}
                </p>
                <p className="fact">
                  <b>What is true</b>
                  {turn.round.kind === 'order' && turn.round.items.map((o) => o.text).join(' → ') + '. '}
                  {told.why}
                </p>
              </>
            )}
            {m && told.memory?.outcome !== 'none' && (
              <p className={'kept ' + (told.right ? 'up' : '')} role="status">
                {told.right ? <TrendingUp /> : <Brain />}
                <span>
                  {told.memory?.outcome === 'mastered'
                    ? 'Mistake mastered! “' + m.concept + '” will stop coming up.'
                    : told.memory?.outcome === 'progress'
                      ? 'You used to get this wrong. ' + m.streak + ' of ' + MASTERY_STREAK + ' right answers to master it.'
                      : told.memory?.outcome === 'again'
                        ? 'You have met this one before. Atlas will bring it back until it sticks.'
                        : 'Atlas will remember this and help you with it next time.'}
                </span>
              </p>
            )}
            {ask && (
              <form className="gameWhy" onSubmit={why}>
                <input
                  aria-label="Ask Atlas about this question"
                  placeholder="Still wondering? Ask Atlas why"
                  maxLength={300}
                  value={question}
                  onChange={(e) => write(e.target.value)}
                />
                <button className="outline" disabled={!question.trim() || reply?.busy}>
                  {reply?.busy ? <LoaderCircle className="spin" /> : <CircleHelp />} Ask
                </button>
              </form>
            )}
            {reply?.text && <p aria-live="polite">{reply.text}</p>}
            <div className="gameGo">
              <button ref={go} className="primary" onClick={next}>
                {told.right ? (
                  <>
                    {at + 1 < queue.length ? 'Next' : 'Finish'} <ArrowRight />
                  </>
                ) : (
                  <>
                    <HeartPulse /> {words.revive}
                  </>
                )}
              </button>
            </div>
          </div>
        )}
        {over && (
          <div className="gameEnd">
            <div className="gameStars" role="img" aria-label={stars + ' of 3 stars'}>
              {[1, 2, 3].map((n) => (
                <Star key={n} className={n <= stars ? 'on' : ''} />
              ))}
            </div>
            <h2>
              {points} points · {first} of {game.rounds.length} right first time
            </h2>
            {(learned.fixed.length > 0 || learned.open.length > 0) && (
              <div className="gameLists">
                {learned.fixed.length > 0 && (
                  <section>
                    <h3>
                      <TrendingUp /> Where you are improving
                    </h3>
                    <ul>
                      {learned.fixed.map((x) => (
                        <li key={x.id}>
                          {x.concept} · {x.status === 'mastered' ? 'mastered' : x.streak + ' of ' + MASTERY_STREAK + ' right'}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {learned.open.length > 0 && (
                  <section>
                    <h3>
                      <Brain /> Atlas will help you with
                    </h3>
                    <ul>
                      {learned.open.map((x) => (
                        <li key={x.id}>
                          {x.concept}: {x.fix}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}
            <div className="gameGo">
              <button ref={go} className="primary" onClick={close}>
                Done <Sparkles />
              </button>
              {again && (
                <button className="outline" onClick={again.run}>
                  <Wand2 /> {again.label}
                </button>
              )}
              {map && (
                <button className="outline" onClick={map}>
                  <Network /> My mistake map
                </button>
              )}
            </div>
            <p className="gameMade">{made}</p>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
