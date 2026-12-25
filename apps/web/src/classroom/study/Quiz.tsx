import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Brain,
  ChevronLeft,
  CircleHelp,
  Flame,
  HeartPulse,
  Lightbulb,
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
import { WORLDS, type Game, type Round, type WorldName } from '../../../../../packages/protocol/src/game';
import type { Mistake } from '../../../../../packages/protocol/src/mistakes';
import { MASTERY_STREAK } from '../../../../../packages/teacher/src/live/mistakes';
import { savePractice, type Remembered } from '../memory/book';
import { Bonus, BONUS_POINTS } from './Bonus';
import { checkOf, flashOf, mixItems, WORLD_WORDS } from './game';
import { chime } from './chime';
import { Muddle } from './Muddle';
import { buzz, confetti, float, fly, squash } from './party';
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
/** One sticker for each world, kept when a game in it is finished. */
const STICKERS: Record<WorldName, string> = { plant: '🌻', heart: '❤️', rocket: '🚀', circuit: '💡', flask: '🧪', bridge: '🌉', castle: '🏰', ship: '⛵', planet: '🌍', quest: '🏆' };
export type AskAbout = { question: string; round: Round; said: string; right: boolean };

/**
 * The quiz game. Right answers make the world grow; a wrong one hurts it, shows the belief behind the answer and what
 * is true, and wakes the Muddle, which holds the question until it is answered right. Every answer goes to the
 * learner's mistake memory; the bonus round at the end is only for points.
 */
export function Quiz({
  game,
  topic,
  made,
  note,
  mistakes,
  best,
  won = [],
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
  /** The points to beat from earlier games of this lesson, and the worlds finished in any lesson. */
  best?: number;
  won?: WorldName[];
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
  // A warm-up has only a few mistakes, and its cards would repeat what was just asked: it has no bonus round.
  const [cards] = useState(() => (topic === undefined ? undefined : flashOf(game)));
  const [played, setPlayed] = useState<{ right: number } | false>();
  const bonus = at >= queue.length && !!cards && played === undefined;
  const over = at >= queue.length && !bonus;
  const [clues, setClues] = useState(1),
    [gone, setGone] = useState<number[]>([]);
  const [held, hold] = useState(false),
    dragged = useRef(false);
  const [toBeat] = useState(best);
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
    if (!over) return;
    finished?.(points);
    if (!mute) chime('win');
    confetti(stage.current, 70);
    // Told once, when the last question is done.
  }, [over]);

  async function settle(right: boolean, happens: string, said: string, belief: string | undefined) {
    if (!turn) return;
    const { round, index } = turn;
    const foe = turn.again || !!target,
      helped = gone.length > 0;
    if (!mute) {
      chime(right ? (foe ? 'beaten' : combo >= 2 ? 'streak' : 'right') : 'wrong');
      buzz(right);
    }
    feel(right ? 'happy' : 'down');
    if (right) {
      solve((s) => ({ ...s, [index]: turn.again ? 'later' : 'first' }));
      const gain = turn.again ? 50 : (helped ? 60 : 100) + Math.min(combo, 4) * 25;
      score((p) => p + gain);
      float(stage.current, '+' + gain);
      confetti(stage.current, foe ? 40 : 14 + Math.min(combo, 4) * 5);
      if (!turn.again) {
        chain(combo + 1);
        // Three in a row earns another clue.
        if ((combo + 1) % 3 === 0) setClues((n) => Math.min(3, n + 1));
      }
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
      // The answer was shown a moment ago, or a clue took a wrong one away: good practice, not yet proof.
      assisted: turn.again || helped,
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
    if (turn?.round.kind !== 'choose' || busy || told || gone.includes(i)) return;
    const o = turn.round.options[i];
    wait(true);
    if (!mute) chime('pop');
    await fly(stage.current, o.icon ?? '✨', card.getBoundingClientRect());
    if (!alive.current) return;
    wait(false);
    const right = i === turn.round.answer;
    void settle(right, o.happens ?? (right ? words.right : words.wrong), o.text, o.belief);
  }
  /** A card can be dragged into the world as well as tapped. Let go anywhere else and it goes back. */
  function grab(e: React.PointerEvent<HTMLButtonElement>, i: number) {
    if (!e.isPrimary || e.button || busy || told) return;
    const card = e.currentTarget,
      { clientX: x, clientY: y, pointerId } = e;
    let moving = false;
    const inside = (p: PointerEvent) => {
      const box = stage.current?.getBoundingClientRect();
      return !!box && p.clientX > box.left && p.clientX < box.right && p.clientY > box.top && p.clientY < box.bottom;
    };
    const move = (p: PointerEvent) => {
      if (p.pointerId !== pointerId) return;
      if (!moving && Math.hypot(p.clientX - x, p.clientY - y) < 10) return;
      if (!moving) {
        moving = true;
        card.classList.add('held');
        hold(true);
      }
      card.style.transform = `translate(${p.clientX - x}px, ${p.clientY - y}px) scale(.8) rotate(-4deg)`;
    };
    const end = (p: PointerEvent) => {
      if (p.pointerId !== pointerId) return;
      card.removeEventListener('pointermove', move);
      card.removeEventListener('pointerup', end);
      card.removeEventListener('pointercancel', end);
      card.removeEventListener('lostpointercapture', end);
      if (!moving) return;
      // The browser also sends a click when the card is let go.
      dragged.current = true;
      setTimeout(() => (dragged.current = false), 60);
      hold(false);
      const given = p.type === 'pointerup' && inside(p);
      if (given) void choose(i, card);
      card.classList.remove('held');
      card.style.transform = '';
    };
    card.setPointerCapture(pointerId);
    card.addEventListener('lostpointercapture', end);
    card.addEventListener('pointermove', move);
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', end);
  }
  /** Takes one wrong card away. */
  function clue() {
    if (turn?.round.kind !== 'choose' || !clues || busy) return;
    const { answer, options } = turn.round;
    const wrong = options.map((_, i) => i).filter((i) => i !== answer && !gone.includes(i));
    if (wrong.length < 2) return;
    setGone([...gone, wrong[Math.floor(Math.random() * wrong.length)]]);
    setClues(clues - 1);
    if (!mute) chime('clue');
  }
  /** The world's eyes follow the finger or the mouse. */
  function look(e: React.PointerEvent) {
    const el = stage.current,
      box = el?.getBoundingClientRect();
    if (!el || !box) return;
    const dx = e.clientX - (box.left + box.width / 2),
      dy = e.clientY - (box.top + box.height / 2),
      far = Math.max(60, Math.hypot(dx, dy));
    el.style.setProperty('--lx', ((dx / far) * 2.4).toFixed(2) + 'px');
    el.style.setProperty('--ly', ((dy / far) * 2.4).toFixed(2) + 'px');
  }
  function place(text: string) {
    if (turn?.round.kind !== 'order' || told) return;
    const next = [...picked, text];
    if (!mute) chime('pop');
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
    setGone([]);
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
  const bonusAnswer = useCallback(
    (right: boolean) => {
      if (!mute) {
        chime(right ? 'right' : 'wrong');
        buzz(right);
      }
      if (right) {
        float(stage.current, '+' + BONUS_POINTS);
        squash(stage.current);
      }
    },
    [mute],
  );
  const bonusDone = useCallback((right: number, tried: boolean) => {
    score((p) => p + right * BONUS_POINTS);
    setPlayed(tried ? { right } : false);
  }, []);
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
  // What the Muddle still holds: missed questions waiting to come back, and past mistakes not yet asked.
  const foe = !!turn && (turn.again || !!target);
  const holding =
    at < 0 ? 0 : queue.filter((t, i) => i >= at && !(i === at && told) && (t.again || before.some((x) => x.id === t.round.target))).length;
  const beaten = foe && !!told?.right;
  const stickers = [...new Set([...won, ...(over ? [game.world] : [])])];
  const bubbles = turn?.round.kind === 'choose' && at % 2 === 1 && turn.round.options.every((o) => o.text.length <= 26);
  return createPortal(
    <div className={'game' + (combo > 2 ? ' fire' : '')} role="dialog" aria-modal="true" aria-label={'Quiz game: ' + game.title} onPointerMove={look}>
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
        {combo > 1 && (
          <span className="gameHot" role="img" aria-label={combo + ' right in a row'}>
            <Flame /> {combo}
          </span>
        )}
        <span className="gamePoints">
          <Star /> {points}
        </span>
        <button aria-label={mute ? 'Turn sounds on' : 'Turn sounds off'} onClick={() => setMute(!mute)}>
          {mute ? <VolumeX /> : <Volume2 />}
        </button>
      </div>
      <div
        className={'gameStage' + (held ? ' hungry' : '') + (mood === 'down' ? ' hurt' : '')}
        ref={stage}
        onClick={() => {
          squash(stage.current);
          if (!mute) chime('pop');
        }}
      >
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
        {(holding > 0 || beaten) && (
          <Muddle is={beaten ? 'beaten' : told && !told.right ? 'laugh' : foe && !told ? 'fight' : 'lurk'} count={holding} />
        )}
        {held && <span className="gameDrop">Drop it here</span>}
        {told?.right && (beaten || combo > 1) && (
          <span className="gameCombo" key={at}>
            {beaten ? 'Muddle beaten!' : combo + ' in a row!'}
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
            <p className="gameHow">
              Tap a card, or drag it into the picture. A wrong answer wakes the Muddle, the mix-up monster. Beat it with the right idea.
            </p>
            {!!toBeat && (
              <span className="gameBadge">
                <Star /> Your best: {toBeat} points
              </span>
            )}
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
                <RotateCcw /> Second chance: beat the Muddle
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
              <>
                <div className={'gameCards give' + (bubbles ? ' bubbles' : turn.round.options.some((o) => o.text.length > 48) ? ' long' : '')} key={at}>
                  {turn.round.options.map((o, i) => (
                    <button
                      key={o.text}
                      className={gone.includes(i) ? 'done' : ''}
                      disabled={busy || gone.includes(i)}
                      onPointerDown={(e) => grab(e, i)}
                      onClick={(e) => {
                        if (!dragged.current) void choose(i, e.currentTarget);
                      }}
                    >
                      {o.icon && <span className="icon" aria-hidden="true">{o.icon}</span>}
                      {o.text}
                    </button>
                  ))}
                </div>
                {clues > 0 && turn.round.options.length - gone.length > 2 && (
                  <button className="gameClue" disabled={busy} onClick={clue}>
                    <Lightbulb /> Use a clue ({clues} left)
                  </button>
                )}
              </>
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
                    {at + 1 < queue.length ? 'Next' : cards ? 'Bonus round' : 'Finish'} <ArrowRight />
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
        {bonus && (
          <Bonus
            cards={cards}
            react={bonusAnswer}
            done={bonusDone}
          />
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
            {!!toBeat && (
              <span className="gameBadge">
                <Star /> {points > toBeat ? 'New best! You beat ' + toBeat + '.' : 'Your best is still ' + toBeat + '. Play again to beat it.'}
              </span>
            )}
            {played && (
              <p className="gameHow">
                Bonus round: {played.right} right, +{played.right * BONUS_POINTS} points.
              </p>
            )}
            {topic !== undefined && (
              <div className="gameStickers" role="img" aria-label={stickers.length + ' of ' + WORLDS.length + ' world stickers collected'}>
                {WORLDS.map((w) => (
                  <span key={w} className={(stickers.includes(w) ? 'on' : '') + (w === game.world ? ' now' : '')}>
                    {STICKERS[w]}
                  </span>
                ))}
              </div>
            )}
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
