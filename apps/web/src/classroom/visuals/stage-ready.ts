// The teacher waits for the picture: while a 3D visual is still being set up, the first sentence is held back, so the
// student sees what the voice is pointing at. Only for a moment: a slow device never stops the lesson.
const loading = new Set<object>();
const waiting = new Set<() => void>();

/** A visual has started loading. Call the result when it is ready, has failed or was closed. */
export function stageLoading() {
  const key = {};
  loading.add(key);
  return () => {
    if (loading.delete(key) && !loading.size) for (const go of [...waiting]) go();
  };
}
const pause = (ms: number, signal: AbortSignal, until?: (go: () => void) => void) =>
  new Promise<void>((resolve) => {
    const go = () => {
      clearTimeout(timer);
      waiting.delete(go);
      signal.removeEventListener('abort', go);
      resolve();
    };
    const timer = setTimeout(go, ms);
    signal.addEventListener('abort', go, { once: true });
    until?.(go);
  });
/** Resolves once nothing on the board is loading, after `most` milliseconds at the latest. */
export async function stageReady(signal: AbortSignal, most = 15000) {
  // The board has just been given its scene: let it start.
  await pause(120, signal);
  if (loading.size && !signal.aborted) await pause(most, signal, (go) => waiting.add(go));
}
