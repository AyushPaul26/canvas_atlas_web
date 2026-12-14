// Spoken numbers as digits, shared by every checker that reads a student's words.
const ONES =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const longestFirst = (words: string[]) => [...words].sort((a, b) => b.length - a.length).join('|');
const TENS_WORDS = `(?:${TENS.join('|')})(?:[\\s-]+(?:${longestFirst(ONES.slice(1, 10))}))?`;
const SPOKEN = new RegExp(
  `\\b(?:(?:a|one)[\\s-]+hundred(?:(?:[\\s-]+and)?[\\s-]+(?:${TENS_WORDS}|${longestFirst(ONES)}))?|${TENS_WORDS}|${longestFirst(ONES)})\\b`,
  'gi',
);
/** Spoken numbers up to 199 become digits: "forty-nine" → 49, "a hundred and twenty one" → 121. */
export function spokenNumbers(text: string) {
  return text.replace(SPOKEN, (match) => {
    let total = 0;
    for (const w of match.toLowerCase().split(/[\s-]+/)) {
      if (w === 'hundred') total = (total || 1) * 100;
      else if (w !== 'a' && w !== 'and') total += ONES.includes(w) ? ONES.indexOf(w) : (TENS.indexOf(w) + 2) * 10;
    }
    return String(total);
  });
}
