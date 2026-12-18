import { useEffect, useRef } from 'react';
import type { Lesson } from '../../../../../packages/protocol/src/classroom';
import type { Study } from '../../../../../packages/protocol/src/study';
import { Diagram, FreeDrawing } from '../live/Board';
import { SceneBoard } from '../live/SceneBoard';

/** The step whose board an idea shows: only the first idea from a step shows it, so no board appears twice. */
export function artStep(pack: Study, i: number) {
  const step = pack.ideas[i]?.step;
  return step && pack.ideas.findIndex((d) => d.step === step) === i ? step : undefined;
}

/**
 * The board as the teacher drew it for this step, complete and still: the drawing or diagram, otherwise the lines the
 * teacher wrote on it. Nothing when that step's board stayed empty.
 */
export function StepArt({ lesson, step }: { lesson: Lesson; step?: string }) {
  const box = useRef<HTMLDivElement>(null);
  // The teacher may draw in one corner of the wide board: the picture is framed around what was drawn, at most
  // two and a half times larger, so a small sketch stays readable without growing huge.
  useEffect(() => {
    const svg = box.current?.querySelector('svg');
    if (!svg) return;
    try {
      const b = svg.getBBox();
      if (!b.width || !b.height) return;
      const w = Math.max(b.width + 48, 360),
        h = Math.max(b.height + 48, 180);
      svg.setAttribute('viewBox', [b.x + b.width / 2 - w / 2, b.y + b.height / 2 - h / 2, w, h].join(' '));
    } catch {
      // Without layout (a hidden or printing frame) the full board is shown.
    }
  }, [step, lesson]);
  const t = lesson.tutor;
  if (!t || !step) return null;
  const replies = [...t.log.filter((e) => e.step === step).map((e) => e.reply), t.frames[step]?.reply];
  const reply = replies.find((r) => r && (r.scene?.objects.length || r.drawing?.length || r.marks.length));
  const none = () => {};
  if (reply)
    return (
      <div className="studyArt" ref={box} inert>
        {reply.scene?.objects.length ? (
          // The scene as it ended: every sentence said, every motion finished.
          <SceneBoard
            scene={reply.scene}
            sentences={reply.cues.map((c) => c.say)}
            cue={3}
            aside={false}
            playing={false}
            paused={false}
            select={none}
          />
        ) : reply.drawing?.length ? (
          <FreeDrawing r={reply} cue={3} select={none} />
        ) : (
          <Diagram r={reply} cue={3} select={none} />
        )}
      </div>
    );
  const written = [...new Set(replies.flatMap((r) => r?.cues.map((c) => c.write?.trim()) ?? []).filter(Boolean))];
  if (!written.length) return null;
  return (
    <div className="studyBoard" aria-label="On the board">
      {written.slice(0, 3).map((w) => (
        <p key={w}>{w}</p>
      ))}
    </div>
  );
}
