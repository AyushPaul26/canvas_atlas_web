import { checkStudentText } from '../../../../packages/protocol/src/student-safety.ts';
import { savePractice } from './memory/book';
import { useState, useEffect, useRef, type ReactNode, type PointerEvent as PE } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  ClosedCaption,
  Eraser,
  Lightbulb,
  List,
  MessageCircle,
  MousePointer2,
  Pause,
  PenLine,
  Play,
  RotateCcw,
  Send,
  SkipBack,
  Sun,
  Undo2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Account, Attempt, Lesson, Prefs, Stroke } from '../../../../packages/protocol/src/classroom';
import { modelId } from './live/ModelPicker';
import { assisted, correct, cueAt, cueStart, duration, explain, initialModel } from './lessons';
import { clipText, request, speak } from './store';
import { Boundary } from './Boundary';
import { Visual } from './Visual';
import { Brand, Source } from './shared';
import { prime, voiceTitle } from './speech';
export type PlayerProps = {
  item: Lesson;
  update: (l: Lesson) => void;
  leave: (dest: string) => void;
  prefs: Prefs;
  change: (p: Prefs) => void;
  account: Account | null;
  voiceControls: ReactNode;
  modelPicker?: (disabled?: boolean, compact?: boolean) => ReactNode;
  teachLive?: () => void;
  saved: boolean;
  onSave: () => void;
};
type Panel = 'ask' | 'source' | 'plan' | 'voice' | '';
type Tool = 'select' | 'pen' | 'erase';
const clock = (t: number) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
const colors = { sky: '#5f98dc', gold: '#efaa42', mint: '#43bb8b' };
export function Player({
  item,
  update,
  leave,
  prefs,
  change,
  account,
  voiceControls,
  teachLive,
  saved,
  onSave,
}: PlayerProps) {
  const { plan, index, model } = item;
  const step = plan.steps[index],
    id = step.id;
  const answers = item.attempts[id] ?? [],
    last = answers.at(-1);
  const solved = !!last?.correct,
    helped = assisted(item, id);
  const ink = item.ink[id] ?? [],
    chat = item.chat[id] ?? [];
  const length = duration(step);
  const [time, move] = useState(Math.min(length, item.elapsed));
  const [running, play] = useState(item.elapsed === 0 && !solved);
  const [panel, setPanel] = useState<Panel>('');
  const [tool, choose] = useState<Tool>('select');
  const [color, setColor] = useState<Stroke['color']>('gold');
  const draftStep = item.workspaces?.[id];
  const [zoom, setZoom] = useState(draftStep?.zoom ?? 1);
  const [alt, another] = useState(draftStep?.alt ?? false);
  const [focus, select] = useState(draftStep?.focus ?? '');
  const [text, setText] = useState(draftStep?.text ?? '');
  const [question, ask] = useState(draftStep?.question ?? '');
  const [busy, wait] = useState(false);
  const [reason, setReason] = useState(draftStep?.reason ?? '');
  const [notice, report] = useState('');
  const [caption, cc] = useState(true);
  const [interactive, experiment] = useState(false);
  const [readBack, read] = useState('');
  const [readConfirmed, confirm] = useState(false);
  const [disclose, discloseAnswer] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const trace = useRef<Stroke | null>(null);
  const [draft, draw] = useState<Stroke | null>(null);
  const [preparing, prepare] = useState(false);
  const [voiceDone, finish] = useState(false);
  const [seek, seekID] = useState(0);
  const wasPlaying = useRef(false);
  const cancel = useRef<AbortController | null>(null);
  const previous = useRef(item);
  previous.current = item;
  function patch(delta: Partial<Lesson>) {
    const latest = previous.current;
    const position = {
      focus,
      zoom,
      text,
      reason,
      question,
      alt,
      elapsed: delta.index === undefined ? (delta.elapsed ?? latest.elapsed) : time,
      model: delta.index === undefined ? (delta.model ?? latest.model) : latest.model,
    };
    const fresh = {
      ...latest,
      ...delta,
      workspaces: { ...latest.workspaces, [id]: position },
      touched: Date.now(),
    };
    previous.current = fresh;
    update(fresh);
  }
  const phase = cueAt(step, time),
    current = step.cues[phase];
  const complete = time >= length - 0.005;
  const end = cueStart(step, phase + 1);
  const voice = prefs.voice.provider !== 'off';
  const active = running && !panel && tool === 'select' && !complete;
  const animateEarth = step.visual === 'earth' && !alt && !panel && tool === 'select' && (active || interactive);
  const mode = account?.granted && item.mode === 'live';
  useEffect(() => () => cancel.current?.abort(), []);
  useEffect(() => {
    finish(!voice);
    prepare(active && voice);
    if (!active || !voice) return;
    const ctl = new AbortController();
    const timedOut = () => {
      report('Voice timed out. Continuing with captions.');
      cc(true);
      prepare(false);
      ctl.abort();
      finish(true);
    };
    let timeout = window.setTimeout(timedOut, 40000);
    speak(prefs.voice, current, prefs.pace, ctl.signal, () => {
      clearTimeout(timeout);
      timeout = window.setTimeout(timedOut, 120000);
      prepare(false);
      prime(prefs.voice, step.cues[phase + 1]);
    })
      .then(() => {
        // Keep a short beat after narration instead of waiting out the full caption reading time.
        if (!ctl.signal.aborted) move((t) => Math.max(t, end - 0.65));
      })
      .catch((e) => {
        if (!ctl.signal.aborted) {
          if (e.name === 'NotAllowedError') play(false);
          report(e.message);
          cc(true);
        }
      })
      .finally(() => {
        clearTimeout(timeout);
        if (!ctl.signal.aborted) {
          finish(true);
          prepare(false);
        }
      });
    return () => {
      clearTimeout(timeout);
      ctl.abort();
    };
  }, [active, voice, phase, current, prefs.voice, prefs.pace, seek, step.cues, end]);
  useEffect(() => {
    if (!active || preparing) return;
    let prev = performance.now();
    const timer = setInterval(() => {
      const now = performance.now(),
        dt = Math.min(0.25, (now - prev) / 1000) * prefs.pace;
      prev = now;
      move((t) => Math.min(end - (voice && !voiceDone ? 0.02 : 0), t + dt));
    }, 45);
    return () => clearInterval(timer);
  }, [active, end, prefs.pace, voiceDone, voice, preparing]);
  useEffect(() => {
    if (complete) play(false);
    patch({ elapsed: time });
  }, [phase, complete, active, focus, zoom, text, reason, question, alt]);
  // The Earth animates here, in the player, and the lesson keeps its position every 2 s and when the animation
  // stops. Writing every 40 ms frame into the lesson re-rendered the whole classroom 25 times a second.
  const [animated, animate] = useState<Lesson['model'] | undefined>(undefined);
  const pose = useRef<Lesson['model'] | undefined>(undefined);
  useEffect(() => {
    if (!animateEarth) return;
    let prev = performance.now(),
      saved = prev,
      seen = previous.current.model;
    pose.current = seen;
    // A change made elsewhere since the last look (a step, a reset) wins over the animation's position.
    const keep = () => {
      const m = previous.current.model;
      if (m === seen && pose.current && pose.current !== m) patch({ model: pose.current });
      seen = previous.current.model;
    };
    const timer = setInterval(() => {
      const now = performance.now(),
        dt = Math.min(100, now - prev) / 1000;
      prev = now;
      if (previous.current.model !== seen) pose.current = seen = previous.current.model;
      const m = pose.current!;
      if (!m.rotate && !m.revolve) return;
      pose.current = {
        ...m,
        spin: (m.spin + (m.rotate ? dt / 6 : 0)) % 1,
        orbit: (m.orbit + (m.revolve ? dt / 32 : 0)) % 1,
      };
      animate(pose.current);
      if (now - saved > 2000) {
        saved = now;
        keep();
      }
    }, 40);
    return () => {
      clearInterval(timer);
      keep();
      pose.current = undefined;
      animate(undefined);
    };
  }, [animateEarth]);
  useEffect(() => {
    if (!panel) return;
    function ESC(e: KeyboardEvent) {
      if (e.key === 'Escape') close();
    }
    document.addEventListener('keydown', ESC);
    return () => document.removeEventListener('keydown', ESC);
  }, [panel]);
  useEffect(() => {
    if (track.current) track.current.scrollTop = panel === 'ask' ? track.current.scrollHeight : 0;
  }, [chat.length, panel, notice, busy]);
  const stop = () => {
    play(false);
    experiment(false);
    patch({ elapsed: time });
  };
  function open(p: Panel) {
    if (panel === p) {
      close();
      return;
    }
    if (!panel) wasPlaying.current = active;
    setPanel(p);
    play(false);
    patch({ elapsed: time });
    report('');
  }
  function close() {
    cancel.current?.abort();
    setPanel('');
    play(wasPlaying.current && !complete);
    report('');
  }
  function navigate(dest: string) {
    stop();
    leave(dest);
  }
  function jump(i: number) {
    if (i === index) {
      close();
      return;
    }
    if (i >= plan.steps.length) {
      patch({ elapsed: time, done: true });
      leave('recap');
      return;
    }
    const prior = item.workspaces?.[plan.steps[i].id];
    patch({ index: i, model: prior?.model ?? initialModel(plan.steps[i]), elapsed: prior?.elapsed ?? 0 });
  }
  function rewind(t: number) {
    discloseAnswer(false);
    seekID((i) => i + 1);
    move(t);
    patch({ elapsed: t });
    play(t < length);
  }
  function hint() {
    if (!solved && !helped) record({ text: '', correct: false, hinted: true });
  }
  function record(attempt: Attempt) {
    patch({ attempts: { ...item.attempts, [id]: [...answers, attempt].slice(-60) } });
  }
  function submit() {
    if (!text.trim()) return;
    stop();
    const success =
      correct(step, text) &&
      (step.visual !== 'garden' || reason === step.n + ' × ' + step.n + ' = ' + step.n ** 2);
    record({ text: text.trim().slice(0, 300), correct: success, hinted: helped || disclose, reason });
    // A wrong choice is remembered with its question, so a warm-up can ask it again.
    const answer = step.options.indexOf(step.answer);
    if (!success && step.options.includes(text) && text !== step.answer)
      void savePractice({
        topic: plan.title,
        concept: step.title,
        question: step.question,
        said: text,
        correct: false,
        belief: '“' + text + '” answers “' + step.question + '”',
        fix: step.why,
        ...(step.options.length <= 4 ? { check: { question: step.question, options: step.options, answer, why: step.why.slice(0, 240) } } : {}),
      });
    if (success) {
      move(length);
      patch({ elapsed: length });
      if (step.visual === 'divide') patch({ model: { ...model, layout: 2 } });
    }
  }
  function setInk(lines: Stroke[]) {
    patch({ ink: { ...item.ink, [id]: lines.slice(-80) } });
    read('');
    confirm(false);
  }
  const point = (e: PE<SVGSVGElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      Math.round(((e.clientX - r.left) / r.width) * 1000),
      Math.round(((e.clientY - r.top) / r.height) * 600),
    ];
  };
  function mark(e: PE<SVGSVGElement>) {
    const [x, y] = point(e);
    if (tool === 'erase') {
      const i = ink.findLastIndex((l) => l.points.some(([a, b]) => Math.hypot(a - x, b - y) < 22));
      if (i >= 0) setInk(ink.filter((_, j) => j !== i));
    } else if (trace.current && trace.current.points.length < 3000) {
      trace.current = { color, points: [...trace.current.points, [x, y]] };
      draw(trace.current);
    }
  }
  async function readInk() {
    if (!mode || !ink.length) return;
    const c = document.createElement('canvas');
    c.width = 1000;
    c.height = 600;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 1000, 600);
    const ps = ink.flatMap((s) => s.points);
    let x1 = 1000,
      y1 = 600,
      x2 = 0,
      y2 = 0;
    ps.forEach(([x, y]) => {
      x1 = Math.max(0, Math.min(x1, x - 20));
      x2 = Math.min(1000, Math.max(x2, x + 20));
      y1 = Math.max(0, Math.min(y1, y - 20));
      y2 = Math.min(600, Math.max(y2, y + 20));
    });
    for (const line of ink) {
      ctx.beginPath();
      for (const pt of line.points) ctx.lineTo(...pt);
      ctx.strokeStyle = '#10151b';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    const crop = document.createElement('canvas');
    crop.width = Math.max(1, x2 - x1);
    crop.height = Math.max(1, y2 - y1);
    crop.getContext('2d')?.drawImage(c, -x1, -y1);
    const ctl = new AbortController();
    cancel.current = ctl;
    wait(true);
    try {
      const v = await request<{ text: string }>(
        'ai',
        {
          task: 'read',
          model: modelId(account, prefs.ai, true),
          prompt: 'Transcribe this work',
          context: '',
          image: crop.toDataURL(),
        },
        ctl.signal,
      );
      read(v.text.slice(0, 500));
      confirm(false);
    } catch (e) {
      if (!ctl.signal.aborted) report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function send(q: string) {
    if (!q.trim() || busy) return;
    q = q.trim().slice(0, 590);
    const ctl = new AbortController();
    cancel.current = ctl;
    wait(true);
    report('');
    try {
      checkStudentText(q);
      const a = mode
        ? (
            await request<{ text: string }>(
              'ai',
              {
                task: 'ask',
                model: modelId(account, prefs.ai),
                prompt: q,
                context: JSON.stringify({
                  topic: plan.title,
                  step,
                  focus,
                  model,
                  confirmedWork: readConfirmed ? readBack : undefined,
                  previous: chat.slice(-2),
                  language: prefs.language,
                  material: clipText(item.source).slice(0, 3200),
                }).slice(0, 13000),
              },
              ctl.signal,
            )
          ).text
        : explain(step, q, focus, model);
      if (!ctl.signal.aborted) {
        if (step.help.some(([question]) => question === q)) hint();
        patch({ chat: { ...item.chat, [id]: [...chat, { q, a }].slice(-50) } });
        ask('');
      }
    } catch (e) {
      if (!ctl.signal.aborted) report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const points = (s: Stroke) => s.points.map((v) => v.join(',')).join(' ');
  const atEnd = index === plan.steps.length - 1;
  const questionOpen = complete || disclose;
  return (
    <div className={'player ' + (prefs.paper ? 'paper ' : '') + (active ? 'moving' : '')}>
      <header className="bar lessonbar">
        <Brand />
        <button className="topicName" onClick={() => open('plan')}>
          {plan.title}
        </button>
        <div className="segments">
          <span className="micro">
            Step 0{index + 1} / 0{plan.steps.length}
          </span>
          {plan.steps.map((s, i) => (
            <button
              title={s.title}
              aria-label={'Open ' + s.title}
              key={s.id}
              className={i <= index ? 'filled' : ''}
              onClick={() => jump(i)}
            />
          ))}
        </div>
        <button onClick={() => open('plan')}>
          <List />
          <span>Roadmap</span>
        </button>
        <button
          className="save"
          onClick={() => {
            stop();
            onSave();
          }}
        >
          {saved ? 'Save & exit' : 'Save progress'} <ArrowRight />
        </button>
      </header>
      {teachLive && (
        <div className="legacy-live">
          <span>Prepared lesson</span>
          <button
            onClick={() => {
              stop();
              teachLive();
            }}
          >
            Teach this topic live <ArrowRight />
          </button>
        </div>
      )}
      <div className="work">
        <main className="stage">
          <div className="stageTitle">
            <div>
              <span className="kicker glow">
                {panel
                  ? 'Lesson paused'
                  : questionOpen
                    ? 'Your turn'
                    : active
                      ? preparing
                        ? 'Preparing voice…'
                        : mode
                          ? 'Atlas is teaching'
                          : 'Sample lesson'
                      : 'Paused'}
              </span>
              <h1>{step.title}</h1>
            </div>
            <div className="viewtools">
              <button aria-label="Zoom out" disabled={zoom <= 0.75} onClick={() => setZoom(zoom - 0.25)}>
                <ZoomOut />
              </button>
              <button onClick={() => setZoom(1)} title="Reset zoom">
                {Math.round(zoom * 100)}%
              </button>
              <button aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom(zoom + 0.25)}>
                <ZoomIn />
              </button>
              <button
                onClick={() => change({ ...prefs, paper: !prefs.paper })}
                aria-label={prefs.paper ? 'Board view' : 'Paper view'}
                title="Change surface"
              >
                <Sun />
              </button>
            </div>
          </div>
          <div className="boardSpace">
            <div className="pencils">
              {(
                [
                  ['select', MousePointer2, 'Select'],
                  ['pen', PenLine, 'Draw'],
                  ['erase', Eraser, 'Erase'],
                ] as const
              ).map(([t, Icon, name]) => (
                <button
                  key={t}
                  title={name}
                  aria-label={name}
                  aria-pressed={tool === t}
                  onClick={() => {
                    if (t !== 'select') stop();
                    choose(t);
                  }}
                >
                  <Icon />
                </button>
              ))}
              <button
                aria-label="Change ink colour"
                onClick={() => setColor(color === 'gold' ? 'sky' : color === 'sky' ? 'mint' : 'gold')}
              >
                <b style={{ background: colors[color] }} />
              </button>
              <button aria-label="Undo stroke" disabled={!ink.length} onClick={() => setInk(ink.slice(0, -1))}>
                <Undo2 />
              </button>
              <button aria-label="Clear ink" disabled={!ink.length} onClick={() => setInk([])}>
                <RotateCcw />
              </button>
            </div>
            <div className="viewport">
              <div
                className="board"
                style={{
                  width: Math.max(zoom, 1) * 100 + '%',
                  height: Math.max(zoom, 1) * 100 + '%',
                  transform: 'scale(' + Math.min(zoom, 1) + ')',
                }}
              >
                <Boundary label="visual" reset={step}>
                  <Visual
                    step={step}
                    model={animated ?? model}
                    phase={phase}
                    alt={alt}
                    reveal={solved || disclose}
                    select={(label) => {
                      select(label);
                      stop();
                    }}
                    set={(m) => {
                      patch({ model: { ...(pose.current ?? previous.current.model), ...m } });
                      if (step.visual === 'earth') experiment(true);
                    }}
                  />
                </Boundary>
                <svg
                  className={'ink ' + tool}
                  viewBox="0 0 1000 600"
                  preserveAspectRatio="none"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    trace.current = { points: [], color };
                    mark(e);
                  }}
                  onPointerMove={(e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) mark(e);
                  }}
                  onPointerCancel={() => {
                    draw(null);
                    trace.current = null;
                  }}
                  onPointerUp={(e) => {
                    if (tool === 'pen' && trace.current) {
                      mark(e);
                      setInk([...ink, trace.current]);
                    }
                    trace.current = null;
                    draw(null);
                  }}
                >
                  {(draft ? [...ink, draft] : ink).map((s, i) => (
                    <polyline
                      key={i}
                      points={points(s)}
                      fill="none"
                      stroke={colors[s.color]}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </svg>
              </div>
            </div>
            {focus && (
              <button className="selection" onClick={() => select('')}>
                {focus} <X />
              </button>
            )}
          </div>
          <div className="teacher">
            {notice && !panel && (
              <div className="warning" role="status">
                {notice}
              </div>
            )}
            {questionOpen ? (
              <div className="response">
                {solved ? (
                  <div className="result">
                    <span>
                      <Check />
                      {last.hinted ? 'With help' : 'Correct'}
                    </span>
                    {step.why}
                  </div>
                ) : (
                  <>
                    <strong>{step.question}</strong>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        submit();
                      }}
                    >
                      {step.options.length ? (
                        step.options.map((o) => (
                          <button type="button" key={o} aria-pressed={o === text} onClick={() => setText(o)}>
                            {o}
                          </button>
                        ))
                      ) : (
                        <input
                          value={text}
                          onChange={(e) => setText(e.target.value)}
                          autoComplete="off"
                          aria-label="Your answer"
                          maxLength={200}
                          placeholder={step.visual === 'garden' ? 'Length in m' : 'Your answer'}
                        />
                      )}
                      {step.visual === 'garden' && (
                        <select
                          value={reason}
                          aria-label="Choose a reason"
                          onChange={(e) => setReason(e.target.value)}
                        >
                          <option value="">Why?</option>
                          {[
                            step.n + ' + ' + step.n + ' = ' + step.n * 2,
                            step.n + ' × ' + step.n + ' = ' + step.n ** 2,
                            step.n ** 2 + ' ÷ 2 = ' + step.n ** 2 / 2,
                          ].map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      )}
                      <button className="primary" disabled={!text.trim() || (step.visual === 'garden' && !reason)}>
                        Check answer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          hint();
                          report(step.hint);
                        }}
                      >
                        Hint
                      </button>
                    </form>
                    {last?.text && !last.correct && !disclose && (
                      <small className="warning" role="status">
                        Try again.{' '}
                        {step.visual === 'divide' && Number(last.text) === 18
                          ? '18 is the length of one row in a 2 × 18 rectangle. Compare the edges.'
                          : step.hint}
                      </small>
                    )}
                    {disclose ? (
                      <small>{step.why}</small>
                    ) : (
                      last && (
                        <button
                          className="subtle"
                          onClick={() => {
                            hint();
                            discloseAnswer(true);
                          }}
                        >
                          Show the explanation
                        </button>
                      )
                    )}
                  </>
                )}
              </div>
            ) : (
              caption && (
                <p className="caption">
                  <span className="bars" aria-hidden>
                    {[6, 13, 21, 9, 17, 11, 5].map((h, i) => (
                      <i style={{ height: h, animationDelay: i * 0.15 + 's' }} key={i} />
                    ))}
                  </span>
                  {current}
                </p>
              )
            )}
          </div>
          <footer className="transport">
            <input
              className="timeline"
              type="range"
              aria-label="Lesson progress"
              min="0"
              max={length}
              step=".01"
              value={time}
              style={{
                background: 'linear-gradient(to right,var(--sky) ' + (time / length) * 100 + '%,var(--line) 0)',
              }}
              onChange={(e) => rewind(+e.target.value)}
            />
            <div className="controls">
              <button
                className="round"
                aria-label={complete ? 'Replay' : active ? 'Pause' : 'Play'}
                onClick={() => {
                  choose('select');
                  if (complete) rewind(0);
                  else if (active) stop();
                  else {
                    report('');
                    play(true);
                  }
                }}
              >
                {complete ? <RotateCcw /> : active ? <Pause /> : <Play />}
              </button>
              <button
                title="Replay phrase"
                aria-label="Replay phrase"
                onClick={() => rewind(cueStart(step, phase))}
              >
                <SkipBack />
              </button>
              <span className="clock">
                {clock(time)} / {clock(length)}
              </span>
              <button
                title={'Teacher voice · ' + voiceTitle(prefs.voice)}
                aria-label="Voice settings"
                onClick={() => open('voice')}
              >
                {voice ? <Volume2 /> : <VolumeX />}
                <span className="voiceLabel">Voice</span>
              </button>
              <button title="Captions" aria-label="Captions" aria-pressed={caption} onClick={() => cc(!caption)}>
                <ClosedCaption />
              </button>
              <button
                aria-label="Playback speed"
                onClick={() => change({ ...prefs, pace: prefs.pace === 1 ? 1.5 : prefs.pace === 1.5 ? 0.75 : 1 })}
              >
                {prefs.pace}×
              </button>
              <div className="grow" />
              <button className="sourceButton" aria-label="View source" onClick={() => open('source')}>
                <BookOpen />
                <span>View source</span>
              </button>
              <button className="askBtn" onClick={() => open('ask')}>
                <MessageCircle />
                Quick Ask
              </button>
              <button
                className={solved ? 'primary' : 'next'}
                title={atEnd ? 'Finish lesson' : solved ? 'Next step' : 'Skip this step'}
                aria-label={atEnd ? 'Finish lesson' : 'Next step'}
                onClick={() => jump(index + 1)}
              >
                <span>{atEnd ? 'Finish' : solved ? 'Next' : 'Skip'}</span>
                <ArrowRight />
              </button>
            </div>
          </footer>
        </main>
        {panel && (
          <aside className="side" aria-label="Lesson panel">
            <div className="line">
              <h2>
                {{ ask: 'Quick Ask', plan: 'Roadmap', source: 'Lesson source', voice: 'Teacher voice' }[panel]}
              </h2>
              <button aria-label="Close panel" onClick={close}>
                <X />
              </button>
            </div>
            <div className="scroll" ref={track}>
              {panel === 'plan' && (
                <>
                  <p>{plan.reason}</p>
                  {plan.steps.map((s, i) => (
                    <button
                      key={s.id}
                      onClick={() => jump(i)}
                      className={'navStep ' + (index === i ? 'active' : '')}
                    >
                      <span>0{i + 1}</span>
                      {s.title}
                      {item.attempts[s.id]?.some((a) => a.correct) && <Check />}
                    </button>
                  ))}
                  <button onClick={() => navigate('roadmap')}>
                    Edit roadmap <ArrowRight />
                  </button>
                  <button onClick={() => navigate('home')}>Exit to workspace</button>
                </>
              )}
              {panel === 'voice' && voiceControls}
              {panel === 'source' && <Source lesson={item} />}
              {panel === 'ask' && (
                <>
                  <div className="micro">
                    {mode ? 'Connected tutor' : 'Guided sample'} · Step {index + 1}
                  </div>
                  <p>{focus || step.question}</p>
                  {step.visual !== 'earth' && (
                    <button
                      onClick={() => {
                        another(!alt);
                        hint();
                        close();
                      }}
                    >
                      <Lightbulb />
                      {alt ? 'Back to diagram' : 'Explain it another way'}
                    </button>
                  )}
                  {step.visual === 'divide' && (
                    <button
                      onClick={() => {
                        hint();
                        patch({ model: { ...model, layout: (model.layout + 1) % 3 } });
                        close();
                      }}
                    >
                      Rearrange the tiles <ArrowRight />
                    </button>
                  )}
                  {step.help.map(([q]) => (
                    <button key={q} onClick={() => send(q)}>
                      {q}
                      <ChevronRight />
                    </button>
                  ))}
                  {(ink.length > 0 || step.visual === 'divide') && (
                    <details>
                      <summary>Check my working</summary>
                      {ink.length > 0 && mode ? (
                        <button onClick={readInk} disabled={busy}>
                          Send my drawn strokes for transcription
                        </button>
                      ) : (
                        <p>
                          {step.visual === 'divide'
                            ? 'Try the prepared calculation, or enter your own.'
                            : 'Type what you wrote. Sample mode keeps your ink on this device.'}
                        </p>
                      )}
                      {readBack.includes('[?]') && (
                        <p className="warning">Check each [?] against the original before confirming.</p>
                      )}
                      <input
                        aria-label="Confirm working"
                        value={readBack}
                        maxLength={500}
                        placeholder="36 ÷ 2 = 18"
                        onChange={(e) => {
                          read(e.target.value);
                          confirm(false);
                        }}
                      />
                      <button
                        disabled={readBack.includes('[?]') || (!readBack && step.visual !== 'divide')}
                        onClick={() => {
                          confirm(true);
                          if (!readBack) read('36 ÷ 2 = 18');
                        }}
                      >
                        {readConfirmed ? 'Confirmed' : 'Confirm transcription'}
                      </button>
                      {readConfirmed && (
                        <button onClick={() => send('Can you explain this working? ' + readBack)}>
                          Explain my work
                        </button>
                      )}
                    </details>
                  )}
                  {chat.map(({ q, a }, i) => (
                    <div key={i} className="exchange">
                      <p>{q}</p>
                      <b>Atlas</b>
                      <div>{a}</div>
                    </div>
                  ))}
                  {busy && <p role="status">Reading this step…</p>}
                </>
              )}
              {notice && <p className="warning">{notice}</p>}
            </div>
            {panel === 'ask' && (
              <form
                className="chatBox"
                onSubmit={(e) => {
                  e.preventDefault();
                  send(question);
                }}
              >
                <input
                  aria-label="Ask about this step"
                  placeholder="Ask about this step…"
                  maxLength={500}
                  value={question}
                  onChange={(e) => ask(e.target.value)}
                />
                <button aria-label="Send question" disabled={busy || !question.trim()}>
                  <Send />
                </button>
              </form>
            )}
            <button onClick={close}>
              <ArrowLeft />
              Back to my work
            </button>
          </aside>
        )}
      </div>
    </div>
  );
}
