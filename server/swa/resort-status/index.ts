import { liveReportOff } from '../../appConfigHandler.ts';
import { createListedStatusHandler } from '../../listedStatusHandler.ts';

const status = createListedStatusHandler();

export default async function resortStatus(
  context: { log: { error: (message: string) => void } }, request: { method: string; params?: { resort?: string } },
) {
  return liveReportOff(request.params?.resort) ?? status(request.params?.resort, request.method, message => context.log.error(message));
}
