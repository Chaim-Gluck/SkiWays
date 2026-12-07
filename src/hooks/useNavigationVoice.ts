import { useCallback, useEffect, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import type { RoutePath } from '../routing/navigation';
import {
  chooseLocalVoice, isUsableVoiceSample, MAX_VOICE_FIX_AGE_MS, voiceCueAt, type VoiceSample,
} from '../routing/navigationVoice';
import { tr } from '../utils/text';

function speechEngine() {
  return typeof window.SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : undefined;
}

export function useNavigationVoice(
  path: RoutePath | null,
  sample: VoiceSample | null,
  mode: 'live' | 'preview',
  preferred: boolean,
  language: string,
  t: TFunction,
  notify: (text: string, severity: 'warning') => void,
) {
  const [armed, setArmed] = useState<{ mode: typeof mode; language: string; voice: SpeechSynthesisVoice } | null>(null);
  const active = !!path;
  const voice = active && preferred && armed?.mode === mode && armed.language === language ? armed.voice : null;
  const [ready, setReady] = useState(false);
  const [finishedJumps, setFinishedJumps] = useState(0);
  const speech = useRef<{ utterance: SpeechSynthesisUtterance; atLeg?: number; timer: number; previewJump: boolean } | null>(null);
  const lastCue = useRef(-1);
  const lastJump = useRef<VoiceSample['snap'] | null>(null);
  const pendingJump = useRef<VoiceSample | null>(null);
  const visibleSince = useRef(0);

  const cancel = useCallback(() => {
    const pending = speech.current;
    if (!pending) return;
    speech.current = null;
    window.clearTimeout(pending.timer);
    speechEngine()?.cancel();
  }, []);

  const disable = useCallback(() => {
    pendingJump.current = null;
    cancel();
    setReady(false);
    setArmed(null);
  }, [cancel]);

  const speak = useCallback((text: string, selected: SpeechSynthesisVoice, atLeg?: number, previewJump = false) => {
    const engine = speechEngine();
    if (!engine) {
      disable();
      notify(t('nav.voice.unavailable'), 'warning');
      return;
    }
    cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = selected;
    utterance.lang = selected.lang;
    const fail = () => {
      if (speech.current?.utterance !== utterance) return;
      disable();
      notify(t('nav.voice.failed'), 'warning');
    };
    utterance.onstart = () => {
      const pending = speech.current;
      if (pending?.utterance === utterance && atLeg !== undefined) window.clearTimeout(pending.timer);
    };
    utterance.onend = () => {
      const pending = speech.current;
      if (pending?.utterance !== utterance) return;
      window.clearTimeout(pending.timer);
      speech.current = null;
      if (atLeg === undefined) setReady(true);
      // Playback may have reached the endpoint and stopped while the requested cue was speaking.
      else if (previewJump) setFinishedJumps((count) => count + 1);
    };
    utterance.onerror = fail;
    speech.current = { utterance, atLeg, previewJump, timer: window.setTimeout(fail, atLeg === undefined ? 6_000 : 3_000) };
    try {
      engine.speak(utterance);
    } catch {
      fail();
    }
  }, [cancel, disable, notify, t]);

  const activate = (targetMode = mode) => {
    disable();
    const engine = speechEngine();
    const selected = engine && chooseLocalVoice(engine.getVoices(), language);
    if (!selected) {
      notify(t(engine ? 'nav.voice.noLocalVoice' : 'nav.voice.unavailable'), 'warning');
      return;
    }
    setArmed({ mode: targetMode, language, voice: selected });
    // Start synthesis in the user gesture, before the next navigation render.
    speak(t(targetMode === 'preview' ? 'nav.voice.confirmPreview' : 'nav.voice.confirm'), selected);
  };

  const restartPreview = () => {
    if (mode !== 'preview') return;
    lastCue.current = -1;
    pendingJump.current = null;
    if (speech.current?.atLeg !== undefined) cancel();
  };

  useEffect(() => {
    if (!active) return;
    speechEngine()?.getVoices(); // Some browsers populate the list asynchronously after first access.
    const onPageHide = () => {
      visibleSince.current = Date.now();
      pendingJump.current = null;
      if (speech.current && speech.current.atLeg === undefined) disable();
      else cancel();
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') onPageHide();
      else visibleSince.current = Date.now();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      cancel();
    };
  }, [active, cancel, disable]);

  useEffect(() => {
    if (armed && !voice) disable();
  }, [armed, voice, disable]);
  useEffect(() => {
    lastCue.current = -1;
    pendingJump.current = null;
    // Keep the opt-in on reroute, but never finish an instruction for the replaced path.
    if (speech.current?.atLeg !== undefined) cancel();
  }, [path, mode, cancel]);

  useEffect(() => {
    if (!voice) return;
    const now = Date.now();
    if (!sample || document.visibilityState !== 'visible') {
      pendingJump.current = null;
      if (ready) cancel();
      return;
    }
    if (!isUsableVoiceSample(sample, now, visibleSince.current)) {
      if (ready && !speech.current?.previewJump) cancel();
      return;
    }
    if (mode === 'preview' && sample.previewJump && sample.snap !== lastJump.current) {
      lastJump.current = sample.snap;
      pendingJump.current = sample;
    }
    if (!ready) return;
    const jump = pendingJump.current;
    pendingJump.current = null;
    if (jump && isUsableVoiceSample(jump, now, visibleSince.current)) {
      const cue = voiceCueAt(jump, lastCue.current, 'preview-jump');
      if (cue) {
        lastCue.current = Math.max(lastCue.current, cue.atLeg);
        speak(tr(t, cue.message), voice, cue.atLeg, true);
        return;
      }
    }
    // An explicitly requested Preview prompt can finish even if playback passes its turn.
    if (sample.previewJump || speech.current?.previewJump) return;
    const playing = speech.current?.atLeg;
    if (playing !== undefined && playing !== Infinity
      && (sample.snap.leg > playing || (playing > 0 && sample.snap.leg === playing))) cancel();
    const cue = voiceCueAt(sample, lastCue.current);
    if (cue) {
      lastCue.current = cue.atLeg;
      speak(tr(t, cue.message), voice, cue.atLeg);
    }
    const untilStale = sample.position.ts + MAX_VOICE_FIX_AGE_MS - now;
    const timer = window.setTimeout(cancel, untilStale);
    return () => window.clearTimeout(timer);
  }, [path, sample, mode, voice, ready, finishedJumps, cancel, speak, t]);

  return { enabled: !!voice, activate, disable, restartPreview };
}
