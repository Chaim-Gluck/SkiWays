import { appConfig } from '../../appConfigHandler.ts';

export default async function config(_context: unknown, request: { method: string }) {
  return appConfig(request.method);
}
