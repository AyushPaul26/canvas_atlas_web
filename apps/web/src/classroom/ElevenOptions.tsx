import { useEffect, useState } from 'react';
import {
  elevenCode, elevenLanguages, indianCodes, samples, type ElevenCode, type ElevenVoice,
} from '../../../../packages/protocol/src/eleven';
import { localElevenVoices } from './speech';
import { request } from './store';

const other = (Object.keys(elevenLanguages) as ElevenCode[]).filter((id) => !indianCodes.includes(id));

export function LessonLanguage({ language, choose }: { language: string; choose: (name: string) => void }) {
  const options = (codes: ElevenCode[]) => codes.map((id) => (
    <option key={id} value={elevenLanguages[id]}>{elevenLanguages[id]}</option>
  ));
  return (
    <label>
      Teaching language
      <select value={language} onChange={(e) => choose(e.target.value)}>
        <option>English</option>
        <option>Hinglish</option>
        <optgroup label="Indian languages">{options(indianCodes)}</optgroup>
        <optgroup label="Other languages">{options(other.filter((id) => id !== 'en'))}</optgroup>
        {!elevenCode(language) && <option>{language}</option>}
      </select>
    </label>
  );
}

export function ElevenOptions({ personal, language, choose, id, select, sample, edit }: {
  personal: boolean;
  language: string;
  choose: (name: string) => void;
  id: string;
  select: (id: string) => void;
  sample: string;
  edit: (text: string) => void;
}) {
  const [voices, setVoices] = useState<ElevenVoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, refresh] = useState(0);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    const ctl = new AbortController();
    setLoading(true);
    setError('');
    const load = personal ? localElevenVoices(ctl.signal) : request<ElevenVoice[]>('eleven-voices', {}, ctl.signal);
    load.then((list) => {
      if (!ctl.signal.aborted) setVoices(list);
    }).catch((e) => {
      if (!ctl.signal.aborted) setError(e.message);
    }).finally(() => {
      if (!ctl.signal.aborted) setLoading(false);
    });
    return () => ctl.abort();
  }, [personal, revision]);
  const missing = !!id && !voices.some((voice) => voice.id === id);
  const code = elevenCode(language);
  return (
    <section className="stack elevenOptions" aria-label="ElevenLabs narration">
      <div className="keyLabel">
        <strong>ElevenLabs · Eleven v4</strong>
        <button className="outline" disabled={loading} onClick={() => refresh((n) => n + 1)}>
          {loading ? 'Loading…' : 'Refresh voices'}
        </button>
      </div>
      <LessonLanguage language={language} choose={choose} />
      <small>New AI lessons and narration use this language. Saved text and sample lessons keep their original wording.</small>
      <label>
        ElevenLabs voice
        <select aria-label="ElevenLabs voice" value={id} onChange={(e) => select(e.target.value)}>
          <option value="">Choose a voice</option>
          {missing && <option value={id}>Voice ID · {id}</option>}
          {voices.map((voice) => (
            <option key={voice.id} value={voice.id}>
              {voice.name} · {voice.category || 'Library'} · {voice.id.slice(-5)}
            </option>
          ))}
        </select>
      </label>
      {error && <small className="warning" role="alert">{error}</small>}
      {!loading && !error && !voices.length && <small>Add a voice to My Voices in ElevenLabs, then refresh.</small>}
      <details open={manual || (!loading && (missing || !voices.length))} onToggle={(e) => setManual(e.currentTarget.open)}>
        <summary>Enter a voice ID manually</summary>
        <label>
          ElevenLabs voice ID
          <input value={id} maxLength={80} placeholder="Voice ID from My Voices"
            onChange={(e) => select(e.target.value.replace(/[^\w-]/g, ''))} />
        </label>
      </details>
      <label>
        Preview text
        <input lang={code} value={sample} maxLength={300} dir="auto"
          placeholder={'Enter a short sentence in ' + language}
          onChange={(e) => edit(e.target.value)} />
      </label>
      {code && !samples[code] && <small>Type a sentence in {language} to hear this voice.</small>}
      {id && <small role="status">Lesson default · {voices.find((v) => v.id === id)?.name || id} · {language}</small>}
      {personal && <small>Your choices are saved. Reconnect your key after a reload to resume ElevenLabs.</small>}
    </section>
  );
}
