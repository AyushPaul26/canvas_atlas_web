// The experiment on the board now: its control values and the engine's readings (point coordinates, time, energy).
// The tutor's next turn reads them, so it explains what the student actually sees. Kept outside React state: a
// running experiment updates it many times a second without re-rendering the classroom.
export type ExperimentReport = {
  kind: 'graph' | 'physics' | 'orbits' | 'space' | 'sliders' | 'model' | 'map' | 'chart';
  controls: Record<string, number>;
  readings: Record<string, number | string>;
};
let latest: ExperimentReport | undefined;

export function reportExperiment(report: ExperimentReport) {
  latest = report;
}
export function clearExperiment() {
  latest = undefined;
}
/** The latest report, with readings rounded so the context stays short. */
export function experimentNow(): ExperimentReport | undefined {
  if (!latest) return undefined;
  const round = (v: number | string) => (typeof v === 'number' ? Number(v.toPrecision(4)) : v);
  return {
    ...latest,
    readings: Object.fromEntries(Object.entries(latest.readings).slice(0, 24).map(([k, v]) => [k, round(v)])),
  };
}
