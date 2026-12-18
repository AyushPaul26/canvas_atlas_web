// @vitest-environment jsdom
// Audit S17: a render error blanked the whole classroom and lost tab-only work.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Boundary } from '../../apps/web/src/classroom/Boundary';
import { blank, keepForRescue, recoverRescue } from '../../apps/web/src/classroom/store';
import { catalogue, newLesson } from '../../apps/web/src/classroom/lessons';

const lesson = (touched: number) => ({ ...newLesson(catalogue[0].plan, 'sample', 'Squares'), touched });
let broken = true;
function Drawing() {
  if (broken) throw Error('A shape had no points.');
  return <p>The square is drawn.</p>;
}
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  broken = true;
});
vi.spyOn(console, 'warn').mockImplementation(() => {});
vi.spyOn(console, 'error').mockImplementation(() => {});

describe('a board that fails to render', () => {
  test('shows a message in its place, and the next turn renders again', () => {
    const { rerender } = render(
      <main>
        <h1>Lesson</h1>
        <Boundary label="drawing" reset="turn 1">
          <Drawing />
        </Boundary>
      </main>,
    );
    expect(screen.getByText('Lesson')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('could not be shown');
    broken = false;
    rerender(
      <main>
        <h1>Lesson</h1>
        <Boundary label="drawing" reset="turn 2">
          <Drawing />
        </Boundary>
      </main>,
    );
    expect(screen.getByText('The square is drawn.')).toBeTruthy();
  });
  test('Try again renders the board once more', () => {
    render(
      <Boundary label="drawing">
        <Drawing />
      </Boundary>,
    );
    broken = false;
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(screen.getByText('The square is drawn.')).toBeTruthy();
  });
});

describe('a crash of the whole classroom', () => {
  test('keeps the open work, and a reload brings it back once', () => {
    const open = lesson(2000);
    keepForRescue(() => ({ ...blank(), lessons: [open] }));
    render(
      <Boundary label="classroom" whole>
        <Drawing />
      </Boundary>,
    );
    expect(screen.getByRole('button', { name: /Reload/ })).toBeTruthy();
    const recovered = recoverRescue(blank(), false);
    expect(recovered?.lessons.map((l) => l.id)).toEqual([open.id]);
    expect(recoverRescue(blank(), false)).toBeUndefined();
  });
  test('a saved copy that is newer than the kept work wins', () => {
    const kept = lesson(1000);
    keepForRescue(() => ({ ...blank(), lessons: [kept] }));
    render(
      <Boundary label="classroom" whole>
        <Drawing />
      </Boundary>,
    );
    const saved = { ...kept, touched: 5000, topic: 'Saved later' };
    expect(recoverRescue({ ...blank(), lessons: [saved] }, true)).toBeUndefined();
  });
});
