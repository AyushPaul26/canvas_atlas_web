import { useEffect, useState } from 'react';
import { Check, AudioLines, LoaderCircle, PenTool, Mic, Pause } from 'lucide-react';
import type { TurnPhase } from '../store';

export function Activity({
  mic,
  reading,
  thinking,
  phase,
  preparing,
  speaking,
  muted,
  drawing,
  paused,
  done,
  asking,
  revision,
}: {
  mic: string;
  reading: boolean;
  thinking: boolean;
  phase: TurnPhase | 'connecting' | 'recovering';
  preparing: boolean;
  speaking: boolean;
  muted: boolean;
  drawing: boolean;
  paused: boolean;
  done: boolean;
  asking: boolean;
  revision: number;
}) {
  const names = {
    connecting: 'Connecting',
    thinking: 'Thinking',
    composing: 'Composing',
    checking: 'Checking',
    recovering: 'Recovering',
  };
  const name =
    mic ||
    (reading
      ? 'Transcribing'
      : thinking
        ? names[phase]
        : drawing
          ? 'Drawing'
          : preparing
            ? 'Voicing'
            : speaking
              ? muted
                ? 'Explaining'
                : 'Speaking'
              : paused
                ? 'Paused'
                : asking
                  ? 'Your turn'
                  : done
                    ? 'Complete'
                    : 'Your turn');
  const active = !['Paused', 'Complete', 'Your turn'].includes(name);
  const Icon =
    name === 'Listening' || name === 'Hearing you'
      ? Mic
      : name === 'Speaking'
        ? AudioLines
        : name === 'Drawing'
          ? PenTool
          : name === 'Paused'
            ? Pause
            : active
              ? LoaderCircle
              : Check;
  const [trail, track] = useState<string[]>([]);
  const recent = trail.filter((step) => step !== name).slice(-2);
  useEffect(() => {
    if (name === 'Listening' || name === 'Hearing you' || name === 'Connecting') track([name]);
    else if (active) track((list) => (list.at(-1) === name ? list : [...list.slice(-5), name]));
  }, [name, active, revision]);
  return (
    <div className={'activity-strip' + (active ? ' working' : '')} data-phase={name}>
      <span role="status" aria-live="polite" aria-atomic="true">
        <Icon className={Icon === LoaderCircle ? 'spin' : ''} />
        <b>{name}</b>
        {active && (
          <i aria-hidden="true">
            <em />
            <em />
            <em />
          </i>
        )}
      </span>
      {recent.length > 0 && <small aria-label="Recent activity">{recent.join(' · ')}</small>}
    </div>
  );
}
