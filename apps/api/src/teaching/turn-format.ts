// The teaching turn as a strict structured-output schema for the Responses API (`text.format`), made from the same Zod
// schema the classroom validates with, so the two cannot drift apart. The capability probe of 14 December found strict
// json_schema output both supported on the plan and faster than JSON in plain text.
// Strict mode needs every property listed as required (optional ones become nullable), no extra properties, and only
// the basic keywords; the classroom's own check still enforces every limit afterwards (nulls are dropped first).
import { z } from 'zod';
import { responseSchema } from '../../../../packages/protocol/src/live-classroom.ts';

type Node = Record<string, unknown>;
const KEEP = new Set(['type', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'anyOf', 'description']);

function strict(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strict);
  if (!node || typeof node !== 'object') return node;
  const n = node as Node;
  // A tuple ([x, y]) becomes an array of its item type; its length is checked afterwards.
  if (Array.isArray(n.prefixItems)) return strict({ type: 'array', items: (n.prefixItems as unknown[])[0] });
  if ('const' in n) return { type: typeof n.const, enum: [n.const] };
  const out: Node = {};
  for (const [key, value] of Object.entries(n)) if (KEEP.has(key)) out[key] = value;
  if (out.anyOf) out.anyOf = (out.anyOf as unknown[]).map(strict);
  if (out.items) out.items = strict(out.items);
  if (out.type === 'object' || out.properties) {
    const properties = (out.properties ?? {}) as Node;
    const required = new Set((out.required as string[] | undefined) ?? []);
    out.type = 'object';
    out.properties = Object.fromEntries(
      Object.entries(properties).map(([key, value]) => {
        const inner = strict(value) as Node;
        const nullable =
          required.has(key) || (Array.isArray(inner.anyOf) && inner.anyOf.some((a) => (a as Node).type === 'null'));
        return [key, nullable ? inner : { anyOf: [inner, { type: 'null' }] }];
      }),
    );
    out.required = Object.keys(properties);
    out.additionalProperties = false;
  }
  return out;
}

let made: Node | undefined;
/** The strict JSON schema of one teaching turn, scene included. */
export function turnSchema(): Node {
  made ??= strict(z.toJSONSchema(responseSchema, { io: 'input', unrepresentable: 'any' })) as Node;
  return made;
}
/** The `text.format` of a teaching turn request. */
export const turnFormat = () => ({ type: 'json_schema', name: 'teaching_turn', strict: true, schema: turnSchema() });
