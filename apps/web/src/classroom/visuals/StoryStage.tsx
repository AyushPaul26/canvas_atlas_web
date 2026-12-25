// Social studies on the board: a relief map, a timeline, or both together. An event lights up the place it happened;
// opening an event takes the student there. Places, routes and events arrive as Atlas names them.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SceneMap, SceneTimeline } from '../../../../../packages/protocol/src/board-scene';
import { reportExperiment } from '../live/experiment-state';
import { Card, Stage3D } from './ModelStage';
import type { Mark } from './studio';
import './visuals.css';

type Props = {
  map?: SceneMap | null;
  timeline?: SceneTimeline | null;
  marks: Readonly<Record<string, Mark>>;
  running: boolean;
  select?: (label: string) => void;
};
const none = {};

export function StoryStage({ map, timeline, marks, running, select }: Props) {
  const [chosen, choose] = useState<string | undefined>(undefined);
  useEffect(() => choose(undefined), [map, timeline]);
  const events = timeline?.events ?? [];
  const event = events.find((e) => e.id === chosen),
    thing = map && [...map.places, ...map.areas, ...map.routes].find((x) => x.id === chosen);
  const names = useMemo(() => Object.fromEntries([...(map?.places ?? []), ...(map?.routes ?? []), ...(map?.areas ?? [])].map((x) => [x.id, x.label])), [map]);
  // A place is on the map, and lit, whenever one of its events is.
  const shown = useMemo(() => {
    const out: Record<string, Mark> = { ...marks };
    for (const p of map?.places ?? []) {
      const here = events.filter((e) => e.place === p.id).map((e) => marks[e.id] ?? { visible: true, highlighted: false });
      const own = marks[p.id] ?? { visible: true, highlighted: false };
      if (here.length) out[p.id] = { visible: own.visible || here.some((m) => m.visible), highlighted: own.highlighted || here.some((m) => m.visible && m.highlighted) };
    }
    return out;
  }, [marks, map, timeline]);
  const about = event ?? thing;
  useEffect(() => {
    if (!map)
      reportExperiment({ kind: 'map', controls: {}, readings: { timeline: events.length + ' events', ...(event ? { opened: event.when + ', ' + event.label } : {}) } });
  }, [chosen, map, timeline]);
  return (
    <section className={'visual social' + (map ? '' : ' paper only-timeline')} aria-label={map ? 'Map' : 'Timeline'} data-model={map ? 'map' : 'timeline'}>
      {map && (
        <Stage3D
          key={map.region + '/' + map.places.map((p) => p.id).join()}
          title="Map"
          describe={'A relief map with ' + (Object.values(names).join(', ') || 'no marks yet') + '.'}
          names={names}
          load={async () => (await import('./models/map')).mapModel(map)}
          values={none}
          marks={shown}
          running={running}
          chosen={event?.place ?? (thing ? chosen : undefined)}
          choose={choose}
          report={() => ({ kind: 'map', controls: {}, readings: { region: map.region, ...(about ? { opened: ('when' in about ? about.when + ', ' : '') + about.label } : {}) } })}
          fallback={[...map.places, ...map.areas, ...map.routes]}
        />
      )}
      {timeline && <Timeline timeline={timeline} marks={marks} chosen={chosen} choose={choose} tall={!map} />}
      {about && (map || event) && (
        <Card
          title={about.label}
          when={event?.when}
          note={'note' in about ? about.note : undefined}
          close={() => choose(undefined)}
          ask={select && (() => select((event ? event.when + ' · ' : '') + about.label))}
        />
      )}
    </section>
  );
}

type LineProps = { timeline: SceneTimeline; marks: Props['marks']; chosen?: string; choose: (id: string | undefined) => void; tall: boolean };
/** Events in order. The space between two hints at the years between them, within limits that keep them readable. */
function Timeline({ timeline, marks, chosen, choose, tall }: LineProps) {
  const events = timeline.events;
  const track = useRef<HTMLOListElement>(null);
  const lit = events.findLast((e) => marks[e.id]?.highlighted)?.id;
  const span = Math.max(1, events.at(-1)!.year - events[0].year);
  // The event being spoken about, or opened, is always in view.
  useEffect(() => {
    const id = chosen ?? lit,
      list = track.current,
      item = id && list?.querySelector<HTMLElement>('[data-event="' + CSS.escape(id) + '"]');
    if (list && item) list.scrollTo({ left: item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2, behavior: 'smooth' });
  }, [lit, chosen]);
  return (
    <ol className={'story-line' + (tall ? ' tall' : '')} ref={track} aria-label="Timeline">
      {events.map((e, i) => {
        const m = marks[e.id] ?? { visible: true, highlighted: false };
        const share = i ? (e.year - events[i - 1].year) / span : 0;
        return (
          <li
            key={e.id}
            data-event={e.id}
            className={(m.visible ? 'here' : 'waiting') + (m.highlighted || chosen === e.id ? ' lit' : '') + (i % 2 ? ' under' : '')}
            style={{ '--gap': (1 + Math.min(1.2, share * events.length * 0.5)).toFixed(2), '--tone': 'var(--story-' + (e.tone ?? 'gold') + ', var(--story-gold))' } as React.CSSProperties}
          >
            <button disabled={!m.visible} aria-pressed={chosen === e.id} onClick={() => choose(chosen === e.id ? undefined : e.id)}>
              <time>{e.when}</time>
              <span>{e.label}</span>
              {tall && e.note && <small>{e.note}</small>}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
