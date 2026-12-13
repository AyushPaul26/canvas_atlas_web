import { AudioLines, Mic, MicOff, Square } from 'lucide-react';
import type { VoiceConversation } from './useVoiceConversation';

const labels = {
  off: '',
  starting: 'Starting microphone',
  listening: 'Listening',
  hearing: 'Hearing you',
  transcribing: 'Understanding',
  muted: 'Muted',
} as const;

export function VoiceBar({ voice }: { voice: VoiceConversation }) {
  if (!voice.available) return null;
  if (!voice.on)
    return (
      <div className="voice-bar">
        <button type="button" className="voice-start" onClick={voice.start}>
          <AudioLines />
          Start voice conversation
        </button>
        <small>Talk naturally and interrupt Atlas any time. Audio stays on this computer.</small>
      </div>
    );
  return (
    <div className={'voice-bar on ' + voice.state} role="group" aria-label="Voice conversation">
      <div className="voice-line">
        <span className="voice-ring" aria-hidden="true" />
        <span className="voice-state" role="status" aria-live="polite">
          {labels[voice.state]}
        </span>
        <button type="button" aria-pressed={voice.muted} onClick={() => voice.mute(!voice.muted)}>
          {voice.muted ? <MicOff /> : <Mic />}
          {voice.muted ? 'Unmute' : 'Mute'}
        </button>
        <button type="button" onClick={voice.stop} aria-label="Stop voice conversation">
          <Square />
          Stop
        </button>
      </div>
      {voice.draft && <em className="voice-draft">{voice.draft}</em>}
      {voice.echoTip && (
        <small className="voice-tip">
          I can hear myself through your speakers, so I&rsquo;ll be a little less sensitive while I talk. Headphones work
          best.
        </small>
      )}
    </div>
  );
}
