import { Capacitor, registerPlugin } from '@capacitor/core';

export const SAVED_GROUPS = ['speeds', 'preferences', 'closures', 'avoided', 'customMap', 'places'] as const;
export type SavedGroup = typeof SAVED_GROUPS[number];
export const SAVED_KEYS = {
  speeds: 'skiwaze.measuredSpeeds.v1',
  preferences: 'skiwaze.preferences.v1',
  language: 'skiwaze-language',
  theme: 'skiwaze-theme',
  voice: 'skiwaze:voice-guidance',
  places: 'skiwaze.savedPlaces.v1',
} as const;

export type SavedRecords = Record<string, string>;
type Changes = Record<string, string | null>;
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;

export function savedGroup(key: string): SavedGroup | undefined {
  if (key === SAVED_KEYS.speeds) return 'speeds';
  if (key === SAVED_KEYS.places) return 'places';
  if (Object.values(SAVED_KEYS).some(candidate => candidate === key)) return 'preferences';
  const match = /^skiwaze\.(closures|avoided|customNodes|customEdges)\.[a-z0-9]+(?:-[a-z0-9]+)*$/.exec(key);
  if (!match) return undefined;
  return match[1] === 'closures' ? 'closures' : match[1] === 'avoided' ? 'avoided' : 'customMap';
}

const android = Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('SkiWaysSavedData');
const AndroidStore = registerPlugin<{
  read(): Promise<{ json?: string }>;
  write(options: { json: string }): Promise<void>;
  exportFile(options: { json: string; filename: string }): Promise<{ saved: boolean }>;
  importFile(): Promise<{ json?: string }>;
}>('SkiWaysSavedData');

export const hasNativeSavedFilePicker = android;
export async function pickNativeSavedFile() {
  return (await AndroidStore.importFile()).json ?? null;
}

let native: SavedRecords | undefined;
let persistedNative: SavedRecords = {};
let writes = Promise.resolve();
const pendingByKey = new Map<string, Promise<void>>();
let applying = false;

export function browserRecords(storage: Storage): SavedRecords {
  const result: SavedRecords = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key || !savedGroup(key)) continue;
    const value = storage.getItem(key);
    if (value !== null) result[key] = value;
  }
  return result;
}

export async function migrateSavedRecords(storage: Storage, json: string | undefined, persist: (json: string) => Promise<void>) {
  let records: SavedRecords;
  if (json === undefined) {
    // An existing empty file is authoritative too: clearing data must not rerun migration.
    records = browserRecords(storage);
    await persist(JSON.stringify(records));
  } else {
    const saved: unknown = JSON.parse(json);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)
        || Object.entries(saved).some(([key, value]) => !savedGroup(key) || typeof value !== 'string')) {
      throw new Error('Invalid Android saved data');
    }
    records = Object.fromEntries(Object.entries(saved));
  }
  try {
    for (const key of Object.keys(browserRecords(storage))) storage.removeItem(key);
  } catch (error) {
    console.warn('Could not remove old WebView copies of migrated data.', error);
  }
  return records;
}

export async function initializeSavedStorage() {
  if (!android) return;
  const { json } = await AndroidStore.read();
  native = await migrateSavedRecords(window.localStorage, json, data => AndroidStore.write({ json: data }));
  persistedNative = native;
}

export function readSaved(key: string): string | null {
  return native ? native[key] ?? null : window.localStorage.getItem(key);
}

function withChanges(records: SavedRecords, changes: Changes): SavedRecords {
  const next = { ...records };
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete next[key];
    else next[key] = value;
  }
  return next;
}

function persistNative(changes: Changes): Promise<SavedRecords> {
  const result = writes.then(async () => {
    const next = withChanges(persistedNative, changes);
    await AndroidStore.write({ json: JSON.stringify(next) });
    persistedNative = next;
    return next;
  });
  // A failed snapshot must not prevent a subsequent write from being attempted.
  writes = result.then(() => {}, () => {});
  return result;
}

export function writeSaved(key: string, value: string): void | Promise<void> {
  if (!savedGroup(key)) throw new Error('Unrecognized saved data key');
  if (applying) return;
  if (!native) {
    window.localStorage.setItem(key, value);
    return;
  }
  if (native[key] === value) return pendingByKey.get(key);
  native = { ...native, [key]: value };
  const result = persistNative({ [key]: value }).then(() => {});
  pendingByKey.set(key, result);
  void result.then(() => {
    if (pendingByKey.get(key) === result) pendingByKey.delete(key);
  }, () => {
    if (pendingByKey.get(key) !== result) return;
    pendingByKey.delete(key);
    if (native) native = withChanges(native, { [key]: persistedNative[key] ?? null });
  });
  void result.catch(error => {
    console.error('Could not save changes on Android.', error);
    window.dispatchEvent(new Event('skiways:saved-data-error'));
  });
  return result;
}

export function savedSnapshot(): SavedRecords {
  return native ? { ...native } : browserRecords(window.localStorage);
}

export async function applySavedChanges(changes: Changes) {
  if (applying) throw new Error('Another saved data operation is in progress');
  if (Object.keys(changes).some(key => !savedGroup(key))) throw new Error('Unrecognized saved data key');
  applying = true;
  try {
    if (native) {
      native = await persistNative(changes);
    } else {
      applyBrowserSavedChanges(window.localStorage, changes);
    }
  } catch (error) {
    applying = false;
    throw error;
  }
  // Successful restore/clear reloads the app. Block stale in-memory effects until then.
}

export function applyBrowserSavedChanges(storage: Storage, changes: Changes) {
  const before = Object.keys(changes).map(key => [key, storage.getItem(key)] as const);
  const remove = () => { for (const [key] of before) storage.removeItem(key); };
  try {
    remove();
    for (const [key, value] of Object.entries(changes)) if (value !== null) storage.setItem(key, value);
  } catch (error) {
    remove();
    for (const [key, value] of before) if (value !== null) storage.setItem(key, value);
    throw error;
  }
}

export async function exportSavedFile(json: string): Promise<boolean> {
  const filename = `skiways-backup-${new Date().toISOString().slice(0, 10)}.json`;
  if (new TextEncoder().encode(json).length > MAX_BACKUP_BYTES) throw new Error('Backup is too large');
  if (android) return (await AndroidStore.exportFile({ json, filename })).saved;
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return true;
}
