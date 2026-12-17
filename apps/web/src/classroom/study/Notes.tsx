import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  CircleCheck,
  CircleX,
  Film,
  Lightbulb,
  Printer,
  Sparkles,
  Target,
  TriangleAlert,
} from 'lucide-react';
import type { Lesson } from '../../../../../packages/protocol/src/classroom';
import type { Study } from '../../../../../packages/protocol/src/study';
import { StepArt, artStep } from './StepArt';

/** Colourful study notes from one lesson: key ideas, the student's own mistakes, a quick check, ready to print. */
export function Notes({
  pack,
  lesson,
  made,
  note,
  close,
  reel,
}: {
  pack: Study;
  lesson: Lesson;
  made: string;
  /** Why the notes were made from the lesson instead of by the AI, when that happened. */
  note?: string;
  close: () => void;
  reel: () => void;
}) {
  const back = useRef<HTMLButtonElement>(null),
    leave = useRef(close);
  leave.current = close;
  useEffect(() => {
    back.current?.focus();
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave.current();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, []);
  const date = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', year: 'numeric' }).format(
    lesson.touched || Date.now(),
  );
  return createPortal(
    <div className="studyNotes paper" role="dialog" aria-modal="true" aria-label={'Colourful notes: ' + pack.title}>
      <div className="notesBar">
        <button ref={back} onClick={close}>
          <ChevronLeft /> Back
        </button>
        <span />
        <button onClick={reel}>
          <Film /> Watch the reel
        </button>
        <button className="notesPrint" onClick={() => window.print()}>
          <Printer /> Save as PDF
        </button>
      </div>
      {note && <p className="notesNote">{note}</p>}
      <article className="notesSheet">
        <header className="notesBanner">
          <span className="notesChip">{lesson.plan.subject}</span>
          <h1>{pack.title}</h1>
          <p className="notesDate">{date} · Canvas Atlas study notes</p>
          <p className="notesSummary">
            <Sparkles /> <span>{pack.summary}</span>
          </p>
        </header>
        <h2 className="notesHeading">Key ideas</h2>
        <div className="notesIdeas">
          {pack.ideas.map((d, i) => (
            <section key={i} className={'notesIdea tone-' + (i % 5)}>
              <span className="notesNumber">{i + 1}</span>
              <h3>{d.title}</h3>
              <ul>
                {d.points.map((p, k) => (
                  <li key={k}>{p}</li>
                ))}
              </ul>
              {d.term && (
                <p className="notesTerm">
                  <mark>{d.term}</mark>
                  {d.meaning && <> · {d.meaning}</>}
                </p>
              )}
              <StepArt lesson={lesson} step={artStep(pack, i)} />
            </section>
          ))}
        </div>
        {pack.watch.length > 0 && (
          <section className="notesWatch">
            <h2 className="notesHeading">
              <TriangleAlert /> Watch out
            </h2>
            <ul>
              {pack.watch.map((w, i) => (
                <li key={i}>
                  <span className="notesWrong">
                    <CircleX /> {w.mistake}
                  </span>
                  <span className="notesRight">
                    <CircleCheck /> {w.fix}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {pack.quiz.length > 0 && (
          <section className="notesQuiz">
            <h2 className="notesHeading">
              <Lightbulb /> Quick check
            </h2>
            <ol>
              {pack.quiz.map((q, i) => (
                <li key={i}>
                  <p>{q.question}</p>
                  {q.options.length > 0 && (
                    <ul className="notesOptions">
                      {q.options.map((o, k) => (
                        <li key={k}>
                          <b>{String.fromCharCode(97 + k)}</b> {o}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
            <div className="notesAnswers">
              <h3>Answers</h3>
              <ol>
                {pack.quiz.map((q, i) => (
                  <li key={i}>
                    {q.options.length > 0 && (
                      <b>
                        {String.fromCharCode(97 + q.answer)}) {q.options[q.answer]}.{' '}
                      </b>
                    )}
                    {q.why}
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}
        {pack.next && (
          <section className="notesNext">
            <h2 className="notesHeading">
              <Target /> Next step
            </h2>
            <p>{pack.next}</p>
          </section>
        )}
        <footer className="notesFooter">{made}</footer>
      </article>
    </div>,
    document.body,
  );
}
