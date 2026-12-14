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
  /** True while a teaching request is in flight (no start-up echo check then). */
  busy?: () => boolean;
};

// One voice session for the whole classroom. The classroom view remounts on every goal change, so the
// session lives here and each view claims it. Leaving the classroom stops it after a short grace period.
const inert: VoiceRouting = {
  onUtterance: () => {},
  onInterrupt: () => {},
  onFalseInterrupt: () => {},
  onError: () => {},
  teacherSpeaking: () => false,
  echoReference: () => '',
};
type Shared = {
  session: VoiceSession;
  routing: { current: VoiceRouting };
  state: VoiceState;
  echoTip: boolean;
  starting: boolean;
  stopTimer?: ReturnType<typeof setTimeout>;
  check?: AbortController;
  states: Set<(state: VoiceState) => void>;
  drafts: Set<(draft: string) => void>;
  tips: Set<(tip: boolean) => void>;
};
let shared: Shared | undefined;
function voice(): Shared {
  if (shared) return shared;
  const s = {
    routing: { current: inert },
    state: 'off',
    echoTip: false,
    starting: false,
    states: new Set(),
    drafts: new Set(),
    tips: new Set(),
  } as unknown as Shared;
  s.session = new VoiceSession({
    onState: (state) => {
      s.state = state;
      s.states.forEach((l) => l(state));
      if (state === 'listening' || state === 'off') s.drafts.forEach((l) => l(''));
    },
    onDraft: (draft) => s.drafts.forEach((l) => l(draft)),
    onUtterance: (u) => {
      s.drafts.forEach((l) => l(''));
      s.routing.current.onUtterance(u);
    },
    onInterrupt: () => s.routing.current.onInterrupt(),
    onFalseInterrupt: () => s.routing.current.onFalseInterrupt(),
    onError: (m) => s.routing.current.onError(m),
    teacherSpeaking: () => isNarrating() || s.routing.current.teacherSpeaking(),
    echoReference: () => s.routing.current.echoReference(),
  });
  return (shared = s);
}
function setTip(s: Shared, tip: boolean) {
  s.echoTip = tip;
  s.tips.forEach((l) => l(tip));
}
function stopVoice(s: Shared) {
  clearTimeout(s.stopTimer);
  s.check?.abort();
  s.session.stop();
}

export function useVoiceConversation(options: {
  available: boolean;
  awaitingAnswer: boolean;
  routing: VoiceRouting;
  /** Plays a short line used to check whether the microphone hears Atlas through the speakers. */
  checkEcho?: (signal: AbortSignal) => Promise<unknown>;
}) {
  const s = voice();
  const routing = useRef(options.routing);
  routing.current = options.routing;
  const checkEcho = useRef(options.checkEcho);
  checkEcho.current = options.checkEcho;
  const [state, setState] = useState<VoiceState>(s.state);
  const [draft, setDraft] = useState('');
  const [echoTip, setEchoTip] = useState(s.echoTip);

  useEffect(() => {
    // Claim the session for this view. A goal change unmounts and remounts within the grace period.
    clearTimeout(s.stopTimer);
    s.routing = routing;
    s.states.add(setState);
    s.drafts.add(setDraft);
    s.tips.add(setEchoTip);
    setState(s.state);
    const hide = () => {
      if (document.hidden) stopVoice(s);
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      s.states.delete(setState);
      s.drafts.delete(setDraft);
      s.tips.delete(setEchoTip);
      document.removeEventListener('visibilitychange', hide);
      // An unmounted view must never receive speech or send turns.
      if (s.routing === routing) s.routing = { current: inert };
      clearTimeout(s.stopTimer);
      s.stopTimer = setTimeout(() => stopVoice(s), 1500);
    };
  }, []);

  useEffect(() => {
    s.session.setAwaitingAnswer(options.awaitingAnswer);
  }, [options.awaitingAnswer, state]);

  async function start() {
    if (s.starting || s.session.active) return;
    s.starting = true;
    try {
      await unlockAudio();
      let ok: boolean;
      try {
        ok = await s.session.start();
      } catch (e) {
        routing.current.onError((e as Error).message);
        return;
      }
      if (!ok || !s.session.active) return;
      if (!s.session.echoCancellation) setTip(s, true);
      const play = checkEcho.current;
      if (play && !routing.current.teacherSpeaking() && !routing.current.busy?.()) {
        const ctl = new AbortController();
        s.check = ctl;
        const echo = await s.session.calibrate(() => play(ctl.signal).catch(() => {}));
        if (echo) setTip(s, true);
      }
    } finally {
      s.starting = false;
    }
  }

  return {
    available: options.available,
    state,
    on: state !== 'off',
    draft,
    echoTip,
    muted: state === 'muted',
    start: () => void start(),
    stop: () => stopVoice(s),
    mute: (muted: boolean) => s.session.mute(muted),
    flush: () => s.session.flush(),
  };
}
export type VoiceConversation = ReturnType<typeof useVoiceConversation>;
