import { useEffect, useRef } from 'react';
import { Mic as Microphone, Square, X } from 'lucide-react';
import { canListen, transcribe } from '../speech';
async function wav(blob: Blob) {
  const ctx = new AudioContext();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const n = Math.min(480000, Math.floor(decoded.duration * 16000));
    const off = new OfflineAudioContext(1, n, 16000);
    const source = off.createBufferSource();
    source.buffer = decoded;
    source.connect(off.destination);
    source.start();
    const data = (await off.startRendering()).getChannelData(0);
    const bytes = new Uint8Array(44 + n * 2),
      view = new DataView(bytes.buffer);
    const tag = (at: number, s: string) => bytes.set(new TextEncoder().encode(s), at);
    const short = (at: number, v: number) => view.setUint16(at, v, true);
    const int = (at: number, v: number) => view.setUint32(at, v, true);
    tag(0, 'RIFF');
    int(4, bytes.length - 8);
    tag(8, 'WAVEfmt ');
    int(16, 16);
    short(20, 1);
    short(22, 1);
    int(24, 16000);
    int(28, 32000);
    short(32, 2);
    short(34, 16);
    tag(36, 'data');
    int(40, n * 2);
    for (let i = 0; i < n; i++) view.setInt16(44 + 2 * i, Math.max(-1, Math.min(1, data[i])) * 32767, true);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(binary);
  } finally {
    await ctx.close();
  }
}
export function Mic({
  pause,
  done,
  warn,
  status,
  setStatus: set,
  direct,
}: {
  pause: () => void;
  done: (text: string) => void;
  status: string;
  setStatus: (status: string) => void;
  direct: boolean;
  warn: (s: string) => void;
}) {
  const control = useRef<AbortController | undefined>(undefined),
    rec = useRef<MediaRecorder | undefined>(undefined);
  const holding = useRef(false);
  const stop = () => {
    if (rec.current?.state === 'recording') rec.current.stop();
  };
  const cancel = () => {
    control.current?.abort();
    stop();
    rec.current?.stream.getTracks().forEach((track) => track.stop());
  };
  useEffect(() => {
    const hide = () => {
      if (document.hidden) {
        cancel();
        set('');
      }
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      cancel();
    };
  }, []);
  if (!canListen())
    return (
      <button
        type="button"
        className="outline mic"
        onClick={() =>
          warn('Voice input needs the updated personal server and local English speech model. You can type here.')
        }
      >
        <Microphone />
        Speak
      </button>
    );
  async function record() {
    if (status) {
      stop();
      return;
    }
    pause();
    warn('');
    const ctl = new AbortController();
    control.current = ctl;
    set('Opening mic');
    let stream: MediaStream | undefined;
    let monitor: AudioContext | undefined, levelTimer: number | undefined;
    function clearMonitor() {
      clearInterval(levelTimer);
      if (monitor && monitor.state !== 'closed') void monitor.close().catch(() => {});
      monitor = undefined;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true }, video: false });
      if (ctl.signal.aborted) return;
      const m = new MediaRecorder(stream);
      rec.current = m;
      const parts: Blob[] = [];
      if (direct && typeof AudioContext !== 'undefined') {
        // Detect a pause locally. Only a deliberate mic press starts a recording.
        try {
          monitor = new AudioContext();
          const analyser = monitor.createAnalyser();
          analyser.fftSize = 1024;
          monitor.createMediaStreamSource(stream).connect(analyser);
          const waveform = new Float32Array(analyser.fftSize);
          let speech = 0,
            silence = 0;
          levelTimer = window.setInterval(() => {
            analyser.getFloatTimeDomainData(waveform);
            let sum = 0;
            for (const x of waveform) sum += x * x;
            if (sum / waveform.length > 0.00015) {
              speech++;
              silence = 0;
            } else if (speech >= 3 && ++silence >= 14 && m.state === 'recording') m.stop();
          }, 100);
        } catch {
          clearMonitor();
        }
      }
      m.ondataavailable = (e) => parts.push(e.data);
      const blob = await new Promise<Blob>((resolve, reject) => {
        m.onerror = () => reject(Error('Recording failed.'));
        m.onstop = () => resolve(new Blob(parts, { type: m.mimeType }));
        m.start();
        set('Listening');
        const timeout = setTimeout(stop, 20000);
        m.addEventListener('stop', () => clearTimeout(timeout), { once: true });
      });
      clearMonitor();
      stream.getTracks().forEach((track) => track.stop());
      if (ctl.signal.aborted) return;
      set('Transcribing');
      const text = await transcribe(await wav(blob), ctl.signal);
      if (!ctl.signal.aborted) done(text);
    } catch (e) {
      if (!ctl.signal.aborted)
        warn(
          e instanceof DOMException
            ? 'Microphone unavailable. Check browser permission, or type instead.'
            : (e as Error).message,
        );
    } finally {
      clearMonitor();
      stream?.getTracks().forEach((track) => track.stop());
      if (!ctl.signal.aborted) set('');
    }
  }
  return (
    <>
      <button
        type="button"
        className="outline mic"
        aria-pressed={status === 'Listening'}
        disabled={status === 'Transcribing'}
        aria-disabled={!!status && status !== 'Listening'}
        onClick={record}
        onKeyDown={(e) => {
          if (e.key === ' ' && !e.repeat) {
            e.preventDefault();
            if (!status) {
              holding.current = true;
              void record();
            }
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' && holding.current) {
            e.preventDefault();
            holding.current = false;
            if (rec.current?.state === 'recording') stop();
            else {
              cancel();
              set('');
            }
          }
        }}
        title={
          direct
            ? 'Speak English. Send on silence or Stop. Cancel to discard.'
            : 'Speak English for up to 20 seconds. Click Stop to review before sending.'
        }
      >
        {status === 'Listening' ? <Square /> : <Microphone />}
        {status === 'Listening' ? 'Stop' : status || 'Speak'}
      </button>
      {status && (
        <button
          type="button"
          aria-label="Cancel recording"
          onClick={() => {
            cancel();
            set('');
          }}
        >
          <X />
        </button>
      )}
    </>
  );
}
