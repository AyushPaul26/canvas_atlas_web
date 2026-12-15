// An in-memory stand-in for Geniffy with the same behaviour the classroom relies on: a note is learned as a memory
// carrying its labels, a correction replaces a memory but keeps it in history, briefings read current memories only,
// and forgetting a space erases it. Used by the unit tests; the live test exercises the real service.
import type { Labels, MemoryBackend, MemorySpace, StoredMemory } from '../src/memory/backend.ts';

type Held = StoredMemory & { labels: Labels; title: string; source: string };
export function fakeMemory() {
  const spaces = new Map<string, Held[]>();
  const forgotten: string[] = [];
  const corrections: { space: string; id: number; text: string }[] = [];
  let next = 1;
  const backend: MemoryBackend = {
    space(name): MemorySpace {
      const held = () => {
        if (!spaces.has(name)) spaces.set(name, []);
        return spaces.get(name)!;
      };
      const learn = (text: string, title: string, labels: Labels) => {
        const source = 'src_' + next;
        held().push({ id: next++, text, status: 'current', labels, title, source });
        return { id: source };
      };
      return {
        async briefing(cue) {
          const current = held().filter((m) => m.status === 'current');
          return current.length ? 'Briefing for "' + cue + '":\n' + current.map((m) => '- ' + m.text).join('\n') : '';
        },
        async add(note) {
          return learn(note.text, note.title, note.labels);
        },
        async addFile(data, filename, labels) {
          return learn('File ' + filename + ' (' + data.length + ' bytes)', filename, labels);
        },
        async wait() {
          return 'learned';
        },
        async list(labels) {
          return held()
            .filter((m) => m.status === 'current' && Object.entries(labels).every(([k, v]) => m.labels[k] === v))
            .reverse()
            .map(({ id, text, status }) => ({ id, text, status }));
        },
        async correct(id, text) {
          const old = held().find((m) => m.id === id);
          if (!old) throw Error('No memory ' + id);
          old.status = 'corrected';
          corrections.push({ space: name, id, text });
          return { sourceId: learn(text, 'Correction', {}).id };
        },
      };
    },
    async forget(name) {
      forgotten.push(name);
      spaces.delete(name);
    },
  };
  return { backend, spaces, forgotten, corrections };
}
