import { PassThrough } from 'node:stream';
import type { FastifyRequest, FastifyReply } from 'fastify';
import { ClientError } from '../repository.ts';

export type Phase = 'thinking' | 'composing' | 'checking';
export type Report = (phase: Phase) => void;

// Only lifecycle signals cross the socket. Never forward model tokens, upstream
// progress payloads or an unfinished drawing. The last event is the committed turn.
export function deliver(
  req: FastifyRequest,
  reply: FastifyReply,
  turn: boolean,
  run: (report?: Report) => Promise<unknown>,
) {
  if (!turn || req.headers.accept !== 'application/x-ndjson') return run();
  const stream = new PassThrough();
  const emit = (value: unknown) => {
    if (!stream.destroyed && !stream.writableEnded) stream.write(JSON.stringify(value) + '\n');
  };
  reply.type('application/x-ndjson').header('X-Accel-Buffering', 'no').header('Cache-Control', 'no-store');
  void reply.send(stream);
  void run((phase) => emit({ phase }))
    .then((result) => emit({ result }))
    .catch((error: unknown) => {
      const fault =
        error instanceof ClientError
          ? error
          : new ClientError('The teacher was interrupted. Your work is still here.', 502);
      emit({ error: { message: fault.message, status: fault.status, ...(fault.code ? { code: fault.code } : {}) } });
    })
    .finally(() => stream.end());
  return reply;
}
