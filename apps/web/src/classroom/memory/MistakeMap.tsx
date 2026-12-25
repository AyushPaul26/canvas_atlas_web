import { useMemo, useState } from 'react';
import { ArrowRight, Brain, Check, Gamepad2, TrendingUp, TriangleAlert, UserRound } from 'lucide-react';
import type { Lesson } from '../../../../../packages/protocol/src/classroom';
import type { Mistake } from '../../../../../packages/protocol/src/mistakes';
import { MASTERY_STREAK } from '../../../../../packages/teacher/src/live/mistakes';
import { knowledgeGraph, stateOf, type Node } from './graph';
import './mistakes.css';

const date = (iso: string) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const WORDS = { weak: 'Needs work', improving: 'Improving', known: 'Known', seen: 'Seen' } as const;

/** One mistake: what the student believed, what is true, and how close they are to mastering it. */
function Card({ m }: { m: Mistake }) {
  return (
    <article className={'mistakeCard ' + stateOf([m], 'seen')}>
      <header>
        <strong>{m.concept}</strong>
        <small>
          {m.topic} · {m.status === 'mastered' ? 'mastered ' + date(m.mastered ?? m.last) : 'since ' + date(m.first)}
          {m.wrong > 1 ? ' · ' + m.wrong + ' times' : ''}
        </small>
      </header>
      <p>
        <TriangleAlert /> <span>{m.belief}</span>
      </p>
      <p>
        <Check /> <span>{m.fix}</span>
      </p>
      {m.status === 'open' && (
        <small>
          {m.streak} of {MASTERY_STREAK} right answers in a row to master it
        </small>
      )}
    </article>
  );
}

/** Everything the learner has met, and where their mistakes sit in it. */
export function MistakeMap({
  lessons,
  mistakes,
  who,
  practise,
  learn,
}: {
  lessons: Lesson[];
  mistakes: Mistake[];
  /** The chosen student's name; the device's own learner has none. */
  who?: string;
  practise: (list: Mistake[]) => void;
  learn: () => void;
}) {
  const graph = useMemo(() => knowledgeGraph(lessons, mistakes), [lessons, mistakes]);
  const [chosen, choose] = useState('');
  const node = graph.nodes.find((n) => n.id === chosen);
  const open = mistakes.filter((m) => m.status === 'open');
  const improving = open.filter((m) => m.streak > 0).length,
    mastered = mistakes.length - open.length;
  const near = new Set(chosen ? graph.edges.filter((e) => e.from === chosen || e.to === chosen).flatMap((e) => [e.from, e.to]) : []);
  const by = new Map(graph.nodes.map((n) => [n.id, n]));
  const listed = (node && node.kind !== 'you' ? node.mistakes : mistakes)
    .slice()
    .sort((a, b) => Number(a.status === 'mastered') - Number(b.status === 'mastered') || b.last.localeCompare(a.last));
  const todo = listed.filter((m) => m.status === 'open');
  const [, , w, h] = graph.box;
  const said = (n: Node) =>
    n.kind === 'you' ? 'Everything you have learned' : (n.kind === 'mistake' ? 'Mistake: ' : '') + n.label + ', ' + WORDS[n.state].toLowerCase();
  return (
    <main className="homeWidth mistakeMap">
      <span className="kicker rule">{who ? 'Learning as ' + who : 'Your learning'}</span>
      <div className="line">
        <h1 className="display">My mistake map.</h1>
        {open.length > 0 && (
          <button className="primary" onClick={() => practise(open.slice(0, 4))}>
            <Gamepad2 /> Practise my mistakes
          </button>
        )}
      </div>
      {graph.nodes.length === 1 ? (
        <div className="empty">
          <Brain />
          <h2>Atlas draws your map as you learn.</h2>
          <p>Take a lesson or play its quiz game. Each idea appears here, with any mistake you make and how to fix it.</p>
          <button onClick={learn}>
            Start a lesson <ArrowRight />
          </button>
        </div>
      ) : (
        <>
          <ul className="mistakeCounts">
            <li className="weak">
              <b>{open.length - improving}</b> to fix
            </li>
            <li className="improving">
              <b>{improving}</b> improving
            </li>
            <li className="known">
              <b>{mastered}</b> mastered
            </li>
          </ul>
          <div className="mapFrame">
            <svg viewBox={graph.box.join(' ')} style={{ minWidth: Math.min(w * 0.62, 900), aspectRatio: w + ' / ' + h }} role="group" aria-label="Knowledge graph">
              {graph.edges.map((e) => {
                const a = by.get(e.from)!,
                  b = by.get(e.to)!;
                return (
                  <path
                    key={e.from + e.to}
                    className={'mapEdge ' + e.kind + (near.has(e.from) && near.has(e.to) ? ' near' : '')}
                    d={`M${a.x} ${a.y}Q${(a.x + b.x) / 2 + (b.y - a.y) * 0.08} ${(a.y + b.y) / 2 - (b.x - a.x) * 0.08} ${b.x} ${b.y}`}
                  />
                );
              })}
              {graph.nodes.map((n, i) => (
                <g
                  key={n.id}
                  className={'mapNode ' + n.kind + ' ' + n.state + (chosen === n.id ? ' chosen' : chosen && !near.has(n.id) ? ' far' : '')}
                  style={{ transform: `translate(${n.x}px, ${n.y}px)` }}
                  role="button"
                  tabIndex={0}
                  aria-label={said(n)}
                  aria-pressed={chosen === n.id}
                  onClick={() => choose(chosen === n.id || n.kind === 'you' ? '' : n.id)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return;
                    e.preventDefault();
                    choose(chosen === n.id || n.kind === 'you' ? '' : n.id);
                  }}
                >
                  <g style={{ animationDelay: Math.min(i * 0.025, 1) + 's' }}>
                    <title>{said(n)}</title>
                    <rect x={-n.w / 2} y={-n.h / 2} width={n.w} height={n.h} rx={n.h / 2} />
                    {n.kind === 'mistake' ? (
                      <text className="mark" textAnchor="middle" y="6">
                        {n.state === 'known' ? '✓' : n.state === 'improving' ? '↗' : '!'}
                      </text>
                    ) : (
                      <>
                        {n.kind === 'concept' && <circle cx={-n.w / 2 + 18} r="6" />}
                        <text textAnchor="middle" x={n.kind === 'concept' ? 8 : 0} y={n.kind === 'concept' ? 5 : 6}>
                          {n.label}
                        </text>
                      </>
                    )}
                  </g>
                </g>
              ))}
            </svg>
          </div>
          <ul className="mapKey" aria-label="Colours">
            {(['weak', 'improving', 'known', 'seen'] as const).map((s) => (
              <li key={s} className={s}>
                <i /> {WORDS[s]}
              </li>
            ))}
            <li className="related">
              <i /> The same idea in two topics
            </li>
          </ul>
          <section className="mistakeList" aria-live="polite">
            <div className="line">
              <h2>{node && node.kind !== 'you' ? (node.kind === 'mistake' ? node.mistakes[0].concept : node.label) : 'All my mistakes'}</h2>
              {node && todo.length > 0 && (
                <button className="outline" onClick={() => practise(todo.slice(0, 4))}>
                  <Gamepad2 /> Practise {todo.length === 1 ? 'this' : 'these'}
                </button>
              )}
              {node && <button onClick={() => choose('')}>Show all</button>}
            </div>
            {listed.length ? (
              <div className="mistakeCards">
                {listed.map((m) => (
                  <Card key={m.id} m={m} />
                ))}
              </div>
            ) : (
              <p>{node ? 'No mistakes here. ' + (node.state === 'known' ? 'You have got this.' : 'Finish this step to be sure of it.') : 'No mistakes yet.'}</p>
            )}
          </section>
        </>
      )}
    </main>
  );
}

/** Before a lesson starts: what the learner got wrong before that matters for it, with a short game to fix it first. */
export function PastMistakes({ list, practise }: { list: Mistake[]; practise: (list: Mistake[]) => void }) {
  if (!list.length) return null;
  return (
    <section className="pastMistakes" aria-label="From your past mistakes">
      <h2>
        <Brain /> Before you start
      </h2>
      <p>Atlas remembers {list.length === 1 ? 'a mistake' : list.length + ' mistakes'} that matter for this lesson, and will teach with {list.length === 1 ? 'it' : 'them'} in mind.</p>
      <ul>
        {list.map((m) => (
          <li key={m.id} className={stateOf([m], 'seen')}>
            {m.streak ? <TrendingUp /> : <TriangleAlert />}
            <span>
              <b>{m.concept}</b> · you thought: {m.belief}
            </span>
          </li>
        ))}
      </ul>
      <button className="outline" onClick={() => practise(list)}>
        <Gamepad2 /> Warm up on {list.length === 1 ? 'it' : 'them'} first
      </button>
    </section>
  );
}

/** On the start page: how many mistakes wait, and the way to them. */
export function MistakeChip({ list, go }: { list: Mistake[]; go: () => void }) {
  const open = list.filter((m) => m.status === 'open').length;
  if (!list.length) return null;
  return (
    <button type="button" className="outline learner-chip" onClick={go}>
      {open ? <Brain /> : <UserRound />} {open ? open + (open === 1 ? ' mistake' : ' mistakes') + ' to fix' : 'All mistakes mastered'}
    </button>
  );
}
