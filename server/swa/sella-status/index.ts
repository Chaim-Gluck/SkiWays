import { liveReportOff } from '../../appConfigHandler.ts';
import { createSellaStatusHandler } from '../../sellaStatusHandler.ts';

const status = createSellaStatusHandler();

export default async function sellaStatus(context: { log: { error: (message: string) => void } }, request: { method: string }) {
  return liveReportOff('sella-ronda') ?? status(request.method, message => context.log.error(message));
}
