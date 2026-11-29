import { createMadonnaStatusHandler } from '../../madonnaStatusHandler.ts';

const status = createMadonnaStatusHandler({
  enabled: () => process.env.MADONNA_STATUS_ENABLED === 'true',
});

export default function madonnaStatus(context: { log: { error: (message: string) => void } }, request: { method: string }) {
  return status(request.method, message => context.log.error(message));
}
