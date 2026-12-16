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

export type NavigationVoiceStatus = 'off' | 'starting' | 'ready' | 'retry';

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
  const [pageVisible, setPageVisible] = useState(() => document.visibilityState === 'visible');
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
    const markSpoken = () => {
      if (atLeg !== undefined) lastCue.current = Math.max(lastCue.current, atLeg);
    };
    utterance.onstart = () => {
      const pending = speech.current;
      if (pending?.utterance !== utterance) return;
      markSpoken();
      window.clearTimeout(pending.timer);
      pending.timer = window.setTimeout(fail, 15_000);
    };
    utterance.onend = () => {
      const pending = speech.current;
      if (pending?.utterance !== utterance) return;
      window.clearTimeout(pending.timer);
      speech.current = null;
      markSpoken();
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

  const confirm = useCallback((targetMode: typeof mode, selected: SpeechSynthesisVoice) => {
    speak(t(targetMode === 'preview' ? 'nav.voice.confirmPreview' : 'nav.voice.confirm'), selected);
  }, [speak, t]);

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
    confirm(targetMode, selected);
  };

  const restartPreview = () => {
    if (mode !== 'preview') return;
    lastCue.current = -1;
    pendingJump.current = null;
    if (speech.current?.atLeg !== undefined) cancel();
  };

  useEffect(() => {
    speechEngine()?.getVoices(); // Some browsers populate the list asynchronously after first access.
    const onPageHide = () => {
      visibleSince.current = Date.now();
      pendingJump.current = null;
      cancel();
      setPageVisible(false);
    };
    const onPageShow = () => {
      if (document.visibilityState !== 'visible') return;
      visibleSince.current = Date.now();
      setPageVisible(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onPageShow();
      else onPageHide();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      cancel();
    };
  }, [cancel]);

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
    if (!pageVisible || document.visibilityState !== 'visible') return;
    // A hidden page cancels playback, not the saved choice or the attempt to start it.
    if (!ready && !speech.current) confirm(mode, voice);
    if (!sample) {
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
        speak(tr(t, cue.message), voice, cue.atLeg, true);
        return;
      }
    }
    // An explicitly requested Preview prompt can finish even if playback passes its turn.
    if (sample.previewJump || speech.current?.previewJump) return;
    const playing = speech.current?.atLeg;
    if (playing !== undefined && playing !== Infinity
      && (sample.snap.leg > playing || (playing > 0 && sample.snap.leg === playing))) cancel();
    // Reserve a queued cue until the browser actually starts it; a canceled queue must not count.
    const cue = voiceCueAt(sample, Math.max(lastCue.current, speech.current?.atLeg ?? -1));
    if (cue) {
      speak(tr(t, cue.message), voice, cue.atLeg);
    }
    const untilStale = sample.position.ts + MAX_VOICE_FIX_AGE_MS - now;
    const timer = window.setTimeout(cancel, untilStale);
    return () => window.clearTimeout(timer);
  }, [path, sample, mode, voice, ready, pageVisible, finishedJumps, cancel, confirm, speak, t]);

  const status: NavigationVoiceStatus = !preferred ? 'off' : !voice ? 'retry' : ready ? 'ready' : 'starting';
  return { status, activate, disable, restartPreview };
}
