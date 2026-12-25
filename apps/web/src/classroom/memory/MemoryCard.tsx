import { Brain, UserRound } from 'lucide-react';
import { useMemory } from './classApi';
import './memory.css';

/** In a lesson: who is learning, what memory brought back when the lesson began, and what it saved since. */
export function MemoryCard({ lesson }: { lesson: string }) {
  const { info, session, events } = useMemory();
  const student = info?.enabled ? info.current : null;
  if (!student)
    return events.length ? (
      <div className="memory-card">
        {events.slice(-2).map((e) => (
          <p key={e.at + e.text} className={'memory-event ' + e.kind} aria-live="polite">
            {e.text}
          </p>
        ))}
      </div>
    ) : null;
  const mine = session?.lesson === lesson && session.studentId === student.id ? session : undefined;
  return (
    <div className="memory-card">
      <details open={!!mine?.recall}>
        <summary>
          <Brain /> Atlas remembers · {student.name}
        </summary>
        <pre>{mine ? mine.briefing : 'This lesson’s answers are being saved to ' + student.name + '’s memory.'}</pre>
      </details>
      {events.map((e) => (
        <p key={e.at + e.text} className={'memory-event ' + e.kind} aria-live="polite">
          {e.text}
        </p>
      ))}
    </div>
  );
}

/** On the start page: who is learning, or a prompt to choose. */
export function LearnerChip({ choose }: { choose: () => void }) {
  const { info } = useMemory();
  if (!info?.enabled) return null;
  return (
    <button type="button" className="outline learner-chip" onClick={choose}>
      <UserRound /> {info.current ? 'Learning as ' + info.current.name : 'Choose who is learning'}
    </button>
  );
}
