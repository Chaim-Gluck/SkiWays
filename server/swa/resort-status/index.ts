import { createListedStatusHandler } from '../../listedStatusHandler.ts';

const status = createListedStatusHandler();

export default function resortStatus(
  context: { log: { error: (message: string) => void } }, request: { method: string; params?: { resort?: string } },
) {
  return status(request.params?.resort, request.method, message => context.log.error(message));
}
