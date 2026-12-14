// Local understanding of what the student said, before any model call.
// Control phrases ("pause", "say that again") are handled in the browser and never cost a request.

export type ControlIntent = 'pause' | 'resume' | 'repeat' | 'slower' | 'faster' | 'back' | 'next' | 'done';

const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^\p{L}\p{N}'\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const controls: [ControlIntent, RegExp][] = [
  ['pause', /^(?:pause|hold on|wait|stop|stop talking|one (?:sec|second|moment)|hang on|just a (?:sec|second|moment))(?: please)?$/],
  ['resume', /^(?:continue|go on|carry on|keep going|resume|go ahead|please continue|you can continue|okay continue)$/],
  ['repeat', /^(?:repeat(?: that)?|say (?:that|it) again|again|pardon|sorry|what did you say|can you repeat(?: that)?|come again)(?: please)?$/],
  ['slower', /^(?:(?:speak |talk |go )?(?:a bit |a little )?slower|slow down)(?: please)?$/],
  ['faster', /^(?:(?:speak |talk |go )?(?:a bit |a little )?faster|speed up)(?: please)?$/],
  ['back', /^(?:go back|back to (?:my work|the lesson|the question)|return to (?:the )?lesson|got it go back|back to it)$/],
  ['next', /^(?:next(?: goal| question| one)?|move on|let's move on)(?: please)?$/],
  ['done', /^(?:done|that's (?:it|all|my answer)|i'm done|finished)$/],
];

/** A short phrase that controls the lesson rather than answering or asking. */
export function controlIntent(text: string): ControlIntent | undefined {
  const t = words(text).replace(/^(?:ok(?:ay)?|atlas|um+|uh+|hey) /, '');
  if (!t || t.split(' ').length > 6) return;
  return controls.find(([, pattern]) => pattern.test(t))?.[0];
}

/** Acknowledgements that should not stop the teacher. */
export function isBackchannel(text: string) {
  return /^(?:ok(?:ay)?|mm+ ?hmm+|uh huh|yeah|yes|yep|right|i see|got it|cool|alright|sure|hmm+)$/.test(words(text));
}

/** The same question test the classroom used for typed input (moved here so voice and typing agree). */
export function isQuestion(message: string) {
  return (
    /^(why|how (?:can|do|did|would|many|much|does|is|are)|what|where (?:are|does|do|is)|when (?:does|do|is)|which (?:one|is|are)|can we|could we|tell me|help|please explain|can you|could you|explain|show me|wait|i (?:do not|don't|didn't) understand)\b/i.test(
      message.trim(),
    ) || message.trim().endsWith('?')
  );
}

/** Sounds and recognizer inventions that carry no content: never sent to the teacher as an answer. */
export function isFiller(text: string) {
  return /^(?:um+|uh+|hmm+|mm+|ah+|er+|oh|you|bye|thank you|thanks|thank you for watching|thanks for watching)$/.test(
    words(text),
  );
}

/** The student says they are lost. Treated as a question, never graded as an answer. */
export function isConfusion(text: string) {
  return /\b(?:i (?:do not|don't|didn't|dont) (?:get|understand|follow)|i'?m (?:confused|lost)|confus|what do you mean|not sure what|huh)\b/.test(
    words(text),
  );
}

const numberWord =
  'zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred';
/** A short tentative answer such as "Eighteen?" or "Is it 6?": an answer, even with a question mark. */
export function looksLikeAnswer(text: string) {
  const t = words(text);
  if (t.split(' ').length > 4) return false;
  return new RegExp('^(?:(?:is it|maybe|about|its|it\'s|i think) )?(?:\\d[\\d.,]*|(?:' + numberWord + ')\\b)').test(t);
}

/**
 * True when a transcript is Atlas's own voice coming back through the speakers: at least 3 words, nearly
 * all of them a continuous run of what Atlas was saying, and at most one new word. A student who reuses
 * Atlas's words in their own sentence ("there are eighteen tiles along the top edge") is not echo.
 */
export function isEcho(utterance: string, reference: string) {
  const said = words(utterance).split(' ').filter(Boolean);
  if (said.length < 3) return false;
  const ref = words(reference).split(' ').filter(Boolean);
  const known = new Set(ref);
  if (said.filter((w) => !known.has(w)).length > 1) return false;
  let best = 0;
  for (let i = 0; i < ref.length; i++)
    for (let j = 0; j < said.length; j++) {
      let n = 0;
      while (i + n < ref.length && j + n < said.length && ref[i + n] === said[j + n]) n++;
      best = Math.max(best, n);
    }
  return best / said.length >= 0.8;
}

/** Share of the student's words (3+ letters) that also appear in what Atlas was saying. High means echo. */
export function echoOverlap(utterance: string, reference: string) {
  const said = words(utterance)
    .split(' ')
    .filter((w) => w.length >= 3);
  if (said.length < 2) return 0;
  const heard = new Set(words(reference).split(' '));
  return said.filter((w) => heard.has(w)).length / said.length;
}

/** The part of a sentence the student heard, from the playback position. Word boundaries are estimated. */
export function heardPrefix(text: string, seconds: number, duration: number) {
  if (!(seconds > 0) || !(duration > 0)) return '';
  if (seconds >= duration) return text;
  const target = (seconds / duration) * text.length;
  let end = 0;
  for (const match of text.matchAll(/\S+\s*/g)) {
    const boundary = match.index + match[0].length;
    if (boundary > target) break;
    end = boundary;
  }
  return text.slice(0, end).trim();
}
