// A quiz game's form, repaired before it is checked: a model writes the answer as its text or letter, wraps the game in
// one more object, adds a field, or leaves one round unusable. A round that cannot be repaired is dropped, and a game
// with too few good rounds is refused. What the rounds teach is never changed.
import { mistakeId } from '../../../../packages/protocol/src/mistakes.ts';
import { WORLDS } from '../../../../packages/protocol/src/game.ts';

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number) => {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : typeof v === 'number' ? String(v) : '';
  return s ? (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s) : undefined;
};
/** One emoji (or none): a word in its place would not fit the card. */
const emoji = (v: unknown) => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s && s.length <= 16 && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(s) && !/[\p{L}]/u.test(s)
    ? s
    : undefined;
};
/** The belief itself: "Students think that plants eat soil" is said to the student as "Plants eat soil". */
const belief = (v: unknown) => {
  const s = text(v, 240)?.replace(/^(?:the |some |many |a )?students? (?:often |may |might )?(?:thinks?|believes?|assumes?)(?: that)? /i, '');
  return s && s[0].toUpperCase() + s.slice(1);
};
const some = (o: Json) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
/** Fewer than this is not a game. */
const LEAST = 3;

export function tidyGame(raw: unknown): unknown {
  if (isObject(raw) && !Array.isArray(raw.rounds)) raw = [raw.game, raw.quiz].find(isObject) ?? raw;
  if (!isObject(raw)) return raw;
  const rounds: Json[] = [];
  for (const r of Array.isArray(raw.rounds) ? raw.rounds.filter(isObject) : []) {
    const question = text(r.question, 240),
      why = text(r.why, 240),
      concept = text(r.concept, 120) ?? text(raw.title, 120);
    if (!question || !why || rounds.length === 8) continue;
    const target = mistakeId.safeParse(r.target).data;
    const both = { concept, question, why, target };
    if (r.kind === 'order' || (Array.isArray(r.items) && !Array.isArray(r.options))) {
      const items = (Array.isArray(r.items) ? r.items : [])
        .map((i) => (isObject(i) ? some({ text: text(i.text, 90), icon: emoji(i.icon) }) : some({ text: text(i, 90) })))
        .filter((i) => i.text);
      if (items.length < 3 || items.length > 5 || new Set(items.map((i) => i.text)).size < items.length) continue;
      rounds.push(some({ kind: 'order', ...both, items, belief: belief(r.belief) }));
      continue;
    }
    const given = (Array.isArray(r.options) ? r.options : [])
      .map((o): Json => (isObject(o) ? o : { text: o }))
      .filter((o) => text(o.text, 90));
    const named = typeof r.answer === 'string' ? r.answer.trim().toLowerCase() : '';
    const answer =
      typeof r.answer === 'number'
        ? r.answer
        : /^[a-d]$/.test(named)
          ? named.charCodeAt(0) - 97
          : /^\d$/.test(named)
            ? Number(named)
            : given.findIndex((o) => text(o.text, 90)!.toLowerCase() === named);
    if (given.length < 2 || given.length > 4 || !Number.isInteger(answer) || answer < 0 || answer >= given.length)
      continue;
    const options = given.map((o, i) =>
      some({
        text: text(o.text, 90),
        icon: emoji(o.icon),
        happens: text(o.happens, 240),
        belief: i === answer ? undefined : belief(o.belief),
      }),
    );
    if (new Set(options.map((o) => o.text)).size < options.length) continue;
    rounds.push(some({ kind: 'choose', ...both, options, answer }));
  }
  if (rounds.length < LEAST) return { rounds: [] };
  const title = text(raw.title, 120) ?? 'Quiz game';
  // Never truncate a statement as that could change its truth value.
  const flash = (Array.isArray(raw.flash) ? raw.flash.filter(isObject) : []).flatMap((card) => {
    const line = card.text ?? card.statement;
    const say = typeof line === 'string' ? line.trim() : '';
    const fact = [card.fact, card.true, card.isTrue].find((value) => typeof value === 'boolean');
    return say && say.length <= 140 && fact !== undefined ? [{ text: say, fact }] : [];
  });
  return some({
    title,
    world: (WORLDS as readonly unknown[]).includes(raw.world) ? raw.world : 'quest',
    hero: emoji(raw.hero),
    prize: emoji(raw.prize),
    mission: text(raw.mission, 240) ?? 'Answer well to reach the end.',
    win: text(raw.win, 240) ?? 'You made it!',
    rounds,
    flash: flash.length ? flash.slice(0, 10) : undefined,
  });
}
