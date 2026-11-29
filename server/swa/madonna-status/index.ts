import { createMadonnaStatusHandler } from '../../madonnaStatusHandler.ts';

const status = createMadonnaStatusHandler();

export default function madonnaStatus(context: { log: { error: (message: string) => void } }, request: { method: string }) {
  return status(request.method, message => context.log.error(message));
}
