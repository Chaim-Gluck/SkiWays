const KEY = 'skiwaze:voice-guidance';

export function loadVoiceGuidance(storage?: Pick<Storage, 'getItem'>): boolean {
  try {
    return (storage ?? window.localStorage).getItem(KEY) === 'on';
  } catch (error) {
    console.warn('Could not read the voice guidance setting.', error);
    return false;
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
