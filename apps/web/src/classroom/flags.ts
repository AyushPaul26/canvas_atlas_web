// Feature switches for work in progress. Every new behaviour has a switch so the classroom
// can fall back to the earlier, tested behaviour without a rebuild.
// Override per browser with ?flags=-voiceConversation,+timingOverlay (saved in localStorage)
// or reset with ?flags=default.
export const flagNames = ['voiceConversation', 'narrator', 'handDrawn', 'richBoard', 'timing', 'timingOverlay'] as const;
export type Flag = (typeof flagNames)[number];

export const defaultFlags: Record<Flag, boolean> = {
  voiceConversation: true, // Continuous listening, barge-in and hands-free answers (personal server only)
  narrator: true, // Web Audio narration with ducking and exact timing; off uses <audio> elements
  handDrawn: true, // Hand-drawn board style: strokes that draw themselves, hatched fills, typeset equations
  richBoard: true, // Scene board: objects the tutor moves, reveals and highlights in time with its voice; models
  timing: true, // Collect content-free timing marks in memory
  timingOverlay: false, // Show the timing summary panel in the classroom
};

const storageKey = 'atlas-flags';

export function parseFlags(query: string | null, saved: string | null): Record<Flag, boolean> {
  const flags = { ...defaultFlags };
  try {
    const stored = saved ? (JSON.parse(saved) as Partial<Record<Flag, boolean>>) : {};
    for (const name of flagNames) if (typeof stored[name] === 'boolean') flags[name] = stored[name]!;
  } catch {
    // A damaged override never blocks the classroom.
  }
  if (query === 'default') return { ...defaultFlags };
  for (const raw of (query ?? '').split(',')) {
    const item = raw.trim();
    const name = item.replace(/^[+-]/, '') as Flag;
    if (flagNames.includes(name)) flags[name] = !item.startsWith('-');
  }
  return flags;
}

let current: Record<Flag, boolean> | undefined;
function load() {
  if (current) return current;
  if (typeof window === 'undefined') return (current = { ...defaultFlags });
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(storageKey);
  } catch {
    // Storage may be blocked.
  }
  const query = new URLSearchParams(location.search).get('flags');
  current = parseFlags(query, saved);
  if (query !== null)
    try {
      if (query === 'default') localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(current));
    } catch {
      // The override still applies to this page.
    }
  return current;
}

export const flag = (name: Flag) => load()[name];
