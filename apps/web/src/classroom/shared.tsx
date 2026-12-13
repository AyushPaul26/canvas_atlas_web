import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Play, Square, X } from 'lucide-react';
import type {
  Account,
  Lesson,
  Material,
  Prefs,
  Voice,
  VoiceKey,
} from '../../../../packages/protocol/src/classroom';
import { GNANI_LANGUAGES, gnaniVoices } from '../../../../packages/protocol/src/gnani-speech';
import { deviceVoices, speak } from './store';
import { hasKokoro, hasLocalSpeech } from './speech';
export function Brand() {
  return (
    <a className="brand" href="/" aria-label="Back to Canvas Atlas">
      <svg viewBox="0 0 38 32" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <path d="m8 27 11-23 11 23M13 20h12" />
        <ellipse cx="19" cy="17" rx="18" ry="6" transform="rotate(-29 19 17)" />
        <circle cx="32" cy="7" r="2.2" fill="currentColor" stroke="none" />
      </svg>
      Canvas Atlas
    </a>
  );
}
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal">
        <div className="line">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Source({ lesson, material }: { lesson?: Lesson; material?: Material }) {
  const source = material ?? lesson?.source;
  const [page, go] = useState(
    lesson?.mode === 'reading'
      ? lesson.plan.steps[lesson.index].n - 1
      : (lesson?.plan.steps[lesson.index].goal?.page ?? 1) - 1,
  );
  if (!source)
    return (
      <article>
        <p>{lesson?.prompt}</p>
        <h3>{lesson?.plan.subject}</h3>
        {lesson?.tutor?.origin && (
          <p>
            From Know Your Universe · {lesson.tutor.origin.three ? '3D' : 'Diagram'} · Spin{' '}
            {Math.round((((lesson.tutor.origin.spin % 1) + 1) % 1) * 360)}° · Orbit{' '}
            {Math.round(lesson.tutor.origin.orbit * 360)}°
          </p>
        )}
        <p>
          {lesson?.mode === 'live'
            ? 'Generated explanation. Check important details with your course materials.'
            : 'An original Canvas Atlas practice lesson.'}
        </p>
        {lesson?.topic === 'earth' && (
          <a target="_blank" rel="noreferrer" href="https://science.nasa.gov/earth/facts/">
            NASA · Earth facts <ArrowUpRight />
          </a>
        )}
      </article>
    );
  return (
    <article>
      <h3>{source.name}</h3>
      {lesson?.mode === 'sample' && <small>Reference only. The prepared lesson has its own examples.</small>}
      {source.image && <img className="preview" src={source.image} alt="Attached classwork" />}
      {source.pages.length > 0 && (
        <>
          <div className="line">
            <button aria-label="Previous page" disabled={page <= 0} onClick={() => go(page - 1)}>
              <ChevronLeft />
            </button>
            Page {page + 1} of {source.pages.length}
            <button aria-label="Next page" disabled={page >= source.pages.length - 1} onClick={() => go(page + 1)}>
              <ChevronRight />
            </button>
          </div>
          <p className="copy">{source.pages[page] || 'No selectable text on this page.'}</p>
        </>
      )}
    </article>
  );
}
type KeyProps = {
  personal: boolean;
  keys: VoiceKey[];
  connect: (provider: VoiceKey, key: string) => Promise<void>;
};

function VoiceKeys({ personal, keys, connect }: KeyProps) {
  const [inputs, update] = useState({ gnani: '', elevenlabs: '' });
  const [confirmed, consent] = useState(false);
  const [pending, wait] = useState<VoiceKey>();
  const [status, report] = useState('');
  const [warning, warn] = useState('');
  const offline = personal && !hasLocalSpeech();
  const providers = { gnani: 'Gnani', elevenlabs: 'ElevenLabs' };
  async function submit(provider: VoiceKey, value: string) {
    wait(provider);
    report('');
    warn('');
    try {
      await connect(provider, value);
      update((d) => ({ ...d, [provider]: '' }));
      report(
        value
          ? providers[provider] + ' key saved. Choose it under Voice provider and preview to test.'
          : providers[provider] + ' key removed.',
      );
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(undefined);
    }
  }
  return (
    <section className="voiceKeys stack" aria-label="Voice API keys">
      <div>
        <div className="kicker rule">Voice API keys</div>
        <small>
          {personal
            ? 'Optional. Keys stay in memory for this tab and expire on reload or after one hour of inactivity.'
            : 'Optional. Your connected account stores these keys encrypted.'}
        </small>
      </div>
      {offline && (
        <small className="warning">Local speech is offline. Restart the personal server to connect a key.</small>
      )}
      {(Object.keys(providers) as VoiceKey[]).map((id) => {
        const label = providers[id];
        const saved = keys.includes(id);
        const value = inputs[id].trim();
        return (
          <div key={id}>
            <div className="keyLabel">
              <label htmlFor={'voice-key-' + id}>{label} API key</label>
              {saved && (
                <small>
                  <Check /> Saved
                </small>
              )}
            </div>
            <div className="keyRow">
              <input
                id={'voice-key-' + id}
                type="password"
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="none"
                placeholder={saved ? 'Paste a replacement key' : 'Paste ' + label + ' key'}
                maxLength={500}
                value={inputs[id]}
                disabled={offline || !!pending}
                onChange={(e) => {
                  update({ ...inputs, [id]: e.target.value });
                  report('');
                  warn('');
                }}
              />
              {saved && !value ? (
                <button
                  className="outline danger"
                  aria-label={'Remove ' + label + ' key'}
                  disabled={!!pending}
                  onClick={() => submit(id, '')}
                >
                  Remove
                </button>
              ) : (
                <button
                  className="outline"
                  aria-label={'Save ' + label + ' key'}
                  disabled={offline || !!pending || !confirmed || value.length < 8}
                  onClick={() => submit(id, value)}
                >
                  {pending === id ? 'Saving…' : saved ? 'Replace' : 'Save'}
                </button>
              )}
            </div>
          </div>
        );
      })}
      <label className="permit">
        <input type="checkbox" checked={confirmed} onChange={(e) => consent(e.target.checked)} /> I understand that
        Gnani and ElevenLabs previews and lessons use my provider credits.
      </label>
      {status && <small role="status">{status}</small>}
      {warning && (
        <small className="warning" role="alert">
          {warning}
        </small>
      )}
    </section>
  );
}
export function VoiceOptions({
  personal,
  keys,
  connect,
  prefs,
  change,
  account,
}: KeyProps & {
  prefs: Prefs;
  change: (p: Prefs) => void;
  account: Account | null;
}) {
  const v = prefs.voice;
  const [all, voices] = useState<SpeechSynthesisVoice[]>(deviceVoices);
  const [warning, setWarning] = useState('');
  const [testing, test] = useState(false);
  const [loading, prepare] = useState(false);
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => {
    const refresh = () => voices(deviceVoices());
    window.speechSynthesis?.addEventListener('voiceschanged', refresh);
    return () => {
      window.speechSynthesis?.removeEventListener('voiceschanged', refresh);
      ctl.current?.abort();
    };
  }, []);
  function set(d: Partial<Voice>) {
    ctl.current?.abort();
    test(false);
    const value = { speaker: 'af_heart' as const, ...v, ...d };
    if (value.model === 'timbre-v3.0' && value.language === 'hi-en') value.language = 'auto';
    const options = gnaniVoices({ language: value.language as 'auto', modelId: value.model });
    if (!options.includes(value.voice)) value.voice = options[0];
    change({ ...prefs, voice: value });
    setWarning('');
  }
  async function preview() {
    if (testing) {
      ctl.current?.abort();
      test(false);
      return;
    }
    test(true);
    prepare(true);
    setWarning('');
    const c = new AbortController();
    ctl.current = c;
    try {
      await speak(
        v,
        'Imagine a square with five tiles on each side. How many tiles would fill it?',
        prefs.pace,
        c.signal,
        () => prepare(false),
      );
    } catch (e) {
      if (!c.signal.aborted) setWarning((e as Error).message);
    } finally {
      if (ctl.current === c) test(false);
    }
  }
  const remote = v.provider === 'elevenlabs' || v.provider === 'gnani';
  return (
    <div className="stack voiceOptions">
      {hasKokoro() && (
        <>
          <div className="teacherChoices" role="group" aria-label="Kokoro English voices">
            {(
              [
                ['af_heart', 'Heart', 'Female'],
                ['am_michael', 'Michael', 'Male'],
              ] as const
            ).map(([speaker, name, gender]) => {
              const selected = v.provider === 'kokoro' && v.speaker === speaker;
              return (
                <button
                  key={speaker}
                  className="outline"
                  aria-pressed={selected}
                  onClick={() => set({ provider: 'kokoro', speaker, payer: 'own' })}
                >
                  <span>
                    <strong>{name}</strong>
                    <small>{gender} · English</small>
                  </span>
                  {selected && <Check />}
                </button>
              );
            })}
          </div>
          <small className="localNote">Kokoro runs on this computer for free. No API key needed.</small>
        </>
      )}
      {personal && hasLocalSpeech() && !hasKokoro() && (
        <small>
          Kokoro is not installed. Install the English voices on this computer or choose a device voice.
        </small>
      )}
      <label>
        Voice provider
        <select
          value={v.provider === 'gnani' ? 'gnani-' + v.payer : v.provider}
          onChange={(e) =>
            set({
              provider: e.target.value.split('-')[0] as Voice['provider'],
              payer: e.target.value.endsWith('atlas') ? 'atlas' : 'own',
            })
          }
        >
          {hasKokoro() && <option value="kokoro">Kokoro · English · Free</option>}
          <option value="off">Captions only</option>
          <option value="device" disabled={!all.length}>
            On this device{!all.length ? ' · unavailable' : ''}
          </option>
          {account?.hostedVoice && <option value="gnani-atlas">Gnani · Atlas allowance</option>}
          {keys.includes('gnani') && <option value="gnani-own">Gnani · my credits</option>}
          {keys.includes('elevenlabs') && <option value="elevenlabs">ElevenLabs · my credits</option>}
        </select>
      </label>
      {v.provider === 'device' && (
        <label>
          Local voice
          <select value={v.device} onChange={(e) => set({ device: e.target.value })}>
            <option value="">Automatic</option>
            {all.map((a) => (
              <option value={a.voiceURI} key={a.voiceURI}>
                {a.name} · {a.lang}
              </option>
            ))}
          </select>
        </label>
      )}
      {v.provider === 'gnani' && (
        <>
          <label>
            Speech model
            <select value={v.model} onChange={(e) => set({ model: e.target.value as Voice['model'] })}>
              <option value="timbre-v3.0">Timbre v3.0</option>
              <option value="timbre-v2.5">Timbre v2.5</option>
            </select>
          </label>
          <label>
            Language
            <select value={v.language} onChange={(e) => set({ language: e.target.value })}>
              {GNANI_LANGUAGES.filter((l) => l.id !== 'hi-en' || v.model === 'timbre-v2.5').map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Voice
            <select value={v.voice} onChange={(e) => set({ voice: e.target.value })}>
              {gnaniVoices({ language: v.language as 'auto', modelId: v.model }).map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
        </>
      )}
      {v.provider === 'elevenlabs' && (
        <label>
          ElevenLabs voice ID
          <input
            value={v.elevenVoice}
            placeholder="Paste the voice ID from your voice library"
            maxLength={75}
            onChange={(e) => set({ elevenVoice: e.target.value.replace(/[^\w-]/g, '') })}
          />
        </label>
      )}
      <label>
        Playback speed
        <select
          value={prefs.pace}
          onChange={(e) => {
            ctl.current?.abort();
            change({ ...prefs, pace: Number(e.target.value) });
          }}
        >
          {[0.75, 1, 1.5].map((n) => (
            <option value={n} key={n}>
              {n}×
            </option>
          ))}
        </select>
      </label>
      {remote && (
        <small>
          Previews and narration use {v.payer === 'own' ? 'your provider credits' : 'the Atlas allowance'}. Only
          the spoken text goes to the provider.
        </small>
      )}
      {v.provider !== 'off' && (
        <button
          className="outline previewVoice"
          onClick={preview}
          disabled={v.provider === 'elevenlabs' && !v.elevenVoice}
        >
          {testing ? <Square /> : <Play />}
          {testing ? (loading ? 'Preparing voice… · Stop' : 'Stop preview') : 'Preview voice'}
        </button>
      )}
      {warning && (
        <p role="alert" className="warning">
          {warning}
        </p>
      )}
      {(personal || account) && <VoiceKeys personal={personal} keys={keys} connect={connect} />}
      <button className="outline" onClick={() => change({ ...prefs, paper: !prefs.paper })}>
        {prefs.paper && <Check />}Paper view
      </button>
    </div>
  );
}
