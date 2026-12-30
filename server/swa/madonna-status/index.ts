import { liveReportOff } from '../../appConfigHandler.ts';
import { createMadonnaStatusHandler } from '../../madonnaStatusHandler.ts';

const status = createMadonnaStatusHandler();

export default async function madonnaStatus(context: { log: { error: (message: string) => void } }, request: { method: string }) {
  return liveReportOff('madonna-di-campiglio') ?? status(request.method, message => context.log.error(message));
}
