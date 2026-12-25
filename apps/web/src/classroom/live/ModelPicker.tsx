import { useState } from 'react';
import { ChevronDown, RefreshCw, Cpu } from 'lucide-react';
import type { Account } from '../../../../../packages/protocol/src/classroom';
import type { ModelUse } from '../../../../../packages/protocol/src/live-classroom';

export function chosenModel(account: Account | null, choice: string) {
  return account?.granted ? account.models.find((m) => choice === 'auto' || m.id === choice) : undefined;
}
export function modelId(account: Account | null, choice: string, image = false) {
  const selected = chosenModel(account, choice);
  if (!selected) throw Error('Choose an available teaching model for this account.');
  if (image && !selected.image)
    throw Error('Select a model marked Vision to read handwriting, or type it yourself.');
  return selected.id;
}

export function ModelLabel({ use, what = 'Last turn' }: { use?: ModelUse; what?: string }) {
  if (!use) return null;
  return (
    <small className="atlas-model-label">
      {what} · {use.reported ? 'Model' : 'Requested'} <b>{use.reported ?? use.requested}</b>
      {use.reported && use.reported !== use.requested && <span>Requested {use.requested}</span>}
    </small>
  );
}
export function ModelPicker({
  account,
  value,
  onSelect,
  refresh,
  disabled = false,
  compact = false,
}: {
  account: Account;
  value: string;
  onSelect: (id: string) => void;
  refresh: () => Promise<void>;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [pending, wait] = useState(false),
    [issue, setIssue] = useState('');
  const models = account.models;
  const selected = chosenModel(account, value);
  const label = selected?.name || selected?.id || 'Choose model';
  const count = models.length;
  async function reload() {
    wait(true);
    setIssue('');
    try {
      await refresh();
    } catch (e) {
      setIssue((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const allowance = account.nvidia === 'personal' && selected?.id !== 'groq'
    ? 'Your NVIDIA allowance'
    : account.provider ? 'Free shared allowance' : 'Uses your ChatGPT allowance';
  return (
    <div className={'atlas-picker' + (compact ? ' compact' : '')}>
      <div className="atlas-model-row">
        <label className="atlas-model-choice" title={selected?.id}>
          <Cpu aria-hidden />
          <span>{label}</span>
          <ChevronDown aria-hidden />
          <select
            aria-label="Teaching model"
            value={selected?.id ?? ''}
            disabled={disabled || pending || !count}
            onChange={(e) => {
              setIssue('');
              onSelect(e.target.value);
            }}
          >
            {!selected && (
              <option value="" disabled>
                Choose a model
              </option>
            )}
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name || m.id}
                {m.image ? ' · Vision' : ''}
                {models.some((o) => o.id !== m.id && o.name === m.name) ? ' · ' + m.id : ''}
              </option>
            ))}
            {account.nvidia === 'connect' && (
              <option value="connect-nvidia">Nemotron 3 Ultra · Connect NVIDIA…</option>
            )}
          </select>
        </label>
        <button
          type="button"
          disabled={disabled || pending}
          onClick={reload}
          aria-label="Refresh models"
          title="Refresh models for this account"
        >
          <RefreshCw className={pending ? 'spin' : ''} />
        </button>
      </div>
      <small role="status" className={compact && !issue && !pending && count > 1 ? 'next-model' : undefined}>
        {issue ||
          (pending
            ? 'Refreshing models…'
            : !count
              ? 'No models available'
              : account.nvidia === 'connect'
                ? 'Choose Nemotron to connect NVIDIA'
                : count === 1
                ? compact
                  ? 'One model available for this connection'
                  : 'One model available · ' + allowance
                : compact
                  ? 'For your next turn'
                  : count + ' models · ' + allowance)}
      </small>
    </div>
  );
}
