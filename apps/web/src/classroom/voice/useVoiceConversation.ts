import { useEffect, useRef, useState } from 'react';
import { VoiceSession, type Utterance, type VoiceState } from './session';
import { isNarrating, unlockAudio } from '../audio/narrator';

export type VoiceRouting = {
  onUtterance: (utterance: Utterance) => void;
  onInterrupt: () => void;
  onFalseInterrupt: () => void;
  onError: (message: string) => void;
  teacherSpeaking: () => boolean;
  echoReference: () => string;
};

/**
 * Owns one VoiceSession for the classroom. Handlers are read through a ref, so the session always
 * calls the latest lesson state without being recreated. The microphone is released on Stop, when
 * the tab is hidden and when the classroom closes.
 */
export function useVoiceConversation(options: {
  available: boolean;
  awaitingAnswer: boolean;
  routing: VoiceRouting;
  /** Plays a short line used to check whether the microphone hears Atlas through the speakers. */
  checkEcho?: (signal: AbortSignal) => Promise<unknown>;
}) {
  const [state, setState] = useState<VoiceState>('off');
  const [draft, setDraft] = useState('');
  const [echoTip, setEchoTip] = useState(false);
  const routing = useRef(options.routing);
  routing.current = options.routing;
  const checkEcho = useRef(options.checkEcho);
  checkEcho.current = options.checkEcho;
  const session = useRef<VoiceSession | undefined>(undefined);
  const check = useRef<AbortController | undefined>(undefined);

  function get() {
    return (session.current ??= new VoiceSession({
      onState: (next) => {
        setState(next);
        if (next !== 'hearing') setDraft((d) => (next === 'listening' || next === 'off' ? '' : d));
      },
      onDraft: setDraft,
      onUtterance: (u) => {
        setDraft('');
        routing.current.onUtterance(u);
      },
      onInterrupt: () => routing.current.onInterrupt(),
      onFalseInterrupt: () => routing.current.onFalseInterrupt(),
      onError: (m) => routing.current.onError(m),
      teacherSpeaking: () => isNarrating() || routing.current.teacherSpeaking(),
      echoReference: () => routing.current.echoReference(),
    }));
  }

  async function start() {
    await unlockAudio();
    const s = get();
    try {
      await s.start();
    } catch (e) {
      routing.current.onError((e as Error).message);
      return;
    }
    if (!s.echoCancellation) setEchoTip(true);
    const play = checkEcho.current;
    if (play && !routing.current.teacherSpeaking()) {
      const ctl = new AbortController();
      check.current = ctl;
      const echo = await s.calibrate(() => play(ctl.signal).catch(() => {}));
      if (echo) setEchoTip(true);
    }
  }

  function stop() {
    check.current?.abort();
    session.current?.stop();
    setDraft('');
  }

  useEffect(() => {
    session.current?.setAwaitingAnswer(options.awaitingAnswer);
  }, [options.awaitingAnswer, state]);

  useEffect(() => {
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      stop();
    };
  }, []);

  return {
    available: options.available,
    state,
    on: state !== 'off',
    draft,
    echoTip,
    muted: state === 'muted',
    start: () => void start(),
    stop,
    mute: (muted: boolean) => session.current?.mute(muted),
    flush: () => session.current?.flush(),
  };
}
export type VoiceConversation = ReturnType<typeof useVoiceConversation>;
