// @vitest-environment jsdom
// One student's memory and past lessons must never show up, or plan the lesson, for another student.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

const replies: unknown[] = [];
vi.mock('../../apps/web/src/classroom/store', () => ({
  connected: true,
  request: vi.fn(async () => replies.shift()),
}));
const api = await import('../../apps/web/src/classroom/memory/classApi');
const { MemoryCard } = await import('../../apps/web/src/classroom/memory/MemoryCard');

const info = (id: string | null) => ({
  enabled: true,
  current: id ? { id, name: id === 'a' ? 'Asha' : 'Ben', created: 0 } : null,
  batch: { name: 'Class 6' },
  mastery: 2,
  students: [],
  common: [],
});
async function choose(id: string | null) {
  replies.push(info(id));
  await act(() => api.loadClass());
}
afterEach(cleanup);

describe('student memory in the classroom', () => {
  test('a briefing stays with the student it was made for', async () => {
    await choose('a');
    act(() => api.showSession('lesson-1', 'Asha adds the denominators.'));
    render(<MemoryCard lesson="lesson-1" />);
    expect(screen.getByText('Asha adds the denominators.')).toBeTruthy();
    await choose('b');
    expect(screen.queryByText('Asha adds the denominators.')).toBeNull();
    expect(screen.getByText(/being saved to Ben/)).toBeTruthy();
  });

  test('past lessons count only for the learner who took them', async () => {
    const lessons = [{ id: 1, learner: 'a' }, { id: 2, learner: 'b' }, { id: 3 }];
    await choose('a');
    expect(api.ownLessons(lessons).map((l) => l.id)).toEqual([1]);
    await choose('b');
    expect(api.ownLessons(lessons).map((l) => l.id)).toEqual([2]);
    await choose(null);
    expect(api.ownLessons(lessons).map((l) => l.id)).toEqual([3]);
  });
});
