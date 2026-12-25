import { useState } from 'react';
import { NEMOTRON_ID } from '../../../../packages/protocol/src/classroom';
import { Modal } from './shared';

export function NvidiaKey({ connect, close }: { connect: (key: string) => Promise<void>; close: () => void }) {
  const [pending, wait] = useState(false);
  const [error, warn] = useState('');
  return (
    <Modal title="Nemotron 3 Ultra" close={() => !pending && close()}>
      <form
        className="stack"
        onSubmit={async (event) => {
          event.preventDefault();
          const field = event.currentTarget.elements.namedItem('nvidia') as HTMLInputElement;
          const value = field.value.trim();
          field.value = '';
          wait(true);
          warn('');
          try {
            await connect(value);
          } catch (e) {
            warn((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <p>
          For adult demo presenters. Your questions, lesson materials and learning context go to NVIDIA
          when you choose this model. Requests use your NVIDIA allowance.
        </p>
        <label>
          NVIDIA API key
          <input name="nvidia" type="password" autoComplete="off" spellCheck={false} required
            pattern={'nvapi-[A-Za-z0-9_\\-]{16,480}'} placeholder="nvapi-…" maxLength={486} disabled={pending} />
        </label>
        <small>The classroom server holds the key in memory for this tab. Reconnect after reloading or one hour of inactivity.</small>
        {error && <p role="alert" className="warning">{error}</p>}
        <div className="actionRow">
          <button className="primary" type="submit" disabled={pending}>
            {pending ? 'Connecting…' : 'Select Nemotron 3 Ultra'}
          </button>
          <a href={'https://build.nvidia.com/' + NEMOTRON_ID} target="_blank" rel="noreferrer">Get a key</a>
        </div>
      </form>
    </Modal>
  );
}
