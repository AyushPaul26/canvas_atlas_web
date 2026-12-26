import { checkStudentText } from '../../../../packages/protocol/src/student-safety.ts';
import { createRoot } from 'react-dom/client';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  ChevronDown,
  CircleCheck,
  Film,
  Gamepad2,
  History,
  LoaderCircle,
  Menu,
  NotebookPen,
  Palette,
  Paperclip,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import {
  salvageLibrary,
  NEMOTRON_ID,
  SUPER_ID,
  type Account,
  type Library,
  type Lesson,
  type Material,
  type Prefs,
  type VoiceKey,
} from '../../../../packages/protocol/src/classroom';
import {
  access,
  blank,
  clearLocal,
  clipText,
  connected,
  fitForSave,
  guestLessons,
  keepForRescue,
  loadLocal,
  mergeLocal,
  openMaterial,
  recoverRescue,
  request,
  setNvidiaKey,
  RequestError,
  rescue,
  saveLocal,
} from './store';
import { Boundary } from './Boundary';
import { catalogue, getSample, newLesson, readingPlan } from './lessons';
import { Brand, Modal, Source, VoiceOptions } from './shared';
import { Recap, Roadmap, Syllabus, Universe } from './Workspace';
import { Player } from './Player';
import { LiveClassroom } from './live/LiveClassroom';
import { guidedOutline, subjectFor, progress } from '../../../../packages/teacher/src/live/activities';
import { asPlan, emptyTutor } from '../../../../packages/teacher/src/live/reducer';
import { ModelPicker, ModelLabel, modelId } from './live/ModelPicker';
import { outlineSchema, modelUseSchema } from '../../../../packages/protocol/src/live-classroom';
import { VisualLab } from './visuals/VisualLab';
import { SubjectPicker } from './visuals/SubjectPicker';
import { Planning } from './visuals/RoadVisual';
import { questions } from './visuals/questions';
import { areaFor, type Area } from '../../../../packages/protocol/src/visual-library';
import { PhotoCrop } from './PhotoCrop';
import { clearLocalSpeech, connectDemoVoice, connectLocalVoice, hasKokoro, localDefault, setLocalKey } from './speech';
import { NvidiaKey } from './NvidiaKey';
import { ClassPage } from './memory/ClassPage';
import { LearnerChip } from './memory/MemoryCard';
import { learner, loadClass, newLessonNotes, ownLessons, recallFor, showSession, useMemory } from './memory/classApi';
import { studySchema, type KeptStudy } from '../../../../packages/protocol/src/study';
import { lessonStudy, mixQuiz, studyContext, studyKey } from './study/pack';
import type { Game, KeptGame } from '../../../../packages/protocol/src/game';
import { gameSchema } from '../../../../packages/protocol/src/game';
import type { Mistake } from '../../../../packages/protocol/src/mistakes';
import { forTutor, relevant } from '../../../../packages/teacher/src/live/mistakes';
import { bindLibrary, mistakesAbout } from './memory/book';
import { MistakeChip, MistakeMap, PastMistakes } from './memory/MistakeMap';
import { LessonLanguage } from './ElevenOptions';
import { gameContext, gameKey, lessonGame, mixGame, warmUp } from './study/game';
import { Quiz, type AskAbout } from './study/Quiz';
import { Reel } from './study/Reel';
import { Notes } from './study/Notes';
import './style.css';
import './live/conversation.css';
import './study/study.css';

const links = [
  ['home', 'Start teaching'],
  ['library', 'My lessons'],
  ['syllabus', 'Syllabus'],
  ['mistakes', 'My mistake map'],
  ['visuals', 'Visual lab'],
  ['universe', 'Know your universe'],
];
/** One empty list, so a page without mistakes is not drawn anew each time. */
const NONE: Mistake[] = [];
const names: Record<string, string> = {
  ...Object.fromEntries(links),
  roadmap: 'Your roadmap',
  lesson: 'Lesson',
  recap: 'Lesson review',
  settings: 'Settings',
  signin: 'Welcome',
  class: 'My class',
};
const shortDate = (v: number) => new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' }).format(v);
const signInMessages = new Map([
  ['declined', 'Sign-in was cancelled. Try again when you’re ready.'],
  ['revoke', 'Signed out locally. Check connected apps in ChatGPT to confirm disconnection.'],
  [
    'browser',
    'This browser didn’t start the sign-in. Open Canvas Atlas in Chrome or Edge and complete all steps in that same browser. Allow cookies for 127.0.0.1.',
  ],
  ['state', 'This reply belongs to a different sign-in attempt. Close other sign-in tabs and start again here.'],
  ['expired', 'That sign-in expired or was already used. Start a fresh sign-in below.'],
  [
    'authorization',
    'OpenAI couldn’t approve this sign-in. Check the selected ChatGPT account and workspace before trying again.',
  ],
  ['registration', 'OpenAI didn’t return a matching app registration. Start again from this page.'],
  [
    'exchange',
    'The sign-in code could not be exchanged. Start a new sign-in here instead of reloading the previous callback.',
  ],
  [
    'certificate',
    'This computer couldn’t verify OpenAI’s secure connection. Check your network and the computer’s date and time, then try again.',
  ],
  ['connection', 'The local server couldn’t reach OpenAI. Check your internet connection and try again.'],
  ['service', 'The sign-in service is temporarily unavailable. Please try again in a few minutes.'],
  ['identity', 'The OpenAI identity check failed. Start a new sign-in in the same browser.'],
  ['account', 'This ChatGPT account differs from the previous one. Choose another account below to switch.'],
  [
    'storage',
    'Canvas Atlas couldn’t save the registration on this computer. Check available disk space and write access to the project’s private folder.',
  ],
]);
function App() {
  const [loading, load] = useState(true),
    [canLogin, login] = useState(false);
  const [account, user] = useState<Account | null>(null);
  const [data, store] = useState<Library>(blank),
    [saved, persist] = useState(false);
  const [page, pageTo] = useState('home'),
    [id, choose] = useState('');
  const [modal, open] = useState(''),
    [menu, expand] = useState(false);
  const [prompt, write] = useState(''),
    // The subject the student chose. Undefined leaves it to Atlas.
    [area, setArea] = useState<Area>(),
    [topic, setTopic] = useState(''),
    [query, search] = useState('');
  const [material, attach] = useState<Material>();
  const [busy, wait] = useState(''),
    [warning, warn] = useState(''),
    [toast, say] = useState('');
  const [sample, offline] = useState(true),
    [permit, allow] = useState(false);
  const [photoText, transcribe] = useState(''),
    [checked, verify] = useState(false);
  const [voiceKeys, setVoiceKeys] = useState<VoiceKey[]>([]);
  // The reel or colourful notes on screen, with the study pack they show.
  const [study, showStudy] = useState<{ kind: 'reel' | 'notes'; lesson: Lesson; kept: KeptStudy; note?: string }>(),
    [making, make] = useState('');
  // The quiz game on screen: a lesson's, or a warm-up made from remembered mistakes (which has no lesson).
  const [quiz, play] = useState<{ game: Game; made: string; note?: string; lesson?: Lesson; id: number }>();
  const file = useRef<HTMLInputElement>(null),
    serial = useRef(Promise.resolve());
  const generation = useRef<AbortController | null>(null);
  const memory = useRef(data),
    lastSave = useRef(''),
    remoteVersion = useRef(-1),
    allowedSave = useRef(true);
  const item = data.lessons.find((x) => x.id === id);
  const prefs = data.prefs;
  const live = !sample && !!account?.granted;
  const remote = !!account && !account.local;
  const connectedSave = saved || remote;
  const shareRequired = remote || live;
  const classInfo = useMemory().info;
  // Whoever is learning has one list of mistakes: the class memory's for a chosen student, otherwise this library's.
  const mistakes = (classInfo?.enabled && classInfo.current ? classInfo.mistakes : data.mistakes) ?? NONE;
  const own = useRef(data.mistakes);
  own.current = data.mistakes;
  useEffect(
    () =>
      bindLibrary({
        read: () => own.current ?? [],
        write: (list) => {
          own.current = list;
          store((d) => ({ ...d, mistakes: list }));
        },
      }),
    [],
  );
  // The public live demo: guided lessons with student memory, nothing that needs an account.
  const [demo, setDemo] = useState(false);
  const [personal, setPersonal] = useState(false),
    [returning, setReturning] = useState(false);
  const [loginNotice, notice] = useState('');
  const [earlier, setEarlier] = useState<Lesson[]>([]);
  const latest = data.lessons[0];
  function change(p: Prefs) {
    store((d) => ({ ...d, prefs: p }));
  }
  const [nvidiaOpen, showNvidia] = useState(false);
  async function connectNvidia(key: string) {
    await setNvidiaKey(key);
    const { account: fresh } = await request<{ account: Account | null }>('capabilities?refresh=models');
    if (!fresh || fresh.id !== account?.id || (key && fresh.nvidia !== 'personal'))
      throw Error('Could not refresh the teaching models. Reload to reconnect.');
    user(fresh);
    if (key || prefs.ai === NEMOTRON_ID)
      store((d) => ({ ...d, prefs: { ...d.prefs, ai: key ? NEMOTRON_ID : 'auto' } }));
    if (key) offline(false);
    showNvidia(false);
    say(key ? 'Nemotron 3 Ultra selected.' : 'NVIDIA disconnected.');
  }
  async function refreshModels() {
    if (!account) return;
    const caps = await request<{ account: Account | null }>('capabilities?refresh=models');
    if (!caps.account) throw Error('Your session expired. Sign in again to refresh the models.');
    if (caps.account.id !== account.id) throw Error('The account changed. Reload before continuing.');
    const fresh = caps.account;
    user(fresh);
    if (fresh.granted && !account.granted) offline(false);
    if (fresh.issue) throw Error(fresh.issue);
    if (!fresh.liveEvents && fresh.local)
      throw Error(
        'This older server uses the model list from sign-in. Open the updated classroom for live refresh.',
      );
    if (prefs.ai !== 'auto' && !fresh.models.some((m) => m.id === prefs.ai))
      say('Your previous model is unavailable. Select another model to continue.');
  }
  function chooseModel(ai: string) {
    if (ai === 'connect-nvidia' && account?.nvidia === 'connect') {
      showNvidia(true);
      return;
    }
    const selected = account?.models.find((m) => m.id === ai);
    if (!selected) return;
    change({ ...prefs, ai });
  }
  function picker(disabled = false, compact = false) {
    return account && (account.granted || account.issue) ? (
      <ModelPicker
        account={account}
        value={prefs.ai}
        onSelect={chooseModel}
        refresh={refreshModels}
        disabled={disabled}
        compact={compact}
      />
    ) : null;
  }
  function replace(l: Lesson) {
    store((d) => ({ ...d, lessons: [l, ...d.lessons.filter((x) => x.id !== l.id)].slice(0, 40) }));
  }
  function route(dest: string, lid = id, replaceRoute = false) {
    if (generation.current) generation.current.abort();
    const sub = ['roadmap', 'lesson', 'recap'].includes(dest) ? '/' + lid : '';
    const path = location.pathname + (dest === 'home' ? '' : '#' + dest + sub);
    if (replaceRoute) history.replaceState(null, '', path);
    else history.pushState(null, '', path);
    choose(lid);
    pageTo(dest);
    warn('');
    expand(false);
    open('');
    window.scrollTo(0, 0);
  }
  function restore(lib: Library, signin = false) {
    const [dest, lid] = location.hash.slice(1).split('/');
    if (signin) {
      route('signin', '', true);
      return;
    }
    route(
      // An own entry only: "#constructor" and "#toString" are not pages.
      (Object.hasOwn(names, dest) && !['lesson', 'roadmap', 'recap'].includes(dest)) ||
        (lib.lessons.some((l) => l.id === lid) && ['lesson', 'roadmap', 'recap'].includes(dest))
        ? dest
        : 'home',
      lid || '',
      true,
    );
  }
  useEffect(() => {
    async function init() {
      let lib = blank(),
        signin = false,
        warning = '',
        fromStorage = false;
      const error = new URLSearchParams(location.search).get('error');
      const message =
        error &&
        (signInMessages.get(error) ??
          'Sign-in could not be verified. Start a new sign-in or choose another account.');
      if (message) notice(message);
      try {
        const caps = connected ? await access() : { account: null, login: false, local: false, returning: false };
        setPersonal(!!caps.local);
        setDemo(!!caps.demo);
        if (caps.demo) connectDemoVoice();
        // Student memory lives on the personal server and the live demo: who is learning, and the class's mistakes.
        if (caps.local || caps.demo) void loadClass();
        setReturning(!!caps.returning);
        signin = caps.login && !caps.account && (!location.hash || !!error);
        offline(!caps.account?.granted);
        login(caps.login);
        user(caps.account);
        if (caps.account && !caps.account.local) {
          const result = await request<{ library: Library | null; version: number }>('library');
          const opened = salvageLibrary(result.library ?? blank(), blank);
          lib = opened.library;
          fromStorage = !!result.library;
          // The server still holds lessons this version cannot open. Saving would replace them, so it waits for a reload.
          if (opened.setAside.length || opened.newer) {
            allowedSave.current = false;
            warning = 'Some saved lessons need a newer version of Canvas Atlas. Reload the page before saving.';
          }
          remoteVersion.current = result.version;
          offline(!caps.account.granted);
        } else {
          // Voice playback can work even when the browser blocks local storage.
          if (caps.local) {
            await connectLocalVoice();
            if (hasKokoro()) lib.prefs.voice = localDefault(lib.prefs.voice);
          }
          const local = await loadLocal();
          if (local) {
            lib = local.library;
            fromStorage = true;
            persist(true);
            if (local.newer) {
              allowedSave.current = false;
              warning = 'This library was saved by a newer version of Canvas Atlas. Changes here are not saved.';
            } else if (local.setAside.length)
              warning =
                local.setAside.length +
                (local.setAside.length === 1 ? ' saved lesson' : ' saved lessons') +
                ' could not be opened and were kept aside. Your other lessons are here.';
          }
          if (caps.local && local) {
            const v = lib.prefs.voice;
            if (
              (v.provider === 'off' && !v.speaker && hasKokoro()) ||
              (v.provider === 'kokoro' && !hasKokoro()) ||
              v.provider === 'gnani' ||
              v.provider === 'elevenlabs'
            ) {
              lib.prefs.voice = localDefault(v);
            }
          }
          // Personal keys expire on reload. Keep the chosen IDs for reconnection.
          if (caps.demo && ['gnani', 'elevenlabs', 'kokoro'].includes(lib.prefs.voice.provider))
            lib.prefs.voice = { ...lib.prefs.voice, provider: 'device' };
          // The browser's own voice reads the lesson until the visitor
          // chooses captions only (a choice made in settings always carries a speaker).
          if (caps.demo && lib.prefs.voice.provider === 'off' && !lib.prefs.voice.speaker)
            lib.prefs.voice = { ...lib.prefs.voice, provider: 'device' };
          if (
            caps.account?.granted &&
            lib.prefs.ai !== 'auto' &&
            !caps.account.models.some((m) => m.id === lib.prefs.ai)
          )
            lib.prefs.ai = 'auto';
        }
      } catch {
        allowedSave.current = false;
        say('Saved data could not be loaded. You can work in this tab. Reload to reconnect before saving.');
      }
      // Saved as loaded: recovered work then counts as unsaved, so it is saved (or protected on leaving) as usual.
      lastSave.current = JSON.stringify(lib);
      const recovered = recoverRescue(lib, fromStorage);
      if (recovered) {
        lib = recovered;
        warning = 'Canvas Atlas recovered the work you had open before an error.';
      }
      store(lib);
      memory.current = lib;
      // Lessons saved on this device before signing in can be brought into this account from My lessons.
      void guestLessons(lib).then(setEarlier);
      restore(lib, signin);
      load(false);
      if (message && !signin) say(message);
      else if (warning) say(warning);
    }
    void init();
    const pop = () => restore(memory.current);
    const onExpiry = () => {
      offline(true);
      user((a) => (a ? { ...a, granted: false, planAvailable: true, models: [] } : null));
      say('Reconnect your ChatGPT plan in Settings. Your work is still available.');
    };
    const onLimit = () => open('limit');
    window.addEventListener('atlas-expired', onExpiry);
    window.addEventListener('atlas-plan-limit', onLimit);
    window.addEventListener('popstate', pop);
    return () => {
      window.removeEventListener('popstate', pop);
      window.removeEventListener('atlas-expired', onExpiry);
      window.removeEventListener('atlas-plan-limit', onLimit);
    };
  }, []);
  const revision = useRef(0);
  // Whether the last save attempt failed, so leaving the page should warn even in saving mode.
  const saveFailed = useRef(false);
  const leaveUnsaved = useRef(false);
  function flush(lib: Library) {
    const v = revision.current,
      hash = JSON.stringify(lib);
    if (lastSave.current === hash) return;
    serial.current = serial.current
      .then(async () => {
        if (v !== revision.current || hash === lastSave.current) return;
        if (!allowedSave.current) throw Error('Please reload to recover existing work before saving.');
        if (remote) {
          // A library with many photos outgrows what one save may carry; older lessons' photos are stored smaller.
          const fitted = await fitForSave(lib);
          if (!fitted.fits)
            throw Error('Your library is too large to save. Delete a lesson that has a photo attached.');
          remoteVersion.current = (
            await request<{ version: number }>('library', { library: fitted.library, version: remoteVersion.current })
          ).version;
          if (fitted.shrunk) {
            const small = new Map(fitted.library.lessons.map((l) => [l.id, l.source?.image]));
            store((now) => ({
              ...now,
              lessons: now.lessons.map((l) =>
                l.source?.image && small.get(l.id) && small.get(l.id) !== l.source.image
                  ? { ...l, source: { ...l.source, image: small.get(l.id) } }
                  : l,
              ),
            }));
            say('To keep saving, photos in ' + fitted.shrunk + ' older ' + (fitted.shrunk === 1 ? 'lesson are' : 'lessons are') + ' now stored smaller.');
          }
        } else await saveLocal(lib);
        lastSave.current = hash;
        saveFailed.current = false;
      })
      .catch(async (e) => {
        // Another tab saved first: keep both tabs' work instead of dropping this one to "this tab only".
        if (!remote && e instanceof Error && e.message.includes('Another tab')) {
          try {
            const base = JSON.parse(lastSave.current) as Library;
            const { library, copies } = await mergeLocal(lib, base);
            lastSave.current = JSON.stringify(library);
            saveFailed.current = false;
            // Changes made here while the merge ran are laid over the merged library; the next autosave saves them.
            store((now) => {
              if (now === lib) return library;
              const before = new Map(lib.lessons.map((l) => [l.id, JSON.stringify(l)]));
              const changed = now.lessons.filter((l) => JSON.stringify(l) !== before.get(l.id));
              const ids = new Set(changed.map((l) => l.id));
              return {
                ...library,
                prefs: now.prefs,
                lessons: [...changed, ...library.lessons.filter((l) => !ids.has(l.id))].slice(0, 40),
              };
            });
            say(
              'Another tab saved changes. ' +
                (copies
                  ? 'This tab’s version of the same lesson was kept as a copy in My lessons.'
                  : 'Both tabs’ work is now saved.'),
            );
            return;
          } catch (again) {
            e = again;
          }
        }
        saveFailed.current = true;
        if (remote && e instanceof RequestError && e.status === 401) {
          // The sign-in ran out. The work is kept for this tab, and comes back after signing in again.
          rescue();
          say('Your sign-in expired, so this was not saved. Sign in again from Settings: your work is kept in this tab.');
          return;
        }
        say('Could not save. ' + (e as Error).message);
        if (!remote) persist(false);
      });
  }
  // If the classroom crashes, the boundary keeps this tab's open work for the reload.
  useEffect(() => keepForRescue(() => memory.current), []);
  const latestFlush = useRef(flush);
  latestFlush.current = flush;
  const autosave = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    memory.current = data;
    if (!connectedSave || loading) return;
    // A throttle, not a debounce: continuous updates (the Earth animation changes the lesson every 40 ms) must not
    // keep postponing the save.
    autosave.current ??= setTimeout(
      () => {
        autosave.current = undefined;
        latestFlush.current(memory.current);
      },
      page === 'lesson' ? 850 : 150,
    );
  }, [data, connectedSave, page, loading]);
  useEffect(() => {
    if (!connectedSave || loading) return;
    const save = () => latestFlush.current(memory.current);
    // Hiding the tab is the last moment a browser reliably lets the page work, especially on phones.
    const hidden = () => {
      if (document.visibilityState === 'hidden') save();
    };
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      clearTimeout(autosave.current);
      autosave.current = undefined;
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [connectedSave, loading]);
  // Warn before leaving (closing the tab, signing in, following a link) when work would be lost: it lives only in
  // this tab, or the last save failed. In saving mode a recent change is saved now instead of asking.
  const keepsSaving = useRef(connectedSave);
  keepsSaving.current = connectedSave && allowedSave.current;
  useEffect(() => {
    const leaving = (e: BeforeUnloadEvent) => {
      if (JSON.stringify(memory.current) === lastSave.current) return;
      if (keepsSaving.current && !saveFailed.current) {
        latestFlush.current(memory.current);
        return;
      }
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', leaving);
    return () => window.removeEventListener('beforeunload', leaving);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => say(''), 5800);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    document.title = (page === 'lesson' ? item?.plan.title : names[page]) + ' · Canvas Atlas';
  }, [page]);
  async function read(f: File) {
    try {
      wait('Reading material');
      warn('');
      const m = await openMaterial(f, say);
      for (const page of m.pages) checkStudentText(page);
      attach(m);
      allow(false);
      transcribe('');
      verify(false);
      if (m.image) open('material');
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait('');
    }
  }
  async function readPhoto() {
    if (!live || !material?.image || !permit) return;
    const ctl = new AbortController();
    generation.current = ctl;
    try {
      wait('Reading handwriting');
      warn('');
      const r = await request<{ text: string }>(
        'ai',
        {
          task: 'read',
          model: modelId(account, prefs.ai, true),
          prompt: ' Transcribe the written problem. Mark uncertain symbols.',
          context: '',
          image: material.image,
        },
        ctl.signal,
      );
      if (!ctl.signal.aborted) {
        transcribe(r.text);
        verify(false);
      }
    } catch (e) {
      if (!ctl.signal.aborted) warn((e as Error).message);
    } finally {
      wait('');
    }
  }
  async function start(q = prompt, earthView?: Lesson['model'], forceSample = false, guided = false) {
    const earthSpin = earthView?.spin;
    const question = q.trim();
    warn('');
    const doc = earthSpin === undefined && !guided ? material : undefined;
    const ctl = new AbortController();
    generation.current = ctl;
    try {
      checkStudentText(question);
      checkStudentText(topic);
      if (doc?.image) checkStudentText(photoText);
      let lesson: Lesson;
      // Checked first, so a full library never spends plan allowance on a lesson it cannot keep.
      if (data.lessons.length >= 40)
        throw Error('Your library has 40 lessons. Delete a lesson before adding another.');
      // Only this learner's past lessons plan the next one.
      const mine = ownLessons(data.lessons);
      if (doc && account && !account.local && !account.storage)
        throw Error('Private files are unavailable. Remove the attachment before starting a lesson.');
      if (doc && shareRequired && !permit) throw Error('Confirm sharing the selected material for this lesson.');
      const subject = earthView ? 'earth' : subjectFor(question || topic);
      // When a student is learning, recall what memory holds for this topic before planning the lesson.
      const memoryHere = personal || demo;
      if (memoryHere) wait('Remembering');
      const remembered = memoryHere ? await recallFor(subject, question || topic) : undefined;
      if (memoryHere) wait('');
      // Prepared samples are in English. When live teaching is available, honour the learner's language.
      const useGuided = !live || (demo && prefs.ai !== NEMOTRON_ID && prefs.ai !== SUPER_ID && prefs.language === 'English');
      if (guided || (memoryHere && useGuided && !doc && subject && !forceSample)) {
        const outline = guidedOutline(
          earthView ? 'Earth · ' + question : question || topic,
          mine,
          remembered?.recall,
        );
        lesson = newLesson(asPlan(outline), subject, question || topic);
        lesson.tutor = emptyTutor();
        if (earthView) {
          lesson.model = { ...earthView };
          lesson.tutor.origin = {
            object: 'Earth',
            question: question.slice(0, 500),
            source: 'NASA Earth facts',
            spin: earthView.spin,
            orbit: earthView.orbit,
            three: earthView.three,
          };
        }
      } else if (live && !forceSample) {
        if (!account?.tutor)
          throw Error('This server only supports prepared lessons. Open the live classroom to use your model.');
        if (doc?.image && (!photoText.trim() || !checked || photoText.includes('[?]')))
          throw Error('Check the transcription and confirm it before creating your lesson.');

        wait('Planning your lesson');
        const previous = progress(mine, subject || question || topic).slice(0, 4);
        const selected = modelId(account, prefs.ai);
        const known = mistakesAbout(question + ' ' + topic);
        const result = await request<{ modelUse?: unknown; outline: unknown }>(
          'ai',
          {
            task: 'outline',
            model: selected,
            prompt: question || topic || 'Teach me the main idea in my material.',
            context: JSON.stringify({
              // First, so it is read even when a long context is cut.
              area,
              // What this learner got wrong before that matters here: the plan starts by repairing it.
              mistakes: known.length ? forTutor(known) : undefined,
              level: prefs.level,
              language: prefs.language,
              syllabus: prefs.syllabus
                .map((t) => ({
                  name: t.name,
                  prerequisites: t.prerequisites
                    ? prefs.syllabus.filter((p) => p.id && t.prerequisites?.includes(p.id)).map((p) => p.name)
                    : [t.depends],
                }))
                .sort(
                  (a, b) =>
                    Number((question + ' ' + topic).toLowerCase().includes(b.name.toLowerCase())) -
                    Number((question + ' ' + topic).toLowerCase().includes(a.name.toLowerCase())),
                )
                .slice(0, 20)
                .map((t) => [t.name, t.prerequisites.join(', ').slice(0, 180)]),
              topic,
              earthView,
              confirmedWork: doc?.image ? photoText : undefined,
              previous,
              material: clipText(doc, question || topic),
            }).slice(0, 15000),
          },
          ctl.signal,
        );
        {
          const outline = outlineSchema.parse(result.outline);
          for (const g of outline.goals) if (g.page && !doc?.pages[g.page - 1]) g.page = null;
          if (earthSpin !== undefined) outline.goals[0].kind = 'earth';
          lesson = newLesson(
            asPlan(outline),
            earthSpin === undefined ? subject || 'custom' : 'earth',
            question,
            doc,
            'live',
          );
          lesson.area = outline.area ?? area;
          lesson.tutor = {
            ...emptyTutor(),
            plannedBy: modelUseSchema.parse(result.modelUse ?? { requested: selected }),
            materialText: doc?.image ? photoText.slice(0, 1800) : undefined,
            memory: JSON.stringify(previous).slice(0, 1200),
          };
          if (earthView) {
            lesson.model = { ...earthView };
            lesson.tutor.origin = {
              object: 'Earth',
              question: question.slice(0, 500),
              source: 'NASA Earth facts',
              spin: earthView.spin,
              orbit: earthView.orbit,
              three: earthView.three,
            };
          }
        }
      } else {
        const found = getSample(earthView ? 'Why does Earth have days and years?' : question || topic);
        const practice = doc && readingPlan(doc);
        if (!found && !practice) {
          warn(
            doc?.image
              ? 'The photo stays local. Type a supported topic to keep the photo beside a prepared lesson.'
              : 'Choose a prepared topic below, or attach text to make a reading exercise. New AI lessons require connected access.',
          );
          open('catalogue');
          return;
        }
        if (found) lesson = newLesson(found.plan, found.topic, question || topic, doc);
        else lesson = newLesson(practice!, 'reading', question || 'Read my material', doc, 'reading');
        if (earthSpin !== undefined) lesson.model.spin = earthSpin;
        const prior = mine.find((l) => l.topic === lesson.topic && l.done && l.mode === 'sample');
        if (prior) {
          const next = lesson.plan.steps.findIndex(
            (s) => !prior.attempts[s.id]?.some((a) => a.correct && !a.hinted),
          );
          if (next >= 0)
            lesson.plan.reason =
              'Last time you needed practice on “' +
              lesson.plan.steps[next].title +
              '”. Start there from the list or review from the beginning.';
        }
      }
      if (ctl.signal.aborted) return;
      const who = learner();
      if (who) lesson.learner = who.id;
      newLessonNotes();
      if (remembered) showSession(lesson.id, remembered.briefing, remembered.recall);
      replace(lesson);
      route('roadmap', lesson.id);
      attach(undefined);
      allow(false);
      transcribe('');
      verify(false);
    } catch (e) {
      if (!ctl.signal.aborted) warn((e as Error).message);
    } finally {
      wait('');
    }
  }
  /** Opens the reel or the notes for a lesson, writing its study pack first when the lesson has moved on since. */
  async function makeStudy(kind: 'reel' | 'notes', l: Lesson) {
    const key = studyKey(l);
    let kept = l.study?.key === key ? l.study : undefined,
      note = '';
    if (!kept && live && account?.tutor) {
      const ctl = new AbortController();
      generation.current = ctl;
      make(kind === 'reel' ? 'Making your reel' : 'Writing your notes');
      try {
        const result = await request<{ study: unknown; modelUse?: { reported?: string } }>(
          'ai',
          { task: 'study', model: modelId(account, prefs.ai), prompt: l.plan.title, context: studyContext(l, prefs.language) },
          ctl.signal,
        );
        kept = {
          key,
          by: 'ai',
          model: result.modelUse?.reported?.slice(0, 160),
          pack: mixQuiz(studySchema.parse(result.study)),
        };
      } catch {
        if (ctl.signal.aborted) return;
        note = 'The AI could not write these just now, so they were made straight from your lesson.';
      } finally {
        if (generation.current === ctl) generation.current = null;
        make('');
      }
    }
    if (!kept) {
      // Built from the lesson record. It is kept with the lesson only when it passes the same check as the AI's.
      const pack = lessonStudy(l),
        checked = studySchema.safeParse(pack);
      kept = { key, by: 'lesson', pack: checked.success ? checked.data : pack };
      if (!checked.success) {
        showStudy({ kind, lesson: l, kept, note });
        return;
      }
    }
    const lesson = l.study === kept ? l : { ...l, study: kept };
    if (lesson !== l) replace(lesson);
    showStudy({ kind, lesson, kept, note });
  }
  /** Opens a lesson's quiz game, writing it first when the lesson has moved on or new questions are wanted. */
  async function makeGame(l: Lesson, fresh = false) {
    const key = gameKey(l);
    let kept: KeptGame | undefined = !fresh && l.game?.key === key ? l.game : undefined,
      note = '';
    if (!kept && live && account?.tutor) {
      const ctl = new AbortController();
      generation.current = ctl;
      make('Building your quiz game');
      try {
        const asked = fresh ? (l.game?.game.rounds.map((r) => r.question) ?? []) : [];
        const result = await request<{ game: unknown; modelUse?: { reported?: string } }>(
          'ai',
          { task: 'game', model: modelId(account, prefs.ai), prompt: l.plan.title, context: gameContext(l, mistakes, asked, prefs.language) },
          ctl.signal,
        );
        kept = { key, by: 'ai', model: result.modelUse?.reported?.slice(0, 160), game: mixGame(gameSchema.parse(result.game)) };
      } catch {
        if (ctl.signal.aborted) return;
        note = 'The AI could not write a game just now, so this one was made straight from your lesson.';
      } finally {
        if (generation.current === ctl) generation.current = null;
        make('');
      }
    }
    if (!kept) {
      const game = lessonGame(l, mistakes);
      if (!game) {
        say('Do one more step of this lesson first, then Atlas can build a quiz from it.');
        return;
      }
      kept = { key, by: 'lesson', game };
    }
    const lesson = l.game === kept ? l : { ...l, game: { ...kept, best: l.game?.best, plays: l.game?.plays } };
    if (lesson !== l) replace(lesson);
    play({ game: kept.game, made: made(kept), note, lesson, id: Date.now() });
  }
  function warm(list: Mistake[]) {
    const game = warmUp(list, list.length === 1 ? list[0].concept : 'Fix your mistakes');
    if (game) play({ game, made: 'Made from your own past mistakes by Canvas Atlas', id: Date.now() });
  }
  /** A question about a quiz round, answered with the round, the student's answer and their past mistakes in view. */
  async function askGame(l: Lesson, about: AskAbout, signal: AbortSignal) {
    const { text } = await request<{ text: string }>(
      'ai',
      {
        task: 'ask',
        model: modelId(account!, prefs.ai),
        prompt: about.question,
        context: JSON.stringify({
          lesson: l.plan.title,
          language: prefs.language,
          level: prefs.level,
          quizQuestion: about.round.question,
          correct: about.round.kind === 'choose' ? about.round.options[about.round.answer].text : about.round.items.map((o) => o.text),
          explanation: about.round.why,
          studentAnswered: about.said,
          studentWasRight: about.right,
          mistakes: forTutor(relevant(mistakes, about.round.question + ' ' + about.round.concept, 3)),
        }).slice(0, 15000),
      },
      signal,
    );
    return text;
  }
  function leaveStudy() {
    showStudy(undefined);
    play(undefined);
    // Save & exit led here: once the reel or notes close, the session ends on its review.
    if (page === 'lesson') route('recap');
  }
  async function save(exit = false) {
    if (!connectedSave) {
      open(exit ? 'save' : 'saveHere');
      return;
    }
    const pending = memory.current;
    flush(pending);
    await serial.current;
    if (exit && lastSave.current === JSON.stringify(pending)) route('library');
  }
  async function enable() {
    try {
      if (!allowedSave.current) throw Error();
      await saveLocal(data);
      lastSave.current = JSON.stringify(data);
      persist(true);
      say('Progress saved in this browser.');
      if (modal === 'save') route('library');
      open('');
    } catch (e) {
      say(
        e instanceof Error && e.message.includes('Another tab')
          ? e.message
          : 'This browser blocked storage. Keep working in this tab.',
      );
    }
  }
  async function erase() {
    try {
      revision.current++;
      await serial.current;
      if (remote)
        remoteVersion.current = (
          await request<{ version: number }>('clear', { version: remoteVersion.current })
        ).version;
      else await clearLocal();
      const lib = blank();
      if (personal || demo) {
        clearLocalSpeech();
        setVoiceKeys([]);
        lib.prefs.voice = localDefault(lib.prefs.voice);
      }
      // The live demo reads aloud with the browser's own voice by default, after a reset too.
      if (demo) lib.prefs.voice = { ...lib.prefs.voice, provider: 'device' };
      store(lib);
      persist(false);
      lastSave.current = JSON.stringify(lib);
      write('');
      attach(undefined);
      setTopic('');
      route('home', '');
      say('Progress cleared.');
    } catch (e) {
      say((e as Error).message);
    }
  }
  async function connectKey(provider: VoiceKey, key: string) {
    if (personal || demo) setVoiceKeys(await setLocalKey(provider, key));
    else {
      await request('connections', { provider, key });
      user((await access()).account);
    }
    if (!key)
      store((d) => {
        const v = d.prefs.voice;
        if (v.provider !== provider || v.payer !== 'own') return d;
        const voice = demo ? { ...v, provider: 'device' as const } : localDefault(v);
        return { ...d, prefs: { ...d.prefs, voice } };
      });
  }
  const voiceControls = (
    <VoiceOptions
      prefs={prefs}
      account={account}
      change={change}
      personal={personal || demo}
      keys={personal || demo ? voiceKeys : (account?.keys ?? [])}
      connect={connectKey}
    />
  );
  const goLesson = (l: Lesson) => route(l.done ? 'recap' : 'lesson', l.id);
  const alert = toast && (
    <div className="toast" role="status">
      {toast}
      <button aria-label="Dismiss" onClick={() => say('')}>
        <X />
      </button>
    </div>
  );
  function welcomeDone() {
    user((a) => (a ? { ...a, welcome: false } : a));
    void request('welcome', {}).catch(() => say('Could not save this preference.'));
  }
  const dialogs = nvidiaOpen ? (
    <NvidiaKey connect={connectNvidia} close={() => showNvidia(false)} />
  ) : account?.welcome ? (
    <Modal title="You’re using your ChatGPT plan" close={welcomeDone}>
      <p>
        Creating lessons, reading handwriting and asking the AI tutor use your ChatGPT plan or available credits.
        You can check limits in ChatGPT settings, and choose there whether apps may use credits after your plan runs
        out.
      </p>
      <p>Lessons stay in this tab until you choose to save them in this browser.</p>
      <div className="actionRow">
        <button className="primary" onClick={welcomeDone}>
          Got it <Check />
        </button>
        <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer">
          Manage usage <ArrowUpRight />
        </a>
      </div>
    </Modal>
  ) : (
    modal && (
      <Modal
        close={() => open('')}
        title={
          {
            voice: 'Teacher voice',
            catalogue: 'Choose a sample lesson',
            save: 'Save your progress?',
            finish: 'Before you go',
            saveHere: 'Save in this browser?',
            source: 'Lesson source',
            material: 'Review material',
            clear: 'Clear all progress?',
            remove: 'Delete this lesson?',
            topic: 'Choose a syllabus topic',
            limit: 'Your ChatGPT plan limit is reached',
          }[modal as 'source']
        }
      >
        {modal === 'voice' && voiceControls}
        {modal === 'limit' && (
          <>
            <p>Your lesson is safe. If you have ChatGPT credits, you can go on with them. ChatGPT keeps this off until you allow it:</p>
            <ol className="limitSteps">
              <li>
                Open <strong>Settings → Usage</strong> in ChatGPT.
              </li>
              <li>
                Turn on the option that lets <strong>apps use credits</strong> after your included usage runs out.
              </li>
              <li>
                Under <strong>App limits</strong>, find Canvas Atlas, choose <strong>Manage limits</strong>, set it to{' '}
                <strong>100%</strong> and save. Below 100%, ChatGPT does not use credits.
              </li>
            </ol>
            <div className="actionRow">
              <a className="limitLink" href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer">
                Open ChatGPT usage settings <ArrowUpRight />
              </a>
              <button
                className="primary"
                onClick={() => {
                  open('');
                  window.dispatchEvent(new Event('atlas-plan-retry'));
                }}
              >
                I’ve done this, continue <ArrowRight />
              </button>
            </div>
            <small>Lessons then spend your credits. Canvas Atlas cannot see your balance or change these settings.</small>
          </>
        )}
        {modal === 'catalogue' && (
          <>
            {warning && <p className="warning">{warning}</p>}
            <div className="choices">
              {catalogue.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    offline(true);
                    write(c.prompt);
                    open('');
                    warn('');
                    void start(c.prompt, undefined, true);
                  }}
                >
                  <span>
                    {c.title}
                    <small>{c.prompt}</small>
                  </span>
                  <ArrowUpRight />
                </button>
              ))}
            </div>
          </>
        )}
        {modal === 'topic' && (
          <div className="choices">
            {prefs.syllabus.map((v) => (
              <button
                key={v.name}
                onClick={() => {
                  setTopic(v.name);
                  write(v.name);
                  open('');
                }}
              >
                {v.name}
                <ChevronRight />
              </button>
            ))}
            <button onClick={() => route('syllabus')}>
              Edit syllabus <NotebookPen />
            </button>
          </div>
        )}
        {modal === 'source' && <Source lesson={item} />}
        {modal === 'material' &&
          (material?.image ? (
            <PhotoCrop
              material={material}
              apply={(m) => {
                if (m !== material) {
                  attach(m);
                  allow(false);
                  transcribe('');
                  verify(false);
                }
                open('');
              }}
            />
          ) : (
            <Source material={material} />
          ))}
        {modal === 'finish' && item && (
          <>
            <p>Keep what you learned in this session.</p>
            <div className="choices finishChoices">
              <button
                className="reelChoice"
                onClick={() => {
                  open('');
                  void makeStudy('reel', item);
                }}
              >
                <Film />
                <span>
                  <strong>Generate the 60-second reel</strong>
                  <small>Everything you studied as one moving film. Touch it, answer it, or save it as a video.</small>
                </span>
                <ChevronRight />
              </button>
              <button
                className="notesChoice"
                onClick={() => {
                  open('');
                  void makeStudy('notes', item);
                }}
              >
                <Palette />
                <span>
                  <strong>Generate colourful notes</strong>
                  <small>Key ideas, your mistakes and a quick check, ready to save as a PDF.</small>
                </span>
                <ChevronRight />
              </button>
              <button
                className="gameChoice"
                onClick={() => {
                  open('');
                  void makeGame(item);
                }}
              >
                <Gamepad2 />
                <span>
                  <strong>Play the quiz game</strong>
                  <small>Your answers keep a little world alive. It starts with what you got wrong before.</small>
                </span>
                <ChevronRight />
              </button>
              <button
                onClick={() => {
                  open('');
                  void save(true);
                }}
              >
                <ArrowRight />
                <span>
                  <strong>Just save and exit</strong>
                  <small>{connectedSave ? 'Back to your lessons.' : 'Choose where to keep this lesson.'}</small>
                </span>
                <ChevronRight />
              </button>
            </div>
          </>
        )}
        {modal.startsWith('save') && (
          <>
            <p>
              Keep lessons, handwriting, attached materials and preferences on this device. Anyone using this
              browser profile can see them. You can clear them in Settings.
            </p>
            <div className="actionRow">
              <button className="primary" onClick={enable}>
                Save on this device
              </button>
              <button
                onClick={() => {
                  if (modal === 'save') route('library');
                  open('');
                }}
              >
                Keep in this tab
              </button>
            </div>
          </>
        )}
        {modal === 'clear' && (
          <>
            <p>
              This removes your lesson history, remembered mistakes, attached materials, syllabus and preferences{' '}
              {remote ? 'from your account' : 'from this browser'}. This cannot be undone.
            </p>
            <button className="danger" onClick={erase}>
              Clear all progress
            </button>
          </>
        )}
        {modal === 'remove' && (
          <>
            <p>Remove “{item?.plan.title}” and its saved work?</p>
            <button
              className="danger"
              onClick={() => {
                store((d) => ({ ...d, lessons: d.lessons.filter((l) => l.id !== id) }));
                open('');
              }}
            >
              Delete lesson
            </button>
          </>
        )}
      </Modal>
    )
  );
  function made(k: Pick<KeptStudy, 'by' | 'model'>) {
    return     k.by === 'ai'
      ? 'Written by AI' + (k.model ? ' (' + k.model + ')' : '') + ' from your lesson · Canvas Atlas'
      : 'Made from your lesson by Canvas Atlas';
  }
  const studyView = (
    <>
      {making && (
        <div className="studyMaking" role="status">
          <div>
            <LoaderCircle className="spin" /> {making}…
            <button onClick={() => generation.current?.abort()}>Cancel</button>
          </div>
        </div>
      )}
      {study?.kind === 'reel' && (
        <Reel
          pack={study.kept.pack}
          lesson={study.lesson}
          prefs={prefs}
          made={made(study.kept)}
          close={leaveStudy}
          notes={() => showStudy({ ...study, kind: 'notes' })}
        />
      )}
      {study?.kind === 'notes' && (
        <Notes
          pack={study.kept.pack}
          lesson={study.lesson}
          made={made(study.kept)}
          note={study.note}
          close={leaveStudy}
          reel={() => showStudy({ ...study, kind: 'reel' })}
        />
      )}
      {quiz && (
        <Quiz
          key={quiz.id}
          game={quiz.game}
          topic={quiz.lesson?.plan.title}
          made={quiz.made}
          note={quiz.note}
          mistakes={mistakes}
          best={quiz.lesson && memory.current.lessons.find((x) => x.id === quiz.lesson!.id)?.game?.best}
          won={memory.current.lessons.flatMap((x) => (x.game?.plays ? [x.game.game.world] : []))}
          close={leaveStudy}
          finished={(points) => {
            const l = quiz.lesson && memory.current.lessons.find((x) => x.id === quiz.lesson!.id);
            if (l?.game)
              replace({ ...l, game: { ...l.game, best: Math.max(points, l.game.best ?? 0), plays: (l.game.plays ?? 0) + 1 } });
          }}
          again={
            quiz.lesson && live && account?.tutor
              ? {
                  label: 'New questions',
                  run: () => {
                    const l = memory.current.lessons.find((x) => x.id === quiz.lesson!.id) ?? quiz.lesson!;
                    play(undefined);
                    void makeGame(l, true);
                  },
                }
              : { label: 'Play again', run: () => play({ ...quiz, note: undefined, id: Date.now() }) }
          }
          map={() => {
            play(undefined);
            route('mistakes');
          }}
          ask={quiz.lesson && live && account?.tutor ? (about, signal) => askGame(quiz.lesson!, about, signal) : undefined}
        />
      )}
    </>
  );
  if (loading)
    return (
      <main className="waiting">
        <Brand />
      </main>
    );
  const Classroom = item?.tutor ? LiveClassroom : Player;
  if (page === 'lesson' && item)
    return (
      <>
        <Classroom
          key={id + ':' + item.plan.steps[item.index].id}
          item={item}
          update={replace}
          leave={route}
          prefs={prefs}
          change={change}
          account={account}
          voiceControls={voiceControls}
          modelPicker={item.mode === 'live' ? picker : undefined}
          teachLive={
            live && account?.tutor && !item.tutor
              ? () => {
                  write(item.prompt || item.plan.title);
                  route('home');
                }
              : undefined
          }
          saved={connectedSave}
          onSave={() => open('finish')}
        />
        {dialogs}
        {studyView}
        {alert}
      </>
    );
  if (page === 'signin')
    return (
      <div className="signin">
        <Brand />
        <section>
          <div className="kicker rule">Sign in</div>
          <h1 className="display">
            Welcome to
            <br />
            Canvas Atlas.
          </h1>
          <p>
            {personal
              ? 'Turn a question or your own notes into a visual lesson.'
              : 'Keep your lessons, syllabus and progress together.'}
          </p>
          {loginNotice && (
            <p className="loginNotice" role="alert">
              {loginNotice}
            </p>
          )}
          {canLogin ? (
            <>
              <a className="primary large" data-oai-siwc-button="" href="/auth/openai">
                Continue with ChatGPT <ArrowUpRight />
              </a>
              <p className="subline">
                {personal
                  ? 'Sign in with OpenAI and approve plan usage. AI lessons and questions use your eligible ChatGPT plan or credits.'
                  : 'You’ll choose separately whether to use an eligible ChatGPT plan. Check age and guardian requirements before continuing.'}
              </p>
            </>
          ) : (
            <p>Hosted sign-in is not enabled here.</p>
          )}
          {returning && (
            <a className="anotherLogin" data-oai-siwc-button="" href="/auth/openai?new=1">
              Use another ChatGPT account <ArrowUpRight />
            </a>
          )}
          <button onClick={() => route('home')}>
            Try a sample lesson <ArrowRight />
          </button>
        </section>
        {alert}
      </div>
    );
  return (
    <div className={'app page-' + page}>
      <header className="bar">
        <Brand />
        <nav className={menu ? 'shown' : ''}>
          {links.map(([dest, label]) => (
            <button key={dest} className={'micro ' + (page === dest ? 'current' : '')} onClick={() => route(dest)}>
              {label}
            </button>
          ))}
          {classInfo && (
            <button className={'micro ' + (page === 'class' ? 'current' : '')} onClick={() => route('class')}>
              My class
            </button>
          )}
        </nav>
        <button className="profile" aria-label="Settings" onClick={() => route('settings')}>
          <span>{account ? account.name.slice(0, 2).toUpperCase() : <Settings />}</span>
          <ChevronDown />
        </button>
        <button className="mobileMenu" aria-label="Menu" onClick={() => expand(!menu)}>
          {menu ? <X /> : <Menu />}
        </button>
      </header>
      <div className="rail" aria-hidden>
        {['01', '02', '03', '04'].map((s, i) => (
          <b
            key={i}
            className={(page === 'home' ? 1 : page === 'roadmap' ? 2 : page === 'recap' ? 3 : 0) === i ? 'on' : ''}
          >
            {s}
          </b>
        ))}
      </div>
      {page === 'home' && (
        <main className="home">
          <div className="kicker rule">Start teaching · {live ? 'New lesson' : 'Sample lesson'}</div>
          <h1 className="display">What did you learn today?</h1>
          {demo && (
            <p className="demo-guide">
              Live demo of student memory with Geniffy. In <button onClick={() => route('class')}>My class</button>,
              add a test student, then type <b>Fractions</b> below. Answer wrong once, come back later, and Atlas
              starts from that mistake.
              {prefs.ai === NEMOTRON_ID || prefs.ai === SUPER_ID ? ' Nemotron plans new AI lessons, including these topics.' :
                account?.provider && ' Any other topic gets a lesson written by a free AI model.'}
            </p>
          )}
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) void start();
            }}
          >
            <SubjectPicker full value={area} choose={setArea} guess={areaFor(prompt)} />
            <textarea
              aria-label="What do you want to learn?"
              rows={2}
              value={prompt}
              maxLength={1500}
              placeholder={
                area
                  ? 'What in ' + { science: 'science', maths: 'mathematics', social: 'social studies' }[area] + ' do you want to see?'
                  : 'Tell me about a topic, a question, or a step you got stuck on…'
              }
              onChange={(e) => {
                write(e.target.value);
                warn('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <div className="chips">
              <button
                className="outline"
                type="button"
                onClick={() => (prefs.syllabus.length ? open('topic') : route('syllabus'))}
              >
                <NotebookPen />
                {topic || (prefs.syllabus.length ? 'My syllabus' : 'Add syllabus')}{' '}
                {prefs.syllabus.length ? <ChevronDown /> : <Plus />}
              </button>
              {!material && !topic && <small>Optional</small>}
              {topic && (
                <button aria-label="Unselect topic" type="button" onClick={() => setTopic('')}>
                  <X />
                </button>
              )}
              {material && (
                <>
                  <button type="button" className="outline" onClick={() => open('material')}>
                    <Paperclip />
                    {material.name}
                  </button>
                  <button aria-label="Remove material" type="button" onClick={() => attach(undefined)}>
                    <X />
                  </button>
                </>
              )}
            </div>
            {material && shareRequired && (
              <label className="permit">
                <input type="checkbox" checked={permit} onChange={(e) => allow(e.target.checked)} />{' '}
                {remote
                  ? 'Save this material privately with my lesson' + (live ? ' and share it with my tutor' : '')
                  : 'Share this material with ' + (prefs.ai === NEMOTRON_ID || prefs.ai === SUPER_ID ? 'NVIDIA' : account?.provider ?? 'ChatGPT') + ' for this lesson'}
              </label>
            )}
            {material?.image && live && (
              <div className="stack photoReview">
                <button type="button" disabled={!permit || !!busy} className="outline" onClick={readPhoto}>
                  Read handwriting
                </button>
                <label>
                  Check the problem against your photo or type it here
                  <textarea
                    rows={3}
                    value={photoText}
                    maxLength={1800}
                    onChange={(e) => {
                      transcribe(e.target.value);
                      verify(false);
                    }}
                  />
                </label>
                <label className="permit">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!photoText.trim() || photoText.includes('[?]')}
                    onChange={(e) => verify(e.target.checked)}
                  />{' '}
                  I checked the symbols and corrected any [?] marks.
                </label>
              </div>
            )}
            <div className="line composeBottom">
              <input
                type="file"
                hidden
                ref={file}
                accept="image/jpeg,image/png,image/webp,.pdf,.txt,.md"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void read(f);
                  e.target.value = '';
                }}
              />
              <button type="button" onClick={() => file.current?.click()}>
                <Plus />
                Add material
              </button>
              {busy ? (
                <button type="button" onClick={() => generation.current?.abort()}>
                  <LoaderCircle className="spin" />
                  {busy} <X />
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={
                    (!prompt.trim() && !material && !topic) ||
                    !!(shareRequired && material && !permit) ||
                    !!(material?.image && live && !checked)
                  }
                >
                  Create roadmap <ArrowRight />
                </button>
              )}
            </div>
          </form>
          {busy === 'Planning your lesson' && <Planning topic={prompt.trim() || topic || 'Your material'} area={area} />}
          <div className="line subline">
            <LearnerChip choose={() => route('class')} />
            <MistakeChip list={mistakes} go={() => route('mistakes')} />
            <span>
              <CircleCheck />
              {live
                ? account?.provider
                  ? (prefs.ai === NEMOTRON_ID || prefs.ai === SUPER_ID || account.provider === 'NVIDIA')
                    ? 'AI lessons · NVIDIA Nemotron'
                    : 'AI lessons · Free ' + account.provider + ' model'
                  : 'Using ChatGPT plan'
                : account
                  ? 'Prepared examples'
                  : 'On this device · No sign-in needed'}
            </span>
            {account?.granted ? (
              <button onClick={() => offline(!sample)}>
                {sample ? (account.provider ? 'Use AI lessons' : 'Use ChatGPT plan') : 'Use sample mode'}{' '}
                <ArrowUpRight />
              </button>
            ) : (
              <button onClick={() => open('catalogue')}>
                Browse lessons <ArrowUpRight />
              </button>
            )}
          </div>
          {(live || (!account?.granted && account?.issue)) && (
            <div className="line subline model-home">
              {picker(!!busy)}
              {!account?.provider && (
                <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer">
                  Manage usage <ArrowUpRight />
                </a>
              )}
            </div>
          )}
          {live && !account?.tutor && (
            <p className="warning">
              This session has the earlier lesson player.{' '}
              {personal && location.hostname === '127.0.0.1' && (
                <a href="http://127.0.0.1:4189/teach/">Open the live classroom ↗</a>
              )}
            </p>
          )}
          {account?.issue && (
            <p className="warning" role="status">
              {account.issue}
            </p>
          )}
          {!material && !busy && !live && (
            <div className="line subline guided-link">
              <button
                onClick={() => void start(subjectFor(prompt) ? prompt : 'Square roots', undefined, false, true)}
              >
                Try adaptive practice <ArrowUpRight />
              </button>
              <span>{subjectFor(prompt) ? 'Use this topic' : 'Square roots'} · Guided locally</span>
            </div>
          )}
          {canLogin && (!account || account.id === 'local-guest') && (
            <a className="outline" data-oai-siwc-button="" href="/auth/openai">
              Continue with ChatGPT <ArrowUpRight />
            </a>
          )}
          {account?.planAvailable && !account.granted && (
            <button className="outline" onClick={() => route('settings')}>
              Connect ChatGPT plan <ArrowRight />
            </button>
          )}
          {warning && (
            <p className="warning" role="status">
              {warning}
            </p>
          )}
          <div className="suggest">
            <div className="micro">Try a question</div>
            <div className="examples">
              {(area ? questions[area] : live ? questions.any : catalogue.slice(0, 3)).map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    write(c.prompt);
                    warn('');
                    document.querySelector('textarea')?.focus();
                  }}
                >
                  {c.prompt} <ArrowUpRight />
                </button>
              ))}
            </div>
          </div>
          {latest && (
            <button className="resume" onClick={() => goLesson(latest)}>
              <History />
              <span>
                {latest.done ? 'Review' : 'Resume'} · {latest.plan.title}
              </span>
              <ArrowUpRight />
            </button>
          )}
        </main>
      )}
      {page === 'library' && (
        <main className="homeWidth listing">
          <span className="kicker rule">
            {remote ? 'Your account' : saved ? 'Saved on this device' : 'This tab only'}
          </span>
          <div className="line">
            <h1 className="display">My lessons.</h1>
            <button onClick={() => route('home')} className="primary">
              <Plus />
              New lesson
            </button>
          </div>
          {earlier.length > 0 && (
            <div className="line earlier-lessons" role="status">
              <span>
                {earlier.length} {earlier.length === 1 ? 'lesson was' : 'lessons were'} saved on this device before
                you signed in.
              </span>
              <button
                className="outline"
                onClick={() => {
                  const room = 40 - data.lessons.length;
                  if (room <= 0) return say('Your library has 40 lessons. Delete a lesson first.');
                  const taken = earlier.slice(0, room);
                  store((d) => ({ ...d, lessons: [...taken, ...d.lessons] }));
                  setEarlier(earlier.slice(room));
                  say(taken.length + (taken.length === 1 ? ' lesson' : ' lessons') + ' added to this account.');
                }}
              >
                Bring {earlier.length === 1 ? 'it' : 'them'} here <Plus />
              </button>
            </div>
          )}
          <div className="line">
            <label className="search">
              <Search />
              <input value={query} onChange={(e) => search(e.target.value)} placeholder="Search your lessons" />
            </label>
            {!connectedSave && (
              <button onClick={() => open('saveHere')}>
                Save on device <ArrowRight />
              </button>
            )}
          </div>
          {!data.lessons.length && (
            <div className="empty">
              <BookOpen />
              <h2>Your first lesson starts with a question.</h2>
              <button onClick={() => open('catalogue')}>
                Choose a sample <ArrowRight />
              </button>
            </div>
          )}
          {data.lessons.length > 0 &&
            !data.lessons.some((l) => (l.plan.title + l.prompt).toLowerCase().includes(query.toLowerCase())) && (
              <p>No matching lessons.</p>
            )}
          {data.lessons
            .filter((l) => (l.plan.title + l.prompt).toLowerCase().includes(query.toLowerCase()))
            .map((l) => (
              <div className="entry" key={l.id}>
                <button className="entryLink" onClick={() => goLesson(l)}>
                  <span className={'thumb ' + l.topic}>
                    {l.topic === 'earth' ? (
                      <img alt="" src="/media/world.jpg" />
                    ) : l.topic === 'roots' ? (
                      '√25'
                    ) : l.topic === 'fraction' ? (
                      '½'
                    ) : l.topic === 'algebra' ? (
                      'x + 3'
                    ) : l.topic === 'graph' ? (
                      'y = 2x'
                    ) : (
                      <BookOpen />
                    )}
                  </span>
                  <div>
                    <small>
                      {l.plan.subject} · {shortDate(l.touched)}
                    </small>
                    <h3>{l.plan.title}</h3>
                    <p>
                      {l.done ? 'Reviewed' : 'Step ' + (l.index + 1) + ' of ' + l.plan.steps.length} · {l.prompt}
                    </p>
                  </div>
                  <span>
                    {l.done ? 'Review' : 'Resume'} <ArrowUpRight />
                  </span>
                </button>
                <button
                  aria-label={'Delete ' + l.plan.title}
                  onClick={() => {
                    choose(l.id);
                    open('remove');
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
        </main>
      )}
      {page === 'roadmap' && item && (
        <Roadmap
          voice={prefs.voice}
          openVoice={() => open('voice')}
          modelPicker={
            item.mode === 'live' ? (
              <>
                {picker(!!busy)}
                <ModelLabel use={item.tutor?.plannedBy} what="Roadmap" />
              </>
            ) : null
          }
          item={item}
          edit={replace}
          go={route}
          source={() => open('source')}
          before={
            <PastMistakes
              list={relevant(mistakes, item.prompt + ' ' + item.plan.title + ' ' + item.plan.steps.map((s) => s.title).join(' '), 3)}
              practise={warm}
            />
          }
        />
      )}
      {page === 'recap' && item && (
        <Recap
          item={item}
          study={(kind) => void (kind === 'game' ? makeGame(item) : makeStudy(kind, item))}
          go={route}
          edit={replace}
          save={() => void save()}
          saved={connectedSave}
          source={() => open('source')}
        />
      )}
      {page === 'syllabus' && (
        <Syllabus
          prefs={prefs}
          apply={(p) => {
            change(p);
            route('home');
            say('Syllabus updated.');
          }}
          learn={(q) => {
            write(q);
            setTopic(q);
          }}
        />
      )}
      {page === 'class' && <ClassPage done={() => route('home')} say={say} />}
      {page === 'mistakes' && (
        <MistakeMap
          lessons={ownLessons(data.lessons)}
          mistakes={mistakes}
          who={classInfo?.enabled ? classInfo.current?.name : undefined}
          practise={warm}
          learn={() => route('home')}
        />
      )}
      {page === 'visuals' && (
        <VisualLab
          learn={(q, a) => {
            write(q);
            setArea(a);
            route('home');
          }}
        />
      )}
      {page === 'universe' && (
        <Universe
          connected={live && !!account?.tutor}
          start={(question, view, sample) => start(question, view, sample)}
        />
      )}
      {page === 'settings' && (
        <main className="homeWidth settings">
          <div className="line">
            <h1 className="display">Settings.</h1>
            <button onClick={() => route('home')}>
              Done <Check />
            </button>
          </div>
          <div className="settingsGrid">
            <section className="stack">
              <div className="kicker rule">AI & models</div>
              <h2>{account ? account.name : 'Sample classroom'}</h2>
              <p>
                {account?.provider
                  ? account.nvidia && account.nvidia !== 'connect'
                    ? 'Choose a model for new lessons and the next live turn. Nemotron sends the lesson context to NVIDIA and may take longer on complex questions.'
                    : 'In this live demo a free open model on ' +
                      account.provider +
                      ' writes new AI lessons. Its daily allowance is shared by every visitor.'
                  : account?.granted
                    ? 'Your authorized ChatGPT plan powers new AI lessons.'
                    : account
                      ? account.issue || 'Your account can save lessons. AI access requires separate authorization.'
                      : 'Use prepared lessons, local files and device voices. Live AI requires approved ChatGPT access.'}
              </p>
              {account && !account.provider && (
                <>
                  <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer">
                    Manage usage <ArrowUpRight />
                  </a>
                  <button
                    onClick={async () => {
                      try {
                        if (connectedSave) {
                          flush(data);
                          await serial.current;
                          // The last changes are not saved: say so once, and leave only if asked again.
                          if (saveFailed.current && !leaveUnsaved.current) {
                            leaveUnsaved.current = true;
                            say('Your latest changes could not be saved. Choose Sign out again to leave without them.');
                            return;
                          }
                        }
                        if (personal) clearLocalSpeech();
                        const result = await request<{ revoked?: boolean }>('logout', {});
                        location.replace('/teach/' + (result.revoked === false ? '?error=revoke' : ''));
                      } catch {
                        say('Sign-out could not be confirmed. Reload and try again.');
                      }
                    }}
                  >
                    Sign out
                  </button>
                </>
              )}
              {account?.planAvailable && !account.granted && (
                <>
                  <p>
                    Roadmaps, questions and handwriting recognition use your eligible ChatGPT allowance. You can
                    keep using the samples without connecting.
                  </p>
                  <a data-oai-siwc-button="" href="/auth/openai?plan=1" className="outline">
                    Authorize ChatGPT plan <ArrowUpRight />
                  </a>
                </>
              )}
              {canLogin && (!account || account.id === 'local-guest') && (
                <a data-oai-siwc-button="" href="/auth/openai" className="outline">
                  Continue with ChatGPT <ArrowUpRight />
                </a>
              )}
              {picker(!!busy)}
              {account?.nvidia === 'connect' && (
                <button className="outline" onClick={() => showNvidia(true)} disabled={!!busy}>Connect NVIDIA · Nemotron 3 Ultra</button>
              )}
              {account?.nvidia === 'personal' && (
                <div className="line">
                  <button className="outline" disabled={!!busy} onClick={() => showNvidia(true)}>Replace NVIDIA key</button>
                  <button className="outline" disabled={!!busy} onClick={() => void connectNvidia('').catch((e) => say(e.message))}>
                    Disconnect NVIDIA
                  </button>
                </div>
              )}
              <label>
                Class level
                <select value={prefs.level} onChange={(e) => change({ ...prefs, level: e.target.value })}>
                  {[
                    'Class 6',
                    'Class 7',
                    'Class 8',
                    'Class 9',
                    'Class 10',
                    'Class 11',
                    'Class 12',
                    'College',
                    'General',
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              {account?.granted && !['elevenlabs', 'gnani'].includes(prefs.voice.provider) && (
                <LessonLanguage language={prefs.language} choose={(language) => change({ ...prefs, language })} />
              )}
              <div className="kicker rule">Learning records</div>
              <p>
                {remote
                  ? 'Synced to your account'
                  : saved
                    ? 'Stored in this browser'
                    : 'Kept in this tab until you refresh or close it'}{' '}
                · {data.lessons.length} lessons
              </p>
              {!connectedSave && (
                <button className="outline" onClick={() => open('saveHere')}>
                  Save on this device
                </button>
              )}
              <button className="danger" onClick={() => open('clear')}>
                <Trash2 />
                Clear all progress
              </button>
            </section>
            <section className="stack">
              <div className="kicker rule">Teacher voice</div>
              {voiceControls}
            </section>
          </div>
        </main>
      )}
      {dialogs}
      {studyView}
      {alert}
    </div>
  );
}
createRoot(document.getElementById('classroom')!).render(
  <Boundary label="classroom" whole>
    <App />
  </Boundary>,
);
