import { useState, useEffect, useRef } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ChevronRight,
  Clock3,
  Film,
  Minus,
  Palette,
  Paperclip,
  Pencil,
  Play,
  Plus,
  Printer,
  Trash2,
  X,
  Pause,
  RotateCcw,
  Lightbulb,
  CornerUpLeft,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Lesson, Prefs, Material, Voice } from '../../../../packages/protocol/src/classroom';
import { catalogue, initialModel } from './lessons';
import { openMaterial } from './store';
import { Earth } from './Earth';
import { RecapPlayer } from './RecapPlayer';
import { prime, voiceTitle } from './speech';
import { VisualChip, VisualPreview } from './visuals/RoadVisual';
import { areaNames, visualModel } from '../../../../packages/protocol/src/visual-library';
export function Roadmap({
  voice,
  openVoice,
  modelPicker,
  item,
  edit,
  go,
  source,
}: {
  item: Lesson;
  edit: (l: Lesson) => void;
  go: (s: string) => void;
  source: () => void;
  voice: Voice;
  openVoice: () => void;
  modelPicker?: React.ReactNode;
}) {
  const [editing, toggle] = useState(false);
  const p = item.plan;
  const first = p.steps[item.index].cues[0];
  // The visual of the step to start with, or of the first step that has a ready-made one.
  const shown = [p.steps[item.index], ...p.steps].map((s) => s.goal?.visual).find((v) => v && visualModel(v));
  useEffect(() => {
    if (!item.tutor) prime(voice, first);
  }, [voice, first, item.tutor]);
  const move = (i: number, to: number) => {
    const steps = p.steps.slice(),
      active = steps[item.index];
    const [step] = steps.splice(i, 1);
    if (to >= 0) steps.splice(to, 0, step);
    // A lesson under way stays on the step the student is on, wherever it moves to, and keeps their place in it.
    // One not yet begun starts from whatever is now first. (This used to read the position from `elapsed`, which
    // the edit itself reset, so a second edit always jumped back to step 1.)
    const begun =
      item.index > 0 || item.elapsed > 0 || Object.keys(item.attempts).length > 0 || !!item.tutor?.log.length;
    const kept = begun ? steps.indexOf(active) : -1;
    const index = Math.max(0, kept);
    edit({
      ...item,
      tutor: item.tutor ? { ...item.tutor, planVersion: item.tutor.planVersion + 1 } : undefined,
      plan: { ...p, steps },
      index,
      elapsed: kept >= 0 ? item.elapsed : 0,
      model: item.tutor || kept >= 0 ? item.model : initialModel(steps[index]),
    });
  };
  return (
    <main className="split homeWidth">
      <div>
        <div className="kicker rule">Your roadmap · {item.area ? areaNames[item.area] : p.subject}</div>
        {/* A long word shrinks the title a little, so it is never cut in two. */}
        <h1 className="display" style={{ zoom: Math.min(1, 11.5 / Math.max(...p.title.split(/[\s-]+/).map((w) => w.length + 1))) }}>
          {p.title}.
        </h1>
        <p className="reason">{p.reason}</p>
        <div className="meta">
          <Clock3 /> About {p.steps.reduce((total, s) => total + (s.goal?.minutes ?? 3), 0)} min <em />{' '}
          {p.steps.length} steps
        </div>
        <button className="meta" onClick={source}>
          <BookOpen />
          {item.source?.name ??
            (item.topic === 'earth'
              ? 'NASA · Earth facts'
              : item.mode === 'live'
                ? 'Your question'
                : 'Canvas Atlas · Sample lesson')}
          <ArrowUpRight />
        </button>
        <button className="meta voiceShortcut" onClick={openVoice}>
          {voice.provider === 'off' ? <VolumeX /> : <Volume2 />} Teacher voice · {voiceTitle(voice)}{' '}
          <ChevronRight />
        </button>
        {modelPicker && <div className="map-model">{modelPicker}</div>}
        <div className="actionRow">
          <button className="primary large" onClick={() => go('lesson')}>
            Start teaching <ArrowRight />
          </button>
          <button disabled={!!item.tutor?.revision} onClick={() => toggle(!editing)}>
            {editing ? 'Done editing' : 'Edit roadmap'} {editing ? <Check /> : <Pencil />}
          </button>
        </div>
        {shown && <VisualPreview name={shown} />}
        <div className="subline">
          {item.tutor
            ? item.mode === 'live'
              ? 'Live teacher · The AI plans one turn at a time'
              : 'Adaptive practice · Guided on this device'
            : item.mode === 'live'
              ? 'Using ChatGPT plan'
              : item.mode === 'reading'
                ? 'Practice based on your text'
                : 'Prepared lesson · No AI usage'}
        </div>
      </div>
      <div className="roadSteps">
        <div className="line">
          <span className="micro">Lesson steps</span>
          <button onClick={() => go('home')}>
            Change topic <CornerUpLeft />
          </button>
        </div>
        <ol className={p.steps.some((s) => s.goal?.visual) ? 'road' : undefined}>
          {p.steps.map((s, i) => (
            <li key={s.id} className={i < item.index ? 'passed' : i === item.index ? 'now' : ''}>
              <button
                className="stepLink"
                onClick={() => {
                  edit({ ...item, index: i, model: item.tutor ? item.model : initialModel(s), elapsed: 0 });
                  go('lesson');
                }}
              >
                <span className={'num ' + (item.index === i ? 'here' : '')}>
                  {item.attempts[s.id]?.some((a) => a.correct) ? (
                    <Check />
                  ) : item.index === i ? (
                    <Play />
                  ) : (
                    '0' + (i + 1)
                  )}
                </span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.question}</p>
                  <VisualChip name={s.goal?.visual} />
                  {s.goal && (
                    <small>
                      {s.goal.evidence}
                      {s.goal.page ? ' · p. ' + s.goal.page : ''}
                    </small>
                  )}
                </div>
              </button>
              {editing ? (
                <div className="editset">
                  {s.goal && item.mode === 'live' && (
                    <button
                      aria-label={'Edit objective ' + s.title}
                      onClick={() => {
                        const objective = window
                          .prompt('What do you want to be able to do?', s.question)
                          ?.trim()
                          .slice(0, 180);
                        if (!objective || objective === s.question) return;
                        const steps = p.steps.map((x) =>
                          x === s
                            ? {
                                ...s,
                                question: objective,
                                goal: {
                                  ...s.goal!,
                                  objective,
                                  kind: 'open' as const,
                                  evidence: 'Explain the new objective in your own words.',
                                },
                              }
                            : x,
                        );
                        edit({
                          ...item,
                          tutor: { ...item.tutor!, planVersion: item.tutor!.planVersion + 1 },
                          plan: { ...p, steps },
                        });
                      }}
                    >
                      <Pencil />
                    </button>
                  )}
                  <button aria-label={'Move up ' + s.title} disabled={i === 0} onClick={() => move(i, i - 1)}>
                    <ArrowUp />
                  </button>
                  <button
                    aria-label={'Move down ' + s.title}
                    disabled={i === p.steps.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowDown />
                  </button>
                  <button
                    aria-label={'Remove ' + s.title}
                    disabled={p.steps.length === 1}
                    onClick={() => move(i, -1)}
                  >
                    <X />
                  </button>
                </div>
              ) : (
                <span className="micro">{s.goal?.minutes ?? 3} min</span>
              )}
            </li>
          ))}
        </ol>
        <div className="meta subline">
          <Lightbulb />{' '}
          {editing
            ? 'Reorder or remove a step. Updates apply immediately.'
            : 'You can pause and ask a question at any step.'}
        </div>
      </div>
    </main>
  );
}
export function Syllabus({
  prefs,
  apply,
  learn,
}: {
  prefs: Prefs;
  apply: (p: Prefs) => void;
  learn: (q: string) => void;
}) {
  type Topic = Prefs['syllabus'][number];
  function linkTopics(list: Topic[]) {
    const identified = list.map((t) => ({ ...t, id: t.id ?? crypto.randomUUID() }));
    return identified.map((t, i) => {
      const earlier = identified.slice(0, i);
      const prerequisites =
        t.prerequisites?.filter((id) => earlier.some((p) => p.id === id)) ??
        earlier.filter((p) => p.name === t.depends).map((p) => p.id);
      return { ...t, prerequisites, depends: earlier.find((p) => p.id === prerequisites[0])?.name ?? '' };
    });
  }
  const [topics, storeTopics] = useState(() => linkTopics(prefs.syllabus));
  const set = (list: Topic[]) => storeTopics(linkTopics(list));
  const saveTopics = () => apply({ ...prefs, syllabus: topics, syllabusVersion: crypto.randomUUID() });
  const [label, change] = useState('');
  const [notice, msg] = useState('');
  const [file, keep] = useState<Material>();
  const input = useRef<HTMLInputElement>(null);
  const [selected, choose] = useState(0);
  const row = topics[selected];
  const add = (name: string) => {
    if (!name.trim() || topics.length >= 120) return;
    if (topics.some((s) => s.name === name.trim())) {
      msg('That topic is already here.');
      return;
    }
    set([...topics, { name: name.trim(), depends: topics.at(-1)?.name || '', source: 'Added by you', page: 0 }]);
    change('');
    choose(topics.length);
    msg('');
  };
  async function parse(f: File) {
    try {
      msg('Reading headings…');
      let partial = '';
      const doc = await openMaterial(f, (m) => (partial = m + ' '));
      if (!doc.pages.length) throw Error('Use a text PDF or enter the headings yourself.');
      const headings = doc.pages.flatMap((p, i) =>
        p
          .split(/\n/)
          .map((t) => t.trim())
          .filter((t) => t.length > 3 && t.length < 95)
          .map((name) => ({ name, page: i + 1 })),
      );
      const chapters = headings.filter((h) => /^(\d+[. )]|unit |chapter |lesson |topic )/i.test(h.name));
      const rows = (chapters.length ? chapters : headings)
        .filter((x, i, arr) => arr.findIndex((o) => o.name === x.name) === i)
        .slice(0, 120);
      if (!rows.length) throw Error('No short headings found. Enter the topics below.');
      keep(doc);
      set(rows.map((r, i) => ({ ...r, depends: rows[i - 1]?.name ?? '', source: doc.name })));
      choose(0);
      msg(partial + 'Review the suggested order before saving. Only the topic list and page references are kept.');
    } catch (e) {
      msg((e as Error).message);
    }
  }
  return (
    <main className="split homeWidth syllabus">
      <div>
        <span className="kicker rule">Syllabus · {prefs.level}</span>
        <h1 className="display">What’s in your chapter?</h1>
        <p className="reason">
          Add topics in the order you study them. Select a topic to check what comes before it.
        </p>
        <input
          hidden
          type="file"
          accept=".pdf,.md,.txt"
          ref={input}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void parse(f);
            e.target.value = '';
          }}
        />
        <button className="outline" onClick={() => input.current?.click()}>
          <Paperclip />
          Read a local syllabus
        </button>
        <form
          className="chatBox"
          onSubmit={(e) => {
            e.preventDefault();
            add(label);
          }}
        >
          <input
            value={label}
            placeholder="Add a topic…"
            maxLength={110}
            aria-label="Add a topic"
            onChange={(e) => change(e.target.value)}
          />
          <button aria-label="Add topic" disabled={!label.trim() || topics.length === 120}>
            <Plus />
          </button>
        </form>
        <button className="primary" onClick={() => saveTopics()}>
          Save syllabus <Check />
        </button>
        {notice && <p role="status">{notice}</p>}
      </div>
      <div className="graph">
        <div className="line">
          <span className="micro">How the topics connect</span>
          <span>{topics.length} / 120</span>
        </div>
        {!topics.length && (
          <>
            <p>Try the square-roots chapter, or add your own.</p>
            <button
              className="outline"
              onClick={() => {
                set(
                  ['Multiplication', 'Area of a square', 'Square roots', 'Estimating square roots'].map(
                    (name, i, a) => ({ name, depends: a[i - 1] || '', source: 'Sample syllabus', page: 0 }),
                  ),
                );
                choose(0);
              }}
            >
              Use sample syllabus <Plus />
            </button>
          </>
        )}
        <div className="nodes">
          {topics.map((t, i) => (
            <button className={selected === i ? 'selected' : ''} key={t.name} onClick={() => choose(i)}>
              <span>{String(i + 1).padStart(2, '0')}</span>
              {t.name}
              <small>
                {t.prerequisites.length
                  ? 'After ' +
                    topics
                      .filter((p) => t.prerequisites.includes(p.id))
                      .map((p) => p.name)
                      .join(' · ')
                  : 'Start here'}
              </small>
            </button>
          ))}
        </div>
        {row && (
          <div className="stack">
            <strong>{row.name}</strong>
            <small>
              {row.source} {row.page > 0 && '· Page ' + row.page}
            </small>
            {file && row.source === file.name && (
              <details>
                <summary>Check original page</summary>
                <p className="copy">{file.pages[row.page - 1]}</p>
              </details>
            )}
            <details className="needs">
              <summary>Prerequisites · {row.prerequisites.length}</summary>
              {selected === 0 ? (
                <small>This is the first topic.</small>
              ) : (
                topics.slice(0, selected).map((p) => (
                  <label key={p.id}>
                    <input
                      type="checkbox"
                      checked={row.prerequisites.includes(p.id)}
                      disabled={row.prerequisites.length >= 24 && !row.prerequisites.includes(p.id)}
                      onChange={(e) =>
                        set(
                          topics.map((t) =>
                            t === row
                              ? {
                                  ...t,
                                  prerequisites: e.target.checked
                                    ? [...t.prerequisites, p.id]
                                    : t.prerequisites.filter((id) => id !== p.id),
                                }
                              : t,
                          ),
                        )
                      }
                    />
                    {p.name}
                  </label>
                ))
              )}
            </details>
            <div className="line">
              <button
                onClick={() => {
                  set(
                    topics
                      .filter((t) => t !== row)
                      .map((t) => ({
                        ...t,
                        prerequisites: [
                          ...new Set(t.prerequisites.flatMap((id) => (id === row.id ? row.prerequisites : [id]))),
                        ].slice(0, 24),
                      })),
                  );
                  choose(0);
                }}
              >
                <Trash2 />
                Remove
              </button>
              <button
                className="outline"
                onClick={() => {
                  saveTopics();
                  learn(row.name);
                }}
              >
                Study this <ArrowRight />
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
function PrintedTiles({ area, rows }: { area: number; rows: number }) {
  const cols = area / rows;
  return (
    <svg
      width="200"
      height={(200 * rows) / cols}
      viewBox={'0 0 ' + cols * 20 + ' ' + rows * 20}
      aria-label={rows + ' rows of ' + cols}
    >
      {Array.from({ length: area }, (_, i) => (
        <rect
          key={i}
          x={(i % cols) * 20 + 1}
          y={Math.floor(i / cols) * 20 + 1}
          width={18}
          height={18}
          fill={i < cols ? '#f4c461' : '#dce9fc'}
          stroke="#123c68"
        />
      ))}
    </svg>
  );
}
export function Recap({
  item,
  go,
  edit,
  save,
  saved,
  source,
  study,
}: {
  item: Lesson;
  go: (s: string) => void;
  edit: (l: Lesson) => void;
  save: () => void;
  saved: boolean;
  source: () => void;
  /** Makes the interactive reel or the colourful notes for this lesson. */
  study?: (kind: 'reel' | 'notes') => void;
}) {
  const results = item.plan.steps.map((s) => item.attempts[s.id]?.find((a) => a.correct));
  const [film, show] = useState(false);
  const [ink, include] = useState(false);
  const [showAnswers, includeAnswers] = useState(true);
  return (
    <main className="split homeWidth recap">
      <div>
        <span className="kicker rule">Lesson review · {item.plan.title}</span>
        <h1 className="display">What you worked out.</h1>
        <p className="reason">
          {results.filter(Boolean).length} of {results.length} checks complete.{' '}
          {results.filter((a) => a?.correct && !a.hinted).length} solved independently.
        </p>
        {study && (
          <div className="actionRow">
            <button className="primary" onClick={() => study('reel')}>
              <Film />
              Interactive reel
            </button>
            <button className="primary" onClick={() => study('notes')}>
              <Palette />
              Colourful notes
            </button>
          </div>
        )}
        <div className="actionRow">
          <button className={study ? '' : 'primary'} onClick={() => window.print()}>
            <Printer />
            PDF notes
          </button>
          <button
            onClick={() => {
              show(true);
            }}
          >
            <Play />
            60-second recap
          </button>
        </div>
        {item.tutor && (
          <>
            <small>Silent recap of the turns you reached.</small>
            <label className="subline">
              <input type="checkbox" checked={showAnswers} onChange={(e) => includeAnswers(e.target.checked)} />{' '}
              Include my questions and answers in notes
            </label>
          </>
        )}
        <label className="subline">
          <input type="checkbox" checked={ink} onChange={(e) => include(e.target.checked)} /> Include my
          handwriting in notes
        </label>
        <div className="actionRow">
          <button onClick={saved ? () => go('library') : save}>
            {saved ? 'My lessons' : 'Save lesson'} <ArrowRight />
          </button>
          <button onClick={() => go('home')}>
            New lesson <Plus />
          </button>
        </div>
      </div>
      <div className="roadSteps">
        <div className="line">
          <span className="micro">Your progress</span>
          <button onClick={source}>
            Source <BookOpen />
          </button>
        </div>
        {item.plan.steps.map((s, i) => (
          <button
            key={s.id}
            className="outcome"
            onClick={() => {
              edit({
                ...item,
                index: i,
                elapsed: 0,
                model: item.tutor ? item.model : initialModel(s),
              });
              go('lesson');
            }}
          >
            <div>
              <span className={'micro ' + (results[i] ? 'mint' : 'gold')}>
                {!results[i]
                  ? item.tutor?.frames[s.id]?.skipped
                    ? 'Skipped'
                    : item.tutor && !item.tutor.frames[s.id]?.reply
                      ? 'Not started'
                      : 'Try again'
                  : results[i]?.hinted
                    ? 'With help'
                    : 'On your own'}
              </span>
              <h3>{s.title}</h3>
              <p>{item.tutor?.frames[s.id]?.reply?.why ?? (results[i] ? s.why : s.question)}</p>
            </div>
            <ChevronRight />
          </button>
        ))}
      </div>
      {film && <RecapPlayer item={item} close={() => show(false)} />}
      <article className="printOnly">
        <b>Canvas Atlas · {item.plan.subject}</b>
        <h1>{item.plan.title}</h1>
        {(!item.tutor || showAnswers) && <p>{item.prompt}</p>}
        {item.plan.steps.map((s, i) =>
          item.tutor && !item.tutor.frames[s.id]?.reply ? null : (
            <section key={s.id}>
              <h2>
                {i + 1}. {s.title}
              </h2>
              <p>
                {item.tutor?.log.find((e) => e.step === s.id && e.event.kind === 'start')?.reply.question ??
                  s.question}
              </p>
              {item.tutor && (
                <>
                  {s.goal?.page && (
                    <p>
                      Source · {item.source?.name}, page {s.goal.page}
                    </p>
                  )}
                  {item.tutor.log
                    .filter((e) => e.step === s.id)
                    .map((e) => (
                      <div key={e.revision}>
                        {showAnswers && e.event.text && <strong>Student · {e.event.text}</strong>}
                        {e.reply.cues.slice(0, e.seen + 1).map((c, i) => (
                          <p key={i}>
                            {c.say} {c.write}
                          </p>
                        ))}
                        {s.goal?.kind === 'square' && (
                          <p>
                            {e.rows} × {s.goal.value / e.rows} = {s.goal.value} tiles
                          </p>
                        )}
                        {e.reply.marks.length > 0 && (
                          <p>
                            {e.reply.marks
                              .filter((m) => m.cue <= e.seen)
                              .map((m) => m.label)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    ))}
                </>
              )}
              {s.goal?.kind === 'square' && item.tutor && (
                <PrintedTiles area={s.goal.value} rows={item.tutor.frames[s.id].rows} />
              )}
              {s.visual === 'tiles' && (
                <svg viewBox="0 0 132 132" width="112" height="112" aria-label="Worked tile diagram">
                  {Array.from({ length: s.n * s.n }, (_, k) => (
                    <rect
                      key={k}
                      x={1 + ((k % s.n) * 130) / s.n}
                      y={1 + (Math.floor(k / s.n) * 130) / s.n}
                      width={130 / s.n - 2}
                      height={130 / s.n - 2}
                      fill={k < s.n ? '#e2bc68' : '#dce9fc'}
                      stroke="#123c68"
                    />
                  ))}
                </svg>
              )}
              {!item.tutor && <p>{s.cues.at(-1)}</p>}
              <strong>{!results[i] ? 'To practise' : results[i]?.hinted ? 'With help' : 'Independent'}</strong>
              {!item.tutor && results[i] && <p>{s.why}</p>}
              {!item.tutor &&
                item.attempts[s.id]
                  ?.filter((a) => a.text)
                  .map((a, k) => (
                    <div key={k}>
                      {a.correct ? 'Answer' : 'Retry'} · {a.text} {a.reason}
                    </div>
                  ))}
              {!item.tutor &&
                item.chat[s.id]?.map((turn, k) => (
                  <p key={k}>
                    {turn.q} — {turn.a}
                  </p>
                ))}
              {ink && item.ink[s.id]?.length > 0 && (
                <svg viewBox="0 0 1000 600" height="120">
                  {item.ink[s.id].map((s, j) => (
                    <polyline
                      key={j}
                      stroke="black"
                      strokeWidth="3"
                      fill="none"
                      points={s.points.map((p) => p.join(',')).join(' ')}
                    />
                  ))}
                </svg>
              )}
            </section>
          ),
        )}
        <p>
          <strong>Try next</strong> ·{' '}
          {item.topic === 'roots'
            ? 'A square floor covers 81 m². How long is one edge, and how do you know?'
            : 'Explain one example to a friend. Which part changes when you vary the starting conditions?'}
        </p>
        <p>
          Source ·{' '}
          {item.source?.name ??
            (item.topic === 'earth'
              ? 'NASA · https://science.nasa.gov/earth/facts/'
              : item.mode === 'live'
                ? 'Generated explanation'
                : 'Canvas Atlas practice lessons')}
        </p>
      </article>
    </main>
  );
}

export function Universe({
  start,
  connected,
}: {
  start: (question: string, view: Lesson['model'], sample: boolean) => void;
  connected: boolean;
}) {
  const [question, ask] = useState('Why does a day take so much less time than a year?');
  const canvas = useRef<HTMLCanvasElement>(null);
  const [playing, play] = useState(false),
    [zoom, scale] = useState(1);
  const [diagram, view] = useState(false),
    [ready, setReady] = useState(false);
  const spin = useRef(0.04);
  const drag = useRef({ x: 0, angle: 0 });
  const [model, update] = useState(initialModel(catalogue[2].plan.steps[0]));
  useEffect(() => {
    if (!playing) return;
    const h = setInterval(() => {
      spin.current += 0.00085;
      update((m) => ({
        ...m,
        spin: m.rotate ? spin.current : m.spin,
        orbit: m.revolve ? (m.orbit + 0.00065) % 1 : m.orbit,
      }));
    }, 31);
    return () => clearInterval(h);
  }, [playing]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let dead = false,
      dispose = () => {};
    async function mount() {
      const [T, { createPlanet }] = await Promise.all([import('three'), import('../scene/planet')]);
      if (!el || dead) return;
      const renderer = new T.WebGLRenderer({ canvas: el, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
      const planet = createPlanet(new T.Vector3(-0.47, 0.64, 0.77).normalize(), new T.Color('#78baff'));
      const scene = new T.Scene(),
        cam = new T.PerspectiveCamera(39, 1, 0.01, 50);
      cam.position.z = 3.12;
      scene.add(planet.group);
      const loader = new T.TextureLoader();
      let raf = 0,
        last = NaN;
      const obs = new ResizeObserver(() => {
        if (el.clientWidth && el.clientHeight) {
          renderer.setSize(el.clientWidth, el.clientHeight, false);
          last = NaN;
        }
      });
      obs.observe(el);
      dispose = () => {
        cancelAnimationFrame(raf);
        obs.disconnect();
        planet.group.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.geometry.dispose();
            o.material.dispose();
          }
        });
        renderer.dispose();
      };
      const maps = await Promise.all(
        ['earth-day', 'earth-clouds'].map((name) => loader.loadAsync('/media/' + name + '.webp')),
      );
      if (dead) {
        maps.forEach((m) => m.dispose());
        return;
      }
      maps[0].colorSpace = T.SRGBColorSpace;
      planet.setMaps(maps[0], maps[1]);
      const close = dispose;
      dispose = () => {
        close();
        maps.forEach((m) => m.dispose());
      };

      const frame = () => {
        if (last !== spin.current && el.clientWidth) {
          last = spin.current;
          planet.update(-2.83 + last * 2 * Math.PI, 0.005, 1, 0);
          renderer.render(scene, cam);
        }
        raf = requestAnimationFrame(frame);
      };
      frame();
      setReady(true);
    }
    mount().catch(() => {
      if (!dead) {
        setReady(false);
        view(true);
      }
    });
    return () => {
      dead = true;
      dispose();
    };
  }, []);
  return (
    <main className="universe homeWidth">
      <div>
        <span className="kicker rule">Solar system · 03</span>
        <h1 className="display">Earth.</h1>
        <label className="universe-question">
          Ask about Earth
          <textarea rows={2} maxLength={500} value={question} onChange={(e) => ask(e.target.value)} />
        </label>
        <div className="facts">
          <div className="line">
            <span className="micro">One rotation</span>23.9 hours
          </div>
          <div className="line">
            <span className="micro">One orbit</span>365.25 days
          </div>
          <a href="https://science.nasa.gov/earth/facts/" target="_blank" rel="noreferrer">
            NASA · Earth facts <ArrowUpRight />
          </a>
        </div>
        <button
          className="primary large"
          disabled={!question.trim()}
          onClick={() =>
            start(
              question,
              { ...model, spin: diagram ? model.spin : spin.current, three: !diagram || model.three },
              false,
            )
          }
        >
          Create roadmap <ArrowRight />
        </button>
        <p className="subline">
          {connected
            ? 'Uses your ChatGPT plan and the current Earth view.'
            : 'Explore Earth’s rotation and orbit in a prepared lesson.'}
        </p>
        {connected && (
          <button
            onClick={() =>
              start(
                'Why does Earth have days and years?',
                { ...model, spin: diagram ? model.spin : spin.current },
                true,
              )
            }
          >
            Try the Earth sample <ArrowUpRight />
          </button>
        )}
        <a className="miniLink" href="/learn/orbits/">
          Explore the orbit sample <ArrowUpRight />
        </a>
      </div>
      <div className="earthHero">
        <div className="spaceStage" hidden={diagram}>
          <div className="globe" style={{ transform: 'scale(' + zoom + ')' }}>
            {!ready && <img src="/media/world.jpg" alt="Earth" />}
            <canvas
              ref={canvas}
              aria-label="Drag to rotate Earth"
              onPointerDown={(e) => {
                drag.current = { x: e.clientX, angle: spin.current };
                e.currentTarget.setPointerCapture(e.pointerId);
                play(false);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId))
                  spin.current = drag.current.angle + (e.clientX - drag.current.x) / 530;
              }}
            />
            <div className="planetRing">
              <i />
            </div>
          </div>
        </div>
        {diagram && (
          <Earth
            model={model}
            set={(p) => {
              if (p.spin !== undefined) spin.current = p.spin;
              update((m) => ({ ...m, ...p }));
            }}
            select={() => play(false)}
          />
        )}
        <div className="orbitTools">
          <button onClick={() => play(!playing)}>
            {playing ? <Pause /> : <Play />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            onClick={() => {
              update((m) => ({ ...m, spin: spin.current }));
              view(!diagram);
            }}
            disabled={!ready}
          >
            {diagram ? 'Globe' : 'Diagram'}
          </button>
          <button
            onClick={() => {
              spin.current = 0.04;
              scale(1);
              update(initialModel(catalogue[2].plan.steps[0]));
            }}
            aria-label="Reset view"
          >
            <RotateCcw />
          </button>
          {!diagram && (
            <>
              <button aria-label="Zoom out" disabled={zoom <= 0.7} onClick={() => scale(zoom - 0.15)}>
                <Minus />
              </button>
              <button aria-label="Zoom in" disabled={zoom >= 1.4} onClick={() => scale(zoom + 0.15)}>
                <Plus />
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
