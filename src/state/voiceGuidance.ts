import { readSaved, SAVED_KEYS, writeSaved } from './savedStorage';

const KEY = SAVED_KEYS.voice;

export function loadVoiceGuidance(storage?: Pick<Storage, 'getItem'>): boolean | null {
  try {
    const saved = storage ? storage.getItem(KEY) : readSaved(KEY);
    return saved === null || saved === 'on';
  } catch (error) {
    console.warn('Could not read the voice guidance setting.', error);
    return null;
  }
}

export function saveVoiceGuidance(enabled: boolean, storage?: Pick<Storage, 'setItem'>): boolean {
  try {
    if (storage) storage.setItem(KEY, enabled ? 'on' : 'off');
    else writeSaved(KEY, enabled ? 'on' : 'off');
    return true;
  } catch (error) {
    console.warn('Could not save the voice guidance setting.', error);
    return false;
  }
}
