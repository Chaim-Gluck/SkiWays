import { createSellaStatusHandler } from '../../sellaStatusHandler.ts';

const status = createSellaStatusHandler();

export default function sellaStatus(context: { log: { error: (message: string) => void } }, request: { method: string }) {
  return status(request.method, message => context.log.error(message));
}
