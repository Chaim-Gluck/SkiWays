const KEY = 'skiwaze:voice-guidance';

export function loadVoiceGuidance(storage?: Pick<Storage, 'getItem'>): boolean | null {
  try {
    const saved = (storage ?? window.localStorage).getItem(KEY);
    return saved === null || saved === 'on';
  } catch (error) {
    console.warn('Could not read the voice guidance setting.', error);
    return null;
  }
}

export function saveVoiceGuidance(enabled: boolean, storage?: Pick<Storage, 'setItem'>): boolean {
  try {
    (storage ?? window.localStorage).setItem(KEY, enabled ? 'on' : 'off');
    return true;
  } catch (error) {
    console.warn('Could not save the voice guidance setting.', error);
    return false;
  }
}
