import { useEffect, useState } from 'react';
import { Brain, Check, Plus, Trash2, Upload, UserRound } from 'lucide-react';
import {
  addStudent,
  addSyllabus,
  chooseStudent,
  forgetStudent,
  loadClass,
  remembers,
  stopLearning,
  useMemory,
} from './classApi';
import './memory.css';

/**
 * "My class": who is learning, the teacher's view of the most common misconceptions across the batch, and each
 * student's memory. Test students only: every student has their own memory space, and nothing is shared between them.
 */
export function ClassPage({ done, say }: { done: () => void; say: (message: string) => void }) {
  const { info } = useMemory();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<{ id: string; text: string } | undefined>();
  const [confirm, setConfirm] = useState('');
  // Counts change as students answer, so the page always opens on fresh numbers.
  useEffect(() => {
    void loadClass();
  }, []);
  const act = async (label: string, run: () => Promise<unknown>, success?: string) => {
    setBusy(label);
    try {
      await run();
      if (success) say(success);
    } catch (e) {
      say((e as Error).message);
    } finally {
      setBusy('');
    }
  };
  if (!info) return null;
  return (
    <main className="homeWidth settings class-page">
      <div className="line">
        <h1 className="display">My class.</h1>
        <button onClick={done}>
          Done <Check />
        </button>
      </div>
      {!info.enabled ? (
        <section className="stack">
          <div className="kicker rule">Student memory</div>
          <p>{info.reason}</p>
        </section>
      ) : (
        <div className="settingsGrid">
          <section className="stack">
            <div className="kicker rule">Who is learning?</div>
            <p className="class-note">
              Test students only. Each student’s mistakes and progress are kept in their own Geniffy memory, never mixed
              with anyone else’s.
            </p>
            <ul className="class-students">
              {info.students.map((s) => (
                <li key={s.id} className={info.current?.id === s.id ? 'current' : ''}>
                  <span>
                    <UserRound /> {s.name}
                    <small>
                      {s.open.length} open · {s.mastered.length} mastered
                    </small>
                  </span>
                  {info.current?.id === s.id ? (
                    <button disabled={!!busy} onClick={() => act('leave', stopLearning)}>
                      Learning now · Stop
                    </button>
                  ) : (
                    <button
                      className="outline"
                      disabled={!!busy}
                      onClick={() => act('choose', () => chooseStudent(s.id), s.name + ' is learning now.')}
                    >
                      Learn as {s.name}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <form
              className="line class-add"
              onSubmit={(e) => {
                e.preventDefault();
                const n = name.trim();
                if (n)
                  void act(
                    'add',
                    async () => {
                      const s = await addStudent(n);
                      await chooseStudent(s.id);
                      setName('');
                    },
                    n + ' was added and is learning now.',
                  );
              }}
            >
              <input
                aria-label="Test student name"
                placeholder="Test student name"
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <button className="primary" disabled={!name.trim() || !!busy}>
                <Plus /> Add
              </button>
            </form>
            <div className="kicker rule">Batch notes</div>
            <p>
              {info.batch.syllabus
                ? 'Added to the shared batch memory: ' + info.batch.syllabus + '.'
                : 'Add the syllabus or notes once. Atlas’s AI tutor reads them for every student in ' +
                  info.batch.name +
                  '.'}
            </p>
            <label className="outline class-upload">
              <Upload /> {info.batch.syllabus ? 'Replace syllabus' : 'Add syllabus'}
              <input
                type="file"
                hidden
                accept=".pdf,.docx,.pptx,.xlsx,.txt,.md,.csv"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void act('syllabus', () => addSyllabus(file), 'Syllabus added to the batch memory.');
                }}
              />
            </label>
          </section>
          <section className="stack">
            <div className="kicker rule">Most common mistakes in {info.batch.name}</div>
            {info.common.length ? (
              <table className="class-common">
                <thead>
                  <tr>
                    <th>Misconception</th>
                    <th>Still open</th>
                    <th>Mastered</th>
                  </tr>
                </thead>
                <tbody>
                  {info.common.map((c) => (
                    <tr key={c.id}>
                      <td>
                        {c.label}
                        <small>{c.topic}</small>
                      </td>
                      <td>
                        <b>{c.open.length}</b> {c.open.join(', ')}
                      </td>
                      <td>
                        <b>{c.mastered.length}</b> {c.mastered.join(', ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>No misconceptions recorded yet. They appear here as students answer.</p>
            )}
            <p className="class-note">
              A misconception is retired after {info.mastery} right answers in a row, and corrected in the student’s
              memory so it stops coming back. The earlier note stays in its history.
            </p>
            {info.students.map((s) => (
              <details key={s.id} className="class-student">
                <summary>
                  {s.name}
                  <small>
                    {s.open.map((o) => o.label + ' (' + o.streak + '/' + info.mastery + ' right)').join(' · ') ||
                      'No open misconceptions'}
                  </small>
                </summary>
                {s.mastered.map((m) => (
                  <p key={m.id} className="class-mastered">
                    <Check /> {m.label} · mastered {m.on}
                    {m.correction === 'pending'
                      ? ' · updating memory…'
                      : m.correction === 'failed'
                        ? ' · memory not updated'
                        : ''}
                  </p>
                ))}
                <div className="line">
                  <button
                    className="outline"
                    disabled={!!busy}
                    onClick={() =>
                      act('remembers', async () => setOpen({ id: s.id, text: (await remembers(s.id)).briefing }))
                    }
                  >
                    <Brain /> What Atlas remembers
                  </button>
                  {confirm === s.id ? (
                    <button
                      className="danger"
                      disabled={!!busy}
                      onClick={() =>
                        act(
                          'forget',
                          async () => {
                            await forgetStudent(s.id);
                            setConfirm('');
                            if (open?.id === s.id) setOpen(undefined);
                          },
                          s.name + '’s memory was erased.',
                        )
                      }
                    >
                      Erase {s.name}’s memory for good
                    </button>
                  ) : (
                    <button disabled={!!busy} onClick={() => setConfirm(s.id)}>
                      <Trash2 /> Forget this student
                    </button>
                  )}
                </div>
                {open?.id === s.id && <pre className="class-briefing">{open.text}</pre>}
              </details>
            ))}
          </section>
        </div>
      )}
    </main>
  );
}
