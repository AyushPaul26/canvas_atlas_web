import { aiRequest } from '../../../packages/protocol/src/classroom.ts';
import { studentWarning } from '../../../packages/protocol/src/student-safety.ts';
import { ClientError } from './repository.ts';

export function screenText(text: string) {
  const warning = studentWarning(text);
  if (warning) throw new ClientError(warning, 422, 'student-safety');
}

// Check before memory lookups, spending a lesson credit or opening a response stream.
export function classroomRequest(body: unknown) {
  const input = aiRequest.parse(body);
  screenText(input.prompt);
  if (input.command) {
    screenText(input.command.event.text);
    screenText(JSON.stringify(input.command));
  }
  screenText(input.context);
  return input;
}
