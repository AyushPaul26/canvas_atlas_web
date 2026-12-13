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
