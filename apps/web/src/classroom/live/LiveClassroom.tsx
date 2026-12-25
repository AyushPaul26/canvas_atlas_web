import { useEffect, useRef, useState } from 'react';
import { NEMOTRON_ID, SUPER_ID } from '../../../../../packages/protocol/src/classroom';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  CornerUpLeft,
  Crop,
  Eraser,
  FileImage,
  Lightbulb,
  List,
  LoaderCircle,
  MessageCircle,
  MousePointer2,
  Pause,
  PenLine,
  Play,
  Keyboard,
  MessagesSquare,
  ScanText,
  Send,
  Sun,
  Undo2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import type { Material } from '../../../../../packages/protocol/src/classroom';
import { frameFor, putFrame, boardChange } from '../../../../../packages/teacher/src/live/reducer';
import type { PlayerProps } from '../Player';
import { Brand, Modal, Source } from '../shared';
import { PhotoCrop } from '../PhotoCrop';
import { openMaterial, request, speak } from '../store';
import { Activity } from './Activity';
import { modelId, chosenModel, ModelLabel } from './ModelPicker';
import { canConverse, canListen, voiceTitle } from '../speech';
import { flag } from '../flags';
import { VoiceBar } from '../voice/VoiceBar';
import { MemoryCard } from '../memory/MemoryCard';
import { useVoiceConversation } from '../voice/useVoiceConversation';
import type { Utterance } from '../voice/session';
import { TimingPanel } from '../TimingPanel';
import {
  controlIntent,
  isBackchannel,
  isConfusion,
  isFiller,
  isQuestion,
  looksLikeAnswer,
} from '../../../../../packages/teacher/src/live/intent';
import { Boundary } from '../Boundary';
import { Board } from './Board';
import { useTeacher } from './useTeacher';
import { Ink, cropInk, type Tool } from './Ink';
import { Mic } from './Mic';
import { MathText } from './MathText';
import './live.css';

export function LiveClassroom(props: PlayerProps) {
  const { item, leave, prefs, change, voiceControls, account } = props;
  const {
    live,
    issue,
    warn,
    thinking,
    preparing,
    phase,
    paused,
    speaking,
    narration,
    pause,
    interrupt,
    isSpeaking,
    holdNext,
    send,
    replay,
    retry,
    repeat,
    stopRequest,
    cancel,
    asideCue,
    write,
    patch,
    changeLesson,
    current,
  } = useTeacher(props);
  const step = item.plan.steps[item.index],
    goal = step.goal!,
    f = frameFor(item),
    id = step.id;
  const ink = item.ink[id] ?? [],
    r = f.reply,
    side = f.aside;
  const [asking, ask] = useState(!!side || !!f.ask);
  const [simulation, simulate] = useState(!f.reply);
  const [zoom, scale] = useState(1),
    [tool, setTool] = useState<Tool>('pointer');
  const [modal, open] = useState(''),
    [photo, attach] = useState<Material>(),
    [image, preview] = useState(''),
    [text, read] = useState('');
  const [reading, busy] = useState(false);
  const [mic, setMic] = useState(''),
    [direct, auto] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = transcript.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [item.tutor!.revision, f.cue, asideCue, asking, side, thinking, issue]);
  const voiceBusy = !!mic;
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    let stopped = false;
    const raf = requestAnimationFrame(() => {
      const active = el
        .getAnimations({ subtree: true })
        .filter(
          (anim) => anim.playState === 'running' && Number.isFinite(anim.effect?.getComputedTiming().endTime),
        );
      if (!active.length) {
        setDrawing(false);
        return;
      }
      setDrawing(true);
      void Promise.allSettled(active.map((a) => a.finished)).then(() => {
        if (!stopped) setDrawing(false);
      });
    });
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
    };
  }, [item.tutor!.revision, f.cue, asideCue, f.rows, f.variable, side]);
  useEffect(() => {
    if (side) ask(true);
  }, [side]);
  useEffect(() => {
    setMic('');
  }, [asking, thinking, modal]);
  const vision = useRef<AbortController | undefined>(undefined);
  const file = useRef<HTMLInputElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const last = item.index === item.plan.steps.length - 1;
  const canRead = live && chosenModel(account, prefs.ai)?.image;
  const active = side ?? r,
    cue = active?.cues[side ? asideCue : f.cue] ?? active?.cues[0];
  const question =
    goal.kind === 'parabola'
      ? 'How many distinct real roots can you see at c = ' + f.variable + '?'
      : (r?.question ?? goal.evidence);
  useEffect(() => () => vision.current?.abort(), []);
  // Continuous voice: what Atlas is saying now (to recognise its own echo) and how to route what was heard.
  const echo = useRef('');
  echo.current = [cue?.say, active?.question].filter(Boolean).join(' ');
  const voice = useVoiceConversation({
    available: flag('voiceConversation') && canConverse(),
    awaitingAnswer: !!r && !speaking && !thinking && !f.success,
    routing: {
      onUtterance: hear,
      onInterrupt: () => {
        interrupt();
        simulate(false);
      },
      // Resume only if nothing else happened meanwhile (the student paused, opened a question or a dialog, or started typing).
      onFalseInterrupt: () => {
        if (paused && !asking && !modal && document.activeElement !== input.current) replay();
      },
      onError: warn,
      teacherSpeaking: isSpeaking,
      echoReference: () => echo.current,
      busy: () => thinking,
    },
    checkEcho:
      prefs.voice.provider === 'off'
        ? undefined
        : (signal) => speak(prefs.voice, 'Voice conversation is on. You can talk to me any time.', prefs.pace, signal),
  });
  // Push-to-talk and voice conversation never run together. A recording that was under way when voice conversation
  // started is cancelled, and anything it reports afterwards is ignored, so the status cannot stick on "Listening".
  const voiceOn = useRef(false);
  voiceOn.current = voice.on;
  useEffect(() => {
    if (voice.on) setMic('');
  }, [voice.on]);
  // While the reel plays over the lesson, voice conversation stops listening: it used to hear the reel's own voice
  // and take it for the student. It listens again when the reel closes, unless the student had muted it themselves.
  const voiceNow = useRef(voice);
  voiceNow.current = voice;
  useEffect(() => {
    let mutedHere = false;
    const reel = (e: Event) => {
      const v = voiceNow.current;
      if ((e as CustomEvent<boolean>).detail) {
        if (v.on && !v.muted) {
          v.mute(true);
          mutedHere = true;
        }
      } else if (mutedHere) {
        mutedHere = false;
        if (voiceNow.current.on) voiceNow.current.mute(false);
      }
    };
    window.addEventListener('atlas-reel', reel);
    return () => window.removeEventListener('atlas-reel', reel);
  }, []);
  const typedAt = useRef(0);
  const replayLater = useRef(replay);
  replayLater.current = replay;
  const lastSpoken = useRef<{ text: string; at: number; kind: 'ask' | 'answer' } | undefined>(undefined);
  function dialog(name: string) {
    pause();
    simulate(false);
    open(name);
  }
  function close() {
    vision.current?.abort();
    busy(false);
    open('');
    attach(undefined);
    preview('');
    read('');
  }
  function questionMode() {
    if (!asking) patch({ resume: speaking });
    pause();
    ask(true);
    setTool('pointer');
    setTimeout(() => input.current?.focus(), 0);
  }
  function restore() {
    cancel();
    warn('');
    ask(false);
    patch({ aside: undefined, original: undefined, ask: '', resume: false, method: 'typed' });
    if (f.resume) replay();
  }
  function finish(skip = false) {
    cancel();
    const next = putFrame(current.current, {
      skipped: skip && !f.success,
      aside: undefined,
      ask: '',
      original: undefined,
    });
    if (!last) {
      write({ ...next, index: item.index + 1 });
      return;
    }
    write({ ...next, done: next.plan.steps.every((s) => next.tutor!.frames[s.id]?.success) });
    leave('recap');
  }
  function select(label: string) {
    pause();
    simulate(false);
    patch({ focus: label.slice(0, 250) });
  }
  function setInk(lines: typeof ink) {
    if (lines.length > 80) {
      warn('The board has 80 strokes. Erase one to continue.');
      return;
    }
    const l = current.current;
    write(putFrame({ ...l, ink: { ...l.ink, [id]: lines } }, { crop: undefined }));
  }
  function review(img: string) {
    preview(img);
    read('');
    warn('');
    open('review');
  }
  async function transcribe() {
    if (!canRead || !image || reading) return;
    const ctl = new AbortController();
    vision.current = ctl;
    busy(true);
    warn('');
    try {
      const result = await request<{ text: string }>(
        'ai',
        {
          task: 'read',
          prompt: 'Transcribe only this selected work. Preserve ambiguous maths symbols as [?].',
          model: modelId(account, prefs.ai, true),
          image,
          context: '',
        },
        ctl.signal,
      );
      if (!ctl.signal.aborted) read(result.text);
    } catch (e) {
      if (!ctl.signal.aborted) warn((e as Error).message);
    } finally {
      if (!ctl.signal.aborted) busy(false);
    }
  }
  function draft(value: string, method: 'voice' | 'photo' | 'ink' | 'typed') {
    patch({ [asking ? 'ask' : 'draft']: value.slice(0, 500), method });
  }
  const turns = item.tutor!.log.filter((e) => e.step === id);
  const recent = turns.findLast((e) => e.event.kind === 'answer');
  /** Route one spoken utterance from the continuous voice session. */
  function hear(u: Utterance) {
    const text = u.text.trim();
    if (!text) return;
    const fr = frameFor(current.current);
    if (input.current && document.activeElement === input.current && Date.now() - typedAt.current < 8000) {
      // While the student is typing, speech goes into the box instead of being sent.
      draft(((asking ? fr.ask : fr.draft) + ' ' + text).trim(), 'voice');
      return;
    }
    const intent = controlIntent(text);
    if (intent === 'pause') {
      pause();
      if (thinking) holdNext();
      simulate(false);
      return;
    }
    if (intent === 'resume') {
      if (asking && fr.aside) restore();
      else if (paused) replay();
      else if (live && fr.reply && !fr.success && !thinking) advance();
      return;
    }
    if (intent === 'repeat') return replay(true);
    if (intent === 'slower' || intent === 'faster') {
      const pace = Math.round((prefs.pace + (intent === 'slower' ? -0.15 : 0.15)) * 100) / 100;
      change({ ...prefs, pace: Math.min(1.5, Math.max(0.75, pace)) });
      // Resume after the new speed has reached the narrator.
      if (u.interrupted) setTimeout(() => replayLater.current(), 80);
      return;
    }
    if (intent === 'back') return asking ? restore() : undefined;
    if (intent === 'next') return fr.success ? finish() : undefined;
    if (intent === 'done') return;
    // "Okay", "mm-hmm", "hmm" or a recognizer invention like "Thank you" carries nothing to grade.
    // Said over Atlas, it is not a real interruption: carry on from where it stopped.
    if (isBackchannel(text) || isFiller(text)) {
      if (u.interrupted) replay();
      return;
    }
    if (!fr.reply) {
      warn('Atlas is still preparing this goal. Try again in a moment.');
      return;
    }
    const previous = lastSpoken.current;
    if (thinking) {
      // A pause split one answer in two: send both parts together as one turn.
      if (previous && Date.now() - previous.at < 4000) {
        cancel();
        const merged = (previous.text + ' ' + text).trim().slice(0, 500);
        lastSpoken.current = { ...previous, text: merged, at: Date.now() };
        route(merged, previous.kind, u.interrupted);
        return;
      }
      // Never cancel Atlas mid-reply for an unrelated remark. Keep the words where the student can send them.
      draft(((asking ? fr.ask : fr.draft) + ' ' + text).trim(), 'voice');
      warn('Atlas is still answering. Your words are in the box. Send them when you are ready.');
      return;
    }
    // Questions and "I don't get it" go to the temporary board; the original task stays open. A short
    // tentative number ("Eighteen?") is still an answer.
    const kind =
      asking || fr.success || isConfusion(text) || (isQuestion(text) && !looksLikeAnswer(text)) ? 'ask' : 'answer';
    lastSpoken.current = { text, at: Date.now(), kind };
    route(text, kind, u.interrupted);
  }
  function route(text: string, kind: 'ask' | 'answer', interrupted: boolean) {
    if (kind === 'ask') {
      patch(asking ? { ask: text, method: 'voice' } : { ask: text, method: 'voice', resume: interrupted });
      ask(true);
      void send('ask', text, 'voice');
      return;
    }
    // A hands-free answer to the open question. Each utterance is sent once with its own command key.
    patch({ draft: text, method: 'voice' });
    void send('answer', text, 'voice');
  }
  function spoken(text: string) {
    const message = text.trim().slice(0, 500);
    if (!message) return;
    const interrupt = !asking && isQuestion(message);
    if (interrupt) {
      patch({ ask: message, method: 'voice', resume: false });
      ask(true);
      if (direct && !message.includes('[?]')) void send('ask', message, 'voice');
    } else {
      draft(message, 'voice');
      if (direct) submit(message, 'voice');
    }
  }
  function submit(text: string, method: typeof f.method) {
    const message = text.trim();
    if (!message || message.includes('[?]') || thinking) return;
    // The answer box is for answers: "What I did was halve it" or "Wait, it is 6" are answers. Only a typed question
    // mark (but not a hesitant "6?") or a plain statement of confusion turns it into a question.
    const question = asking || isConfusion(message) || (message.endsWith('?') && !looksLikeAnswer(message));
    if (question && !asking) {
      const previous = current.current.tutor!.log.findLast((e) => e.step === id && e.event.kind === 'answer');
      patch({
        resume: speaking,
        draft: previous?.reply.verdict === 'unclear' ? previous.event.text : '',
        ask: message,
      });
      ask(true);
    }
    void send(question ? 'ask' : 'answer', message, method);
  }
  function advance() {
    cancel();
    ask(false);
    patch({ resume: false });
    void send(
      'continue',
      'Continue teaching from this point. Use what I just said or changed. Demonstrate the next idea on the board and pause for me.',
    );
  }
  const receipt = turns.at(-1)?.modelUse;
  const status = (
    <Activity
      mic={mic || (voice.state === 'hearing' ? 'Hearing you' : voice.state === 'transcribing' ? 'Understanding' : '')}
      reading={reading}
      thinking={thinking}
      phase={phase}
      preparing={preparing}
      speaking={speaking}
      muted={prefs.voice.provider === 'off'}
      drawing={drawing}
      paused={paused}
      asking={asking}
      done={f.success}
      revision={item.tutor!.revision}
    />
  );
  const otherVisual = !!(side && (side.drawing?.length || side.marks.length || boardChange(goal, side)));
  return (
    <div className={'player live-room ' + (prefs.paper ? 'paper ' : '') + (speaking ? 'moving' : '')}>
      <header className="bar lessonbar">
        <Brand />
        <button
          className="topicName"
          onClick={() => {
            cancel();
            leave('roadmap');
          }}
        >
          {item.plan.title}
        </button>
        <div className="segments">
          <span className="micro">
            Goal {item.index + 1} / {item.plan.steps.length}
          </span>
          {item.plan.steps.map((s, i) => (
            <button
              key={s.id}
              aria-label={'Open ' + s.title}
              title={s.title}
              className={i === item.index || item.tutor!.frames[s.id]?.success ? 'filled' : ''}
              onClick={() => {
                if (i !== item.index) {
                  cancel();
                  changeLesson({ index: i });
                }
              }}
            />
          ))}
        </div>
        <button
          onClick={() => {
            cancel();
            leave('roadmap');
          }}
          aria-label="Roadmap"
        >
          <List />
          <span>Roadmap</span>
        </button>
        <button
          className="save"
          onClick={() => {
            cancel();
            props.onSave();
          }}
        >
          {props.saved ? 'Save & exit' : 'Save progress'} <ArrowRight />
        </button>
      </header>
      <div className="work">
        <main className="stage">
          <div className="stageTitle">
            <div>
              <span className="kicker glow">{live ? 'Live teacher · ' + (prefs.ai === NEMOTRON_ID || prefs.ai === SUPER_ID ? 'NVIDIA Nemotron' : account?.provider ?? 'ChatGPT') : 'Guided practice'}</span>
              <h1>{step.title}</h1>
            </div>
            <div className="viewtools">
              <button
                aria-label="Zoom out"
                disabled={zoom <= 1}
                onClick={() => {
                  simulate(false);
                  scale(zoom - 0.25);
                }}
              >
                <ZoomOut />
              </button>
              <button onClick={() => scale(1)}>{zoom * 100}%</button>
              <button
                aria-label="Zoom in"
                disabled={zoom >= 2}
                onClick={() => {
                  simulate(false);
                  scale(zoom + 0.25);
                }}
              >
                <ZoomIn />
              </button>
              <button title="Change surface" onClick={() => change({ ...prefs, paper: !prefs.paper })}>
                <Sun />
              </button>
            </div>
          </div>
          <div className="boardSpace">
            <div className="pencils">
              {(
                [
                  ['pointer', MousePointer2, 'Select object'],
                  ['draw', PenLine, 'Draw'],
                  ['erase', Eraser, 'Erase stroke'],
                  ['select', Crop, 'Select handwriting'],
                ] as const
              ).map(([t, Icon, name]) => (
                <button
                  key={t}
                  aria-label={name}
                  title={name}
                  disabled={otherVisual && t !== 'pointer'}
                  aria-pressed={(otherVisual ? 'pointer' : tool) === t}
                  onClick={() => {
                    pause();
                    simulate(false);
                    setTool(t);
                  }}
                >
                  <Icon />
                </button>
              ))}
              <button
                aria-label="Undo ink"
                title="Undo ink"
                disabled={otherVisual || !ink.length}
                onClick={() => setInk(ink.slice(0, -1))}
              >
                <Undo2 />
              </button>
              <button
                title="Read handwriting"
                aria-label="Read handwriting"
                disabled={otherVisual || !ink.length}
                onClick={() => {
                  pause();
                  try {
                    review(cropInk(ink, f.crop ?? [0, 0, 1000, 600]));
                  } catch (e) {
                    warn((e as Error).message);
                  }
                }}
              >
                <ScanText />
              </button>
              <button
                title="Add a photo"
                aria-label="Add a photo"
                onClick={() => {
                  pause();
                  file.current?.click();
                }}
              >
                <FileImage />
              </button>
              <input
                type="file"
                hidden
                accept="image/jpeg,image/png,image/webp"
                ref={file}
                onChange={async (e) => {
                  const image = e.target.files?.[0];
                  e.target.value = '';
                  if (image)
                    try {
                      const material = await openMaterial(image);
                      if (!material.image) throw Error('Choose an image.');
                      attach(material);
                      open('photo');
                    } catch (err) {
                      warn((err as Error).message);
                    }
                }}
              />
            </div>
            <div className="viewport">
              <div className="board" style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}>
                <div ref={surface} className="writing-surface">
                  <Boundary label="drawing" reset={f.aside ?? f.reply ?? goal}>
                    <Board
                      goal={goal}
                      asideCue={asideCue}
                      live={live}
                      frame={f}
                      choose={select}
                      patch={(p) => {
                        pause();
                        patch(p);
                      }}
                      model={item.model}
                      setModel={(p) => changeLesson({ model: { ...current.current.model, ...p } })}
                      playing={speaking}
                      paused={paused}
                      narration={narration}
                      freeze={!simulation || asking || !!modal || thinking || tool !== 'pointer'}
                    />
                  </Boundary>
                  {!otherVisual && !!f.pins?.length && (
                    <div className="board-pins">
                      {f.pins.map((note, i) => (
                        <div key={i}>
                          <button onClick={() => select(note)}>{note}</button>
                          <button
                            aria-label={'Remove note ' + (i + 1)}
                            onClick={() => patch({ pins: f.pins!.filter((_, j) => j !== i) })}
                          >
                            <X />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <Ink
                    ink={otherVisual ? [] : ink}
                    tool={otherVisual ? 'pointer' : tool}
                    box={otherVisual ? undefined : f.crop}
                    draw={setInk}
                    crop={(crop) => {
                      patch({ crop });
                      setTool('pointer');
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="lab-line">
            {goal.kind === 'earth' && !asking && (
              <button
                onClick={() => {
                  setTool('pointer');
                  simulate(!simulation);
                }}
              >
                {simulation ? 'Freeze scene' : 'Run scene'}
              </button>
            )}
            {otherVisual ? (
              <button onClick={restore}>
                Question board · Restore my work <CornerUpLeft />
              </button>
            ) : f.crop ? (
              <div className="ink-actions">
                <button
                  onClick={() => {
                    pause();
                    try {
                      review(cropInk(ink, f.crop!));
                    } catch (e) {
                      warn((e as Error).message);
                    }
                  }}
                >
                  Read selection <ScanText />
                </button>
                <button aria-label="Clear selection" onClick={() => patch({ crop: undefined })}>
                  <X />
                </button>
              </div>
            ) : tool === 'select' ? (
              <span>Drag a box around your working</span>
            ) : tool === 'draw' ? (
              <span>Write on the canvas, then select the part to read.</span>
            ) : f.focus ? (
              <button onClick={() => patch({ focus: '' })}>
                {f.focus}
                <X />
              </button>
            ) : (
              <span>
                {cue?.write ? (
                  <MathText text={cue.write} />
                ) : goal.kind === 'square' ? (
                  'Try an arrangement or select an edge.'
                ) : (
                  'Select part of the board to ask about it.'
                )}
              </span>
            )}
            {(['square', 'equation', 'parabola', 'earth', 'fraction'].includes(goal.kind) ||
              !!(r?.scene?.graph || r?.scene?.physics || r?.scene?.model || r?.scene?.controls.length)) &&
              !f.success &&
              r &&
              !asking && (
              <button disabled={thinking} onClick={() => send('experiment', 'Check my change')}>
                Check my change <ChevronRight />
              </button>
            )}
          </div>
          <div className="live-transport">
            {(speaking || paused) && (
              <button
                className="teacher-pause"
                disabled={thinking || !active || voiceBusy}
                onClick={() => {
                  if (speaking) {
                    pause();
                    simulate(false);
                  } else replay();
                }}
              >
                {speaking ? <Pause /> : <Play />}
                {speaking ? 'Pause' : 'Resume'}
              </button>
            )}
            {active && !thinking && (
              // The explanation again from its first sentence: the board performs it again with the voice.
              <button className="teacher-replay" disabled={voiceBusy} onClick={() => replay(true)} title="Replay this explanation">
                <RotateCcw />
                <span>Replay</span>
              </button>
            )}
            <button className="voice-button" onClick={() => dialog('voice')}>
              {prefs.voice.provider === 'off' ? <VolumeX /> : <Volume2 />}
              <span>
                {voiceTitle(prefs.voice)}
                {['gnani', 'elevenlabs'].includes(prefs.voice.provider)
                  ? prefs.voice.payer === 'own'
                    ? ' · Your key'
                    : ' · Atlas'
                  : ''}
              </span>
            </button>
            <button onClick={() => dialog('source')} title="Source">
              <BookOpen />
              <span>Source{goal.page ? ' · p. ' + goal.page : ''}</span>
            </button>
            <button
              className="askBtn"
              disabled={voiceBusy || (thinking && !r)}
              onClick={() => {
                if (thinking) cancel();
                if (asking) restore();
                else questionMode();
              }}
            >
              {asking ? <CornerUpLeft /> : <MessageCircle />}
              {asking ? 'Return to lesson' : 'Quick Ask'}
            </button>
          </div>
        </main>
        <aside className="mentor">
          <div className="mentor-top">
            <div className="line">
              <span className="tutor-heading">
                <MessagesSquare />
                Atlas
              </span>
              <button onClick={() => dialog('history')}>History</button>
            </div>
            {live && props.modelPicker?.(thinking || reading || voiceBusy, true)}
            {live && receipt && <ModelLabel use={receipt} />}
            {status}
            <VoiceBar voice={voice} />
            <MemoryCard lesson={item.id} />
          </div>
          <div className="mentor-scroll" ref={transcript}>
            {asking && (
              <div className="pending">
                <small>On hold</small> {question}
              </div>
            )}
            {recent && !asking && <p className="student-line">You · {recent.event.text}</p>}
            {side && <p className="student-line">You · {f.original}</p>}
            {(!asking || side) && (
              <div aria-live="polite" className="spoken">
                {active?.cues.slice(0, (side ? asideCue : f.cue) + 1).map((line, i) => (
                  <p key={i}>{line.say}</p>
                ))}
                {side && cue?.write && (
                  <strong>
                    <MathText text={cue.write} />
                  </strong>
                )}
                {side && cue && (f.pins?.length ?? 0) < 4 && !f.pins?.includes(cue.write || cue.say) && (
                  <button
                    className="pin-note"
                    onClick={() => patch({ pins: [...(f.pins ?? []), cue.write || cue.say] })}
                  >
                    Add to board <PenLine />
                  </button>
                )}
              </div>
            )}
            {thinking && (
              <button onClick={stopRequest}>
                <LoaderCircle className="spin" />
                Stop <X />
              </button>
            )}
            {issue && (
              <div role="alert" className="warning">
                {issue} {retry && <button onClick={repeat}>Retry turn</button>}
              </div>
            )}
            {f.success && !asking && (
              <small className="mint">
                <Check /> {f.independent ? 'Solved independently' : 'Solved with support'}
              </small>
            )}
          </div>
          {r && !thinking && (
            <div className="conversation">
              <>
                {f.success && !asking ? (
                  <div className="complete-goal">
                    <button onClick={questionMode}>
                      <MessageCircle />
                      Ask a follow-up
                    </button>
                    <button className="primary" onClick={() => finish()}>
                      {last ? 'Review lesson' : 'Next goal'} <ArrowRight />
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!voiceBusy) submit(asking ? f.ask : f.draft, f.method);
                    }}
                  >
                    <label htmlFor="live-answer">
                      {asking ? (f.focus ? 'Ask about ' + f.focus : 'What would you like to ask?') : question}
                    </label>
                    <div className="input-methods">
                      <button
                        type="button"
                        className="type-switch"
                        disabled={voiceBusy}
                        onClick={() => {
                          pause();
                          input.current?.focus();
                        }}
                      >
                        <Keyboard />
                        Type
                      </button>
                      {!voice.on && (
                      <Mic
                        key={(asking ? 'question' : 'response') + modal}
                        pause={() => {
                          pause();
                          simulate(false);
                        }}
                        status={mic}
                        setStatus={(status) => setMic(voiceOn.current ? '' : status)}
                        direct={direct}
                        done={spoken}
                        warn={warn}
                      />
                      )}
                      {!voiceBusy && !voice.on && canListen() && (
                        <label
                          className="auto-send"
                          title="Send the transcript automatically when you pause or stop speaking. Connected lessons use your allowance."
                        >
                          <input type="checkbox" checked={direct} onChange={(e) => auto(e.target.checked)} />
                          Auto-send
                        </label>
                      )}
                    </div>
                    <textarea
                      disabled={voiceBusy}
                      ref={input}
                      id="live-answer"
                      rows={2}
                      maxLength={500}
                      aria-label={asking ? 'Ask about this step' : 'Your answer'}
                      placeholder={asking ? 'Ask in your own words…' : 'Explain your thinking…'}
                      value={asking ? f.ask : f.draft}
                      onFocus={pause}
                      onChange={(e) => {
                        typedAt.current = Date.now();
                        draft(e.target.value, f.method);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          e.currentTarget.form?.requestSubmit();
                        }
                      }}
                    />
                    {f.method !== 'typed' && <small>Check the words before you send.</small>}
                    <div className="mentor-send">
                      <button
                        type="button"
                        className="switch-intent"
                        disabled={voiceBusy}
                        onClick={asking ? restore : questionMode}
                      >
                        {asking ? <CornerUpLeft /> : <MessageCircle />}
                        {asking ? 'Back to my work' : 'Ask instead'}
                      </button>
                      <button
                        className="primary"
                        disabled={
                          voiceBusy ||
                          !(asking ? f.ask : f.draft).trim() ||
                          !!(asking ? f.ask : f.draft).includes('[?]')
                        }
                      >
                        {asking ? 'Ask Atlas' : 'Check answer'} <Send />
                      </button>
                    </div>
                  </form>
                )}
                {!asking && !f.success && !voiceBusy && (
                  <div className="mentor-help">
                    {(
                      [
                        ['hint', 'Hint'],
                        ['simplify', 'Simpler'],
                        ['example', 'Example'],
                        ['deeper', 'Go deeper'],
                      ] as const
                    ).map(([kind, name]) => (
                      <button
                        key={kind}
                        onClick={() => {
                          questionMode();
                          void send(kind, name);
                        }}
                      >
                        {kind === 'hint' && <Lightbulb />}
                        {name}
                      </button>
                    ))}
                  </div>
                )}
                {live && !f.success && !voiceBusy && (!asking || (side && !f.ask.trim())) && (
                  <button className="teach-more" onClick={advance}>
                    {asking ? 'Continue from my question' : 'Keep teaching'} <ArrowRight />
                  </button>
                )}
                {active && (
                  <details>
                    <summary>Why this step?</summary>
                    <p>{active.why}</p>
                  </details>
                )}
                {!asking && !f.success && (
                  <div className="line">
                    <button onClick={() => finish(true)}>
                      Skip for now <ChevronRight />
                    </button>
                    <button
                      onClick={() => {
                        cancel();
                        leave('recap');
                      }}
                    >
                      Review
                    </button>
                  </div>
                )}
              </>
            </div>
          )}
          {flag('timingOverlay') && <TimingPanel />}
          {!r && !thinking && (
            <button className="outline" onClick={() => send('start')}>
              Start this goal <Play />
            </button>
          )}
        </aside>
      </div>
      {modal && (
        <Modal
          title={
            (
              {
                source: 'Lesson source',
                voice: 'Teacher voice',
                history: 'Lesson history',
                photo: 'Select your work',
                review: 'Check your work',
              } as Record<string, string>
            )[modal]
          }
          close={close}
        >
          {modal === 'voice' && voiceControls}
          {modal === 'source' && <Source lesson={item} />}
          {modal === 'history' && (
            <div className="turns">
              {item.tutor!.log.map((e) => (
                <article key={e.revision}>
                  <span className="kicker">
                    {item.plan.steps.find((s) => s.id === e.step)?.title} · {e.event.kind}
                  </span>
                  <ModelLabel use={e.modelUse} what="Turn" />
                  <p>{e.event.text}</p>
                  {e.reply.cues.slice(0, e.seen + 1).map((c, i) => (
                    <p key={i}>{c.say}</p>
                  ))}
                </article>
              ))}
            </div>
          )}
          {modal === 'photo' && photo && <PhotoCrop material={photo} apply={(m) => review(m.image!)} />}
          {modal === 'review' && (
            <div className="check-ink">
              {reading && status}
              <img src={image} alt="Selected work to review" />
              {canRead ? (
                <button className="outline" disabled={reading} onClick={transcribe}>
                  {reading ? 'Reading…' : 'Send this selection to ChatGPT for transcription'} <ScanText />
                </button>
              ) : (
                <p>Type what you wrote below. Automatic reading needs a connected vision model.</p>
              )}
              <label>
                Confirm the symbols. Replace any [?] before continuing.
                <textarea
                  maxLength={500}
                  aria-label="Check transcription"
                  value={text}
                  onChange={(e) => read(e.target.value)}
                />
              </label>
              {issue && (
                <p role="alert" className="warning">
                  {issue}
                </p>
              )}
              <button
                className="primary"
                disabled={reading || !text.trim() || text.includes('[?]') || text.length > 500}
                onClick={() => {
                  draft(text, photo ? 'photo' : 'ink');
                  setTool('pointer');
                  close();
                }}
              >
                Use as my {asking ? 'question' : 'answer'} <Check />
              </button>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
