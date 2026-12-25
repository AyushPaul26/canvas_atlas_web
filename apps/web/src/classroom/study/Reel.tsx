// The lesson reel: the whole session performed again as a sixty second film. The same living visuals as the lesson (3D
// models, maps, graphs, drawings) follow new, shorter lines from the storyboard (film.ts), with the voice, music and
// captions. The student can stop it at any moment and take hold of what is on screen, answer the check inside it, and
// save it as a video file.
import { memo, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, CircleCheck, CircleX, Download, Hand, Palette, Pause, Play, RotateCcw, Target, Volume2, VolumeX, X } from 'lucide-react';
import type { Lesson, Prefs } from '../../../../../packages/protocol/src/classroom';
import type { Study } from '../../../../../packages/protocol/src/study';
import { hasStage } from '../../../../../packages/protocol/src/board-scene';
import { speak } from '../store';
import { prefetchSpeech } from '../speech';
import { audioContext, tapNarration, unlockAudio } from '../audio/narrator';
import { SceneBoard, type Narration } from '../live/SceneBoard';
import { roomOf, type Box } from './step-scene';
import { FILM, makeFilm, momentAt, PACE, wordCount, type Film, type Shot } from './film';
import { Sky, type FilmTone } from './sky';
import { Score } from './score';
import { paintPage, recordReel, videoType } from './record';

const TONES: FilmTone[] = ['sky', 'mint', 'violet', 'gold', 'rose'];
const toneOf = (film: Film, i: number): FilmTone => {
  const s = film.shots[i];
  if (s.kind === 'hook') return 'violet';
  if (s.kind === 'watch') return 'rose';
  if (s.kind === 'quiz') return 'violet';
  if (s.kind === 'story') return 'gold';
  return TONES[(i - 1) % TONES.length];
};
const clock = (s: number) => (s >= FILM ? '1:00' : '0:' + String(Math.floor(s)).padStart(2, '0'));

/** One stage of the film. It stays mounted from just before its first shot to its last, so nothing loads on screen. */
const FilmStage = memo(function FilmStage({ shot, line, narration, take }: { shot: Shot; line: number; narration: (shot: Shot) => Narration; take: () => void }) {
  return (
    <SceneBoard
      scene={shot.scene!}
      sentences={shot.lines.map((l) => l.text)}
      cue={line}
      aside={false}
      narration={() => narration(shot)}
      playing
      paused={false}
      short
      select={take}
    />
  );
});

function Words({ text, className }: { text: string; className?: string }) {
  return (
    <h2 className={className}>
      {text.split(/\s+/).map((w, i) => (
        <span key={i} style={{ animationDelay: 0.05 + i * 0.055 + 's' }}>
          {w}{' '}
        </span>
      ))}
    </h2>
  );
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
  /** Who made the pack, shown at the end. */
  made: string;
  close: () => void;
  notes: () => void;
}) {
  const film = useMemo(() => makeFilm(lesson, pack), [lesson, pack]);
  const [mode, setMode] = useState<'playing' | 'paused' | 'ended'>('playing');
  /** The student has hold of the picture: its sliders and names are out. */
  const [exploring, explore] = useState(false);
  const [muted, mute] = useState(prefs.voice.provider === 'off');
  const [saving, setSaving] = useState(false);
  const [note, tell] = useState('');
  // A quick check's chosen option, or -1 when the film showed the answer first.
  const [chosen, choose] = useState<Record<number, number>>({});
  const [time, setTime] = useState(0);
  const { index, shot, line } = momentAt(film, time);
  const tone = toneOf(film, index);

  const phone = useRef<HTMLDivElement>(null),
    skyCanvas = useRef<HTMLCanvasElement>(null),
    closeButton = useRef<HTMLButtonElement>(null),
    bars = useRef<HTMLDivElement>(null);
  /** The film's own clock, in seconds, ahead of what React has drawn. */
  const t = useRef(0);
  const live = useRef({ mode, muted, saving, chosen, exploring });
  live.current = { mode, muted, saving, chosen, exploring };
  const sky = useRef<Sky | undefined>(undefined);
  sky.current ??= new Sky(lesson.area);
  const score = useRef<Score | undefined>(undefined);
  const recording = useRef<{ recorder: ReturnType<typeof recordReel>; stop: () => void } | undefined>(undefined);
  /** What each shot looked like, for the picture of the whole story. */
  const stills = useRef(new Map<string, HTMLCanvasElement>());
  const voice = useRef({ key: '', ctl: undefined as AbortController | undefined, speaking: false, started: false, waited: 0, over: 0, broken: 0, pace: PACE });
  const leave = useRef(close);
  leave.current = close;

  const hush = () => {
    const v = voice.current;
    v.ctl?.abort();
    Object.assign(v, { key: '', ctl: undefined, speaking: false, started: false });
    score.current?.speaking(false);
  };
  const seek = (to: number) => {
    hush();
    t.current = Math.max(0, Math.min(FILM, to));
    setTime(t.current);
  };
  function play() {
    if (live.current.mode === 'ended') {
      choose({});
      seek(0);
      score.current?.restart();
    } else {
      // A sentence that was cut off is said again from its start.
      const m = momentAt(film, t.current),
        l = m.shot.lines[m.line];
      if (!live.current.muted && t.current > l.from && t.current < l.to) seek(l.from);
    }
    explore(false);
    setMode('playing');
  }
  const pause = () => {
    if (live.current.mode === 'playing' && !live.current.saving) setMode('paused');
  };
  const take = () => {
    if (live.current.saving || live.current.mode === 'ended') return;
    pause();
    explore(true);
  };
  const jump = (by: 1 | -1) => {
    if (live.current.saving) return;
    const i = momentAt(film, t.current).index;
    if (live.current.mode === 'ended') return by < 0 ? (setMode('playing'), seek(film.shots.at(-1)!.from)) : undefined;
    // Back goes to the start of this shot first, unless it has only just begun.
    const to = by > 0 ? i + 1 : t.current - film.shots[i].from > 1.5 ? i : i - 1;
    explore(false);
    if (to >= film.shots.length) seek(FILM);
    else seek(film.shots[Math.max(0, to)].from);
    if (live.current.mode === 'paused') setMode('playing');
  };
  function answer(q: number, k: number) {
    if (live.current.chosen[q] !== undefined || live.current.saving) return;
    choose((c) => ({ ...c, [q]: k }));
    const question = pack.quiz[q];
    if (question.options.length && k >= 0) {
      if (k === question.answer) {
        score.current?.right();
        sky.current?.cheer(performance.now() / 1000);
      } else score.current?.wrong();
    }
    // The answer is explained at once.
    const s = film.shots.find((x) => x.quiz === q)!;
    if (t.current < s.reveal!) seek(s.reveal!);
    if (live.current.mode === 'paused') setMode('playing');
  }

  // What the board follows: the lines of the film on the film's clock. A stage waiting for its shot holds its start.
  const narration = useRef((s: Shot): Narration => {
    const now = momentAt(film, t.current);
    // Behind the title, a drawing is already whole; it is drawn again when its turn comes.
    if (now.shot.kind === 'hook' && !hasStage(s.scene!)) return { cue: s.lines.length - 1, seconds: 1, duration: 1, aside: false, started: true };
    if (now.shot !== s) return { cue: t.current < s.from ? 0 : s.lines.length - 1, seconds: 0, duration: 1, aside: false, started: t.current >= s.to };
    const l = s.lines[now.line];
    return { cue: now.line, seconds: Math.max(0, Math.min(l.to, t.current) - l.from), duration: l.to - l.from, aside: false, started: t.current >= l.from };
  });
  const taken = useRef(take);
  taken.current = take;
  const hold = useMemo(() => () => taken.current(), []);

  useEffect(() => {
    closeButton.current?.focus();
    // Tell the lesson underneath that the reel is speaking, so voice conversation does not listen to it.
    window.dispatchEvent(new CustomEvent('atlas-reel', { detail: true }));
    void unlockAudio().then((ok) => {
      if (!ok || !phone.current || score.current) return;
      score.current = new Score(audioContext());
      score.current.mute(live.current.muted);
      if (live.current.mode === 'playing') score.current.play();
    });
    const v = voice.current;
    return () => {
      window.dispatchEvent(new CustomEvent('atlas-reel', { detail: false }));
      v.ctl?.abort();
      recording.current?.recorder.cancel();
      recording.current?.stop();
      recording.current = undefined;
      score.current?.close();
      score.current = undefined;
    };
  }, []);
  useEffect(() => {
    if (mode === 'playing') score.current?.play();
    else {
      score.current?.pause();
      hush();
    }
  }, [mode]);
  useEffect(() => {
    score.current?.mute(muted);
    if (muted) hush();
  }, [muted]);

  // The film's clock. It waits, briefly, for a picture that is still loading and for a voice that is still speaking,
  // and makes the time up where nobody speaks, so the film stays sixty seconds long.
  useEffect(() => {
    let raf = 0,
      last = 0,
      shown = 0,
      late = 0,
      loading = 0,
      before = 0,
      at = -1;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const v = voice.current;
    const speaks = () => {
      const { provider } = prefs.voice;
      // The device's own voice cannot be recorded, so it stays quiet while a video is saved.
      return provider !== 'off' && !live.current.muted && v.broken < 2 && !(live.current.saving && provider === 'device');
    };
    // The next sentences are made while this one is heard, and stay made when it ends or is cut off.
    const ahead = new AbortController();
    const prepare = () =>
      speaks() && prefetchSpeech(prefs.voice, film.shots.flatMap((s) => s.lines.filter((l) => l.to > t.current).map((l) => l.text)).slice(0, 5), ahead.signal);
    prepare();
    const say = (key: string, text: string, seconds: number) => {
      v.ctl?.abort();
      const ctl = new AbortController(),
        words = wordCount(text);
      Object.assign(v, { key, ctl, speaking: true, started: false, waited: 0, over: 0 });
      // A film running late speaks a little faster, and wins the time back in the silence after the sentence.
      const rate = Math.max(0.95, Math.min(1.4, words / (v.pace * Math.max(0.6, seconds - 0.25 - Math.min(late, 0.9)))));
      let from = 0;
      prepare();
      speak(prefs.voice, text, rate, ctl.signal, () => {
        if (ctl.signal.aborted) return;
        from = performance.now();
        v.started = true;
        v.broken = 0;
        score.current?.speaking(true);
      })
        .then(() => {
          // How fast this voice really speaks sets the pace of the next lines.
          const took = (performance.now() - from) / 1000;
          if (!ctl.signal.aborted && from && took > 0.5 && words > 3) v.pace += (Math.max(1.6, Math.min(4, words / (took * rate))) - v.pace) * 0.5;
        })
        .catch(() => {
          if (!ctl.signal.aborted) v.broken = 2;
        })
        .finally(() => {
          if (v.ctl !== ctl) return;
          v.speaking = false;
          score.current?.speaking(false);
        });
    };
    const step = (now: number) => {
      // A jump starts afresh: time lost before it is not owed after it.
      if (Math.abs(t.current - before) > 0.5) late = 0;
      before = t.current;
      raf = requestAnimationFrame(step);
      const dt = last ? Math.min(0.5, (now - last) / 1000) : 0;
      last = now;
      const { mode: state } = live.current;
      const m = momentAt(film, t.current);
      if (skyCanvas.current) sky.current!.paint(skyCanvas.current, toneOf(film, m.index), now / 1000, dt, still);
      const stage = phone.current?.querySelector<HTMLElement>('.filmStage[data-on="yes"]');
      if (stage) follow(stage, m.shot, t.current, dt, still || live.current.exploring);
      else if (m.shot.kind === 'hook') {
        const behind = phone.current?.querySelector<HTMLElement>('.filmStage[data-on="peek"]'),
          first = film.shots.find((s) => s.scene);
        if (behind && first) follow(behind, first, t.current, dt, true);
      }
      if (state !== 'playing' || document.hidden) return;
      if (m.index !== at) {
        if (at >= 0 && m.index > at) score.current?.whoosh();
        at = m.index;
        loading = 0;
        sky.current!.cut();
      }
      // The picture first: a stage still being built holds its shot at the start.
      if (m.shot.scene && t.current - m.shot.from < 0.3 && loading < 7 && stage?.querySelector('.visual-loading')) {
        loading += dt;
        late += dt;
        recording.current?.recorder.pause();
        return;
      }
      if (recording.current) {
        recording.current.recorder.resume();
        if (loading) late = Math.max(0, late - loading);
        loading = 0;
      }
      const l = m.shot.lines[m.line],
        key = m.index + '/' + m.line;
      const talk = speaks();
      if (talk && t.current >= l.from && t.current < l.to - 0.2 && v.key !== key) say(key, l.text, l.to - t.current);
      if (talk && v.key === key && v.speaking && !v.started) {
        // Waiting for the first sound. A voice that never starts is left out of the film.
        v.waited += dt;
        if (v.waited < (prefs.voice.provider === 'device' ? 1.2 : 5)) {
          late += dt;
          return;
        }
        v.speaking = false;
        v.broken++;
        v.ctl?.abort();
      }
      const speed = late > 0 && !v.speaking ? 1.9 : 1;
      if (speed > 1) late -= dt * 0.9;
      const to = Math.min(FILM, t.current + dt * speed);
      const next = momentAt(film, to);
      if (talk && v.speaking && (next.index + '/' + next.line !== m.index + '/' + m.line || to >= FILM) && v.over < 1.8) {
        // The sentence is finished before the picture changes.
        v.over += dt;
        late += dt;
        return;
      }
      if (m.shot.quiz !== undefined && t.current < m.shot.reveal!) {
        const beat = Math.ceil(m.shot.reveal! - t.current);
        if (beat <= 3 && beat !== Math.ceil(m.shot.reveal! - to)) score.current?.tick();
      }
      // The last look of each picture is kept for the end.
      if (m.shot.scene && stage && t.current < m.shot.to - 0.3 && to >= m.shot.to - 0.3) keep(m.shot.id, stage);
      t.current = to;
      const bar = bars.current?.children[next.index]?.firstElementChild as HTMLElement | null | undefined;
      if (bar) bar.style.width = ((to - next.shot.from) / (next.shot.to - next.shot.from)) * 100 + '%';
      if (now - shown > 70 || next.index !== m.index || next.line !== m.line || to >= FILM) {
        shown = now;
        setTime(to);
      }
      if (to >= FILM) setMode('ended');
    };
    const keep = (id: string, stage: HTMLElement) => {
      const box = stage.getBoundingClientRect(),
        still = document.createElement('canvas');
      still.width = 320;
      still.height = Math.round((320 * box.height) / Math.max(1, box.width));
      try {
        paintPage(still.getContext('2d')!, stage, 320 / box.width);
        stills.current.set(id, still);
      } catch {
        // Without its picture the step is still named in the story.
      }
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      ahead.abort();
    };
  }, [film]);

  // The end of the film is the end of the recording.
  useEffect(() => {
    if (mode !== 'ended' || !recording.current) return;
    const { recorder, stop } = recording.current;
    recording.current = undefined;
    recorder
      .finish()
      .then(({ file, extension }) => {
        const a = document.createElement('a'),
          url = URL.createObjectURL(file);
        a.href = url;
        a.download = (film.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'lesson') + '-reel.' + extension;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        tell('Your video is saved in your downloads.');
      })
      .catch(() => tell('The video could not be saved. You can still watch the reel here.'))
      .finally(() => {
        stop();
        setSaving(false);
      });
  }, [mode]);
  function save() {
    if (!phone.current) return;
    tell('');
    try {
      let sound: MediaStreamAudioDestinationNode | undefined;
      const undo: (() => void)[] = [];
      if (score.current) {
        sound = audioContext().createMediaStreamDestination();
        undo.push(score.current.tap(sound), tapNarration(sound));
      }
      choose({});
      explore(false);
      seek(0);
      setSaving(true);
      setMode('playing');
      score.current?.restart();
      // The recording starts on the first frame of the film, once the end card is gone.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          try {
            recording.current = { recorder: recordReel(phone.current!, sound?.stream), stop: () => undo.forEach((u) => u()) };
          } catch {
            undo.forEach((u) => u());
            setSaving(false);
            tell('This browser cannot save videos. You can still watch the reel here.');
          }
        }),
      );
    } catch {
      setSaving(false);
      tell('This browser cannot save videos. You can still watch the reel here.');
    }
  }
  function cancelSave() {
    recording.current?.recorder.cancel();
    recording.current?.stop();
    recording.current = undefined;
    setSaving(false);
    setMode('paused');
  }

  const act = useRef({ play, pause, jump });
  act.current = { play, pause, jump };
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const field = e.target instanceof HTMLInputElement;
      if (e.key === 'Escape') leave.current();
      else if (field) return;
      else if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key)) act.current.jump(1);
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) act.current.jump(-1);
      else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (live.current.mode === 'playing') act.current.pause();
        else act.current.play();
      } else return;
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, []);

  const swipe = useRef<{ x: number; y: number } | undefined>(undefined);
  const inStage = (e: PointerEvent) => !!(e.target as Element).closest('.filmStage, button, input, .visual-card');
  function press(e: PointerEvent) {
    swipe.current = inStage(e) ? undefined : { x: e.clientX, y: e.clientY };
  }
  function release(e: PointerEvent) {
    const from = swipe.current;
    swipe.current = undefined;
    if (!from || saving || mode === 'ended') return;
    const dx = e.clientX - from.x,
      dy = e.clientY - from.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 50) jump(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : -1) : dy < 0 ? 1 : -1);
    else if (mode === 'playing') pause();
    else play();
  }

  // The stages on the page: this shot's, and the next one's as soon as this one is under way.
  const upcoming = film.shots.slice(index + (shot.scene ? 1 : 0)).find((s) => s.stage && s.stage !== shot.stage);
  const early = shot.kind === 'hook' || !shot.scene || time - shot.from > (shot.to - shot.from) * 0.3;
  const stages = [...(shot.scene ? [shot] : []), ...(upcoming && early && mode !== 'ended' ? [upcoming] : [])];
  const question = shot.quiz === undefined ? undefined : pack.quiz[shot.quiz];
  const pick = shot.quiz === undefined ? undefined : chosen[shot.quiz];
  const revealed = question && (pick !== undefined || time >= shot.reveal!);
  // Only what the student answered is scored; a check the film answered by itself is not a mistake.
  const graded = pack.quiz.filter((q, i) => q.options.length && (chosen[i] ?? -1) >= 0);
  const right = graded.filter((q) => chosen[pack.quiz.indexOf(q)] === q.answer).length;
  const l = shot.lines[line];
  const through = (time - l.from) / Math.max(0.1, l.to - l.from);

  let body: ReactNode;
  if (shot.kind === 'hook')
    body = (
      <div className="filmHook">
        <span className="filmKicker">{shot.kicker}</span>
        <Words className="filmTitle" text={shot.title} />
        <ol className="filmPath" aria-hidden>
          {film.steps.map((s, i) => (
            <li key={i} style={{ animationDelay: 0.7 + i * 0.22 + 's' }}>
              {i > 0 && <i />}
              <b>{i + 1}</b>
            </li>
          ))}
        </ol>
      </div>
    );
  else if (shot.kind === 'watch')
    body = (
      <div className="filmWatch">
        <span className="filmKicker">{shot.kicker}</span>
        <p className="filmWrong">
          <CircleX /> <span>{shot.mistake}</span>
        </p>
        <p className={'filmRight' + (line > 0 ? ' in' : '')}>
          <CircleCheck /> <span>{shot.fix}</span>
        </p>
      </div>
    );
  else if (question)
    body = (
      <div className="filmQuiz">
        <span className="filmKicker">{shot.kicker}</span>
        <Words className="filmQuestion" text={question.question} />
        {question.options.length > 0 ? (
          <div className="reelOptions">
            {question.options.map((o, k) => (
              <button
                key={k}
                disabled={revealed}
                style={{ animationDelay: 0.35 + k * 0.12 + 's' }}
                className={revealed ? (k === question.answer ? 'right' : k === pick ? 'wrong' : '') : ''}
                onClick={() => answer(shot.quiz!, k)}
              >
                <b>{String.fromCharCode(65 + k)}</b> <span>{o}</span>
              </button>
            ))}
          </div>
        ) : (
          !revealed && (
            <button className="reelReveal" onClick={() => answer(shot.quiz!, -1)}>
              <span>Say your answer, then see it</span>
            </button>
          )
        )}
        {!revealed && (
          <div className="filmCount" aria-hidden>
            <b style={{ width: Math.max(0, ((shot.reveal! - time) / (shot.reveal! - shot.from)) * 100) + '%' }} />
          </div>
        )}
        {revealed && (
          <p className="filmWhy">
            {question.options.length > 0 && pick !== undefined && <strong>{pick === question.answer ? 'Correct! ' : 'Not quite. '}</strong>}
            {question.why}
          </p>
        )}
      </div>
    );
  else if (shot.kind === 'story')
    body = (
      <div className="filmStory">
        <span className="filmKicker">{shot.kicker}</span>
        <Words className="filmTitle small" text={shot.title} />
        <ol className={film.steps.length > 4 ? 'many' : ''}>
          {film.shots
            // Every step; in a short lesson, what the student asked as well.
            .filter((s) => s.kind === 'teach' || (s.kind === 'asked' && film.steps.length < 4))
            .map((s, i) => (
              <li key={s.id} style={{ animationDelay: 0.3 + i * 0.34 + 's' }}>
                <Still picture={stills.current.get(s.id)} />
                <b>{i + 1}</b>
                <span>
                  <strong>{s.title}</strong>
                  {s.takeaway}
                </span>
              </li>
            ))}
        </ol>
      </div>
    );
  else
    body = (
      <div className="filmTeach">
        <span className="filmKicker">{shot.kicker}</span>
        <Words className="filmTitle small" text={shot.title} />
      </div>
    );

  return createPortal(
    <div className="reel" role="dialog" aria-modal="true" aria-label={'Lesson reel: ' + film.title}>
      <button className="reelNav" aria-label="Previous part" onClick={() => jump(-1)} disabled={saving || (index === 0 && mode !== 'ended')}>
        <ChevronLeft />
      </button>
      <div className="reelPhone">
        <div
          ref={phone}
          className={'film ' + mode + (exploring ? ' exploring' : '') + (saving ? ' saving' : '')}
          data-shot={shot.kind}
          data-tone={tone}
          onPointerDown={press}
          onPointerUp={release}
        >
          <canvas className="filmSky" ref={skyCanvas} aria-hidden />
          <span className="filmBrand">Canvas Atlas</span>
          {stages.map((s) => (
            <div
              key={s.stage}
              className="filmStage"
              data-on={s === shot ? 'yes' : shot.kind === 'hook' ? 'peek' : 'no'}
              inert={s !== shot || saving}
              // Taking hold of the picture stops the film.
              onPointerDownCapture={(e) => {
                if (!(e.target as Element).closest('.visual-card')) take();
              }}
            >
              <FilmStage shot={s} line={s === shot ? line : shot.kind === 'hook' && !hasStage(s.scene!) ? s.lines.length - 1 : 0} narration={narration.current} take={hold} />
            </div>
          ))}
          <section className="filmBody" key={shot.id}>
            {body}
          </section>
          {shot.term && time > shot.from + (shot.to - shot.from) * 0.45 && !exploring && (
            <p className="filmTerm" key={'term-' + shot.id}>
              <mark>{shot.term.word}</mark>
              {shot.term.meaning && <span>{shot.term.meaning}</span>}
            </p>
          )}
          {shot.kind !== 'quiz' && !exploring && (
            <p className="filmCaption" key={index + '/' + line} aria-live="polite">
              {l.text.split(/\s+/).map((w, i, all) => (
                <span key={i} className={i / all.length <= through ? 'said' : ''}>
                  {w}{' '}
                </span>
              ))}
            </p>
          )}
        </div>
        <div className="reelBars" ref={bars}>
          {film.shots.map((s) => (
            <button
              key={s.id}
              aria-label={'Go to: ' + s.title}
              disabled={saving}
              style={{ flexGrow: s.to - s.from }}
              onClick={() => {
                if (mode !== 'playing') setMode('playing');
                explore(false);
                seek(s.from);
              }}
            >
              <b style={{ width: (time >= s.to || mode === 'ended' ? 100 : time <= s.from ? 0 : ((time - s.from) / (s.to - s.from)) * 100) + '%' }} />
            </button>
          ))}
        </div>
        <div className="reelTop">
          <span className="reelTime">
            {clock(time)} / 1:00
          </span>
          <div>
            <button aria-label={muted ? 'Turn the sound on' : 'Mute the sound'} aria-pressed={muted} onClick={() => mute(!muted)} disabled={saving}>
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button aria-label={mode === 'playing' ? 'Pause' : 'Play'} onClick={() => (mode === 'playing' ? pause() : play())} disabled={saving}>
              {mode === 'playing' ? <Pause /> : <Play />}
            </button>
            <button ref={closeButton} aria-label="Close the reel" onClick={close}>
              <X />
            </button>
          </div>
        </div>
        {saving && (
          <div className="reelSaving" role="status">
            <i /> Saving your video · {clock(time)}
            <button onClick={cancelSave}>Cancel</button>
          </div>
        )}
        {mode === 'paused' && (
          <button className="reelGo" onClick={play}>
            <Play /> {exploring ? 'Continue the reel' : 'Play'}
          </button>
        )}
        {mode === 'playing' && !saving && shot.scene && (
          <small className="reelHint">
            <Hand size={14} /> Touch the picture to explore it
          </small>
        )}
        {mode === 'ended' && !saving && (
          <div className="reelEnd">
            <span className="filmKicker">Reel complete</span>
            <h2>{graded.length && right === graded.length ? 'You’ve got it.' : 'That’s your whole lesson.'}</h2>
            {graded.length > 0 && (
              <p className="reelScore">
                <b>
                  {right}/{graded.length}
                </b>{' '}
                quick {graded.length === 1 ? 'check' : 'checks'} right
              </p>
            )}
            {pack.next && (
              <p className="reelNext">
                <Target /> <span>{pack.next}</span>
              </p>
            )}
            <div className="reelActions">
              {videoType() && (
                <button className="reelSave" onClick={save}>
                  <Download /> Save as a video
                </button>
              )}
              <button onClick={play}>
                <RotateCcw /> Watch again
              </button>
              <button onClick={notes}>
                <Palette /> Colourful notes
              </button>
              <button onClick={close}>Done</button>
            </div>
            <small className="reelMade">
              {note ||
                (prefs.voice.provider === 'device'
                  ? 'Saving plays the reel once more. The video has the pictures, captions and music; your device’s voice cannot be recorded.'
                  : 'Saving plays the reel once more, so keep this tab open.')}
              <br />
              {made}
            </small>
          </div>
        )}
      </div>
      <button className="reelNav" aria-label="Next part" onClick={() => jump(1)} disabled={saving || mode === 'ended'}>
        <ChevronRight />
      </button>
    </div>,
    document.body,
  );
}

function Still({ picture }: { picture?: HTMLCanvasElement }) {
  const own = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!picture || !own.current) return;
    own.current.width = picture.width;
    own.current.height = picture.height;
    own.current.getContext('2d')!.drawImage(picture, 0, 0);
  }, [picture]);
  return picture ? <canvas ref={own} aria-hidden /> : <i aria-hidden />;
}

type Filmed = SVGSVGElement & { filmView?: number[]; filmSeen?: Box; filmGoal?: Box; filmAt?: number };
function reach(svg: SVGSVGElement, pick: string): Box | undefined {
  let found: Box | undefined;
  for (const el of svg.querySelectorAll<SVGGElement>(pick)) {
    const b = el.getBBox(),
      m = el.transform.baseVal.consolidate()?.matrix;
    if (!b.width && !b.height) continue;
    const box: Box = [b.x + (m?.e ?? 0), b.y + (m?.f ?? 0), b.x + b.width + (m?.e ?? 0), b.y + b.height + (m?.f ?? 0)];
    found = found ? join(found, box) : box;
  }
  return found;
}
const join = (a: Box, b: Box): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

/**
 * The camera for flat pictures: a wide board on a tall screen would be tiny, so the picture stands at its full height and
 * slides sideways to what is being drawn or pointed at, then draws back to the whole board before the shot ends.
 */
function follow(stage: HTMLElement, shot: Shot, t: number, dt: number, whole: boolean) {
  const svg = stage.querySelector<Filmed>('.scene-board:not(.with-experiment) > svg.scene-art, svg.physics-board, svg.lab-paper');
  if (!svg?.clientWidth || !svg.clientHeight) return;
  const aspect = svg.clientWidth / svg.clientHeight,
    // A long shot is several looks: the camera comes close again with each sentence.
    line = shot.to - shot.from > 13 ? shot.lines.findLast((l) => l.from <= t) : undefined,
    { from, to } = line ?? shot,
    share = (t - from) / (to - from);
  let want: number[];
  if (svg.classList.contains('physics-board')) {
    // The moving bodies and everywhere they have been, so a swing or a fall stays in the picture.
    const moving = shot.scene?.physics?.bodies.filter((b) => !b.isStatic) ?? [];
    const now = moving.length ? reach(svg, moving.map((b) => '[data-body="' + CSS.escape(b.id) + '"]').join()) : undefined;
    if (!now) return;
    const seen = (svg.filmSeen = svg.filmSeen ? join(svg.filmSeen, now) : now);
    const w = Math.max((now[2] - now[0]) * 5, (seen[2] - seen[0]) * 1.5, (seen[3] - seen[1]) * 1.5 * aspect);
    want = [(seen[0] + seen[2]) / 2 - w / 2, (seen[1] + seen[3]) / 2 - w / aspect / 2, w, w / aspect];
  } else {
    const paper = svg.classList.contains('lab-paper');
    const all = paper ? ([0, 0, 900, 450] as Box) : shot.scene && roomOf(shot.scene);
    if (!all) return;
    const height = Math.max(170, all[3] - all[1]),
      full = Math.max(all[2] - all[0], height * aspect);
    let w = full,
      x = (all[0] + all[2]) / 2;
    if (!whole && share < 0.7 && share >= 0) {
      if (paper) {
        // A lab is read like a page: its figure, then its working.
        w = full * 0.68;
        x = all[0] + w / 2 + (full - w) * Math.max(0, Math.min(1, (share - 0.25) / 0.35));
      } else {
        const close = reach(svg, '[data-enter="entering"]') ?? reach(svg, '[data-object].lit');
        // Between two things the picture stays where it was for a moment.
        if (close) Object.assign(svg, { filmGoal: close, filmAt: t });
        const goal = t >= (svg.filmAt ?? 0) && t - (svg.filmAt ?? 0) < 1.6 ? svg.filmGoal : undefined;
        if (goal) {
          w = Math.min(full, Math.max(height * aspect, goal[2] - goal[0] + 60));
          if (w < all[2] - all[0]) x = Math.max(all[0] + w / 2, Math.min(all[2] - w / 2, (goal[0] + goal[2]) / 2));
        }
      }
    }
    want = [x - w / 2, (all[1] + all[3]) / 2 - w / aspect / 2, w, w / aspect];
  }
  const k = svg.filmView ? 1 - Math.exp(-dt * 3.2) : 1;
  svg.filmView = svg.filmView ? svg.filmView.map((v, i) => v + (want[i] - v) * k) : want;
  // The board's director leans in a little by itself; the film's view is laid over that, not on top of it.
  const lean = svg.classList.contains('scene-art') ? (svg.firstElementChild as SVGGElement | null)?.transform.baseVal.consolidate()?.matrix : undefined;
  const [vx, vy, vw, vh] = svg.filmView;
  const view = lean ? [lean.a * vx + lean.e, lean.d * vy + lean.f, lean.a * vw, lean.d * vh] : svg.filmView;
  svg.setAttribute('viewBox', view.map((v) => v.toFixed(1)).join(' '));
}
