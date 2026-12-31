import { useCallback, useEffect, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import type { TextRef } from '../types/domain';
import type { RoutePath } from '../routing/navigation';
import {
  chooseLocalVoice, isUsableVoiceSample, MAX_VOICE_FIX_AGE_MS, voiceCueAt, type VoiceSample,
} from '../routing/navigationVoice';
import { tr } from '../utils/text';
import { AndroidSpeech, isAndroidApp, type AndroidVoice } from '../native/android';

type VoiceChoice = SpeechSynthesisVoice | AndroidVoice;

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
  /** Something to say once, in a gap between directions. */
  announcement: { id: string; message: TextRef } | null = null,
) {
  const announced = useRef(new Set<string>());
  const [armed, setArmed] = useState<{ mode: typeof mode; language: string; voice: VoiceChoice } | null>(null);
  const active = !!path;
  const voice = active && preferred && armed?.mode === mode && armed.language === language ? armed.voice : null;
  const [ready, setReady] = useState(false);
  const [pageVisible, setPageVisible] = useState(() => document.visibilityState === 'visible');
  const [finishedJumps, setFinishedJumps] = useState(0);
  const speech = useRef<{ token: object; atLeg?: number; timer: number; previewJump: boolean } | null>(null);
  const activation = useRef(0);
  const lastCue = useRef(-1);
  const lastJump = useRef<VoiceSample['snap'] | null>(null);
  const pendingJump = useRef<VoiceSample | null>(null);
  const visibleSince = useRef(0);
  const invalidateActivation = useCallback(() => { activation.current++; }, []);

  const cancel = useCallback(() => {
    const pending = speech.current;
    if (!pending) return;
    speech.current = null;
    window.clearTimeout(pending.timer);
    if (isAndroidApp) void AndroidSpeech.stop().catch(error => console.warn('Android speech could not stop', error));
    else speechEngine()?.cancel();
  }, []);

  const disable = useCallback(() => {
    invalidateActivation();
    pendingJump.current = null;
    cancel();
    setReady(false);
    setArmed(null);
  }, [cancel, invalidateActivation]);

  const speak = useCallback((text: string, selected: VoiceChoice, atLeg?: number, previewJump = false) => {
    const native = 'id' in selected;
    const engine = native ? undefined : speechEngine();
    if (!native && !engine) {
      disable();
      notify(t('nav.voice.unavailable'), 'warning');
      return;
    }
    cancel();
    const token = {};
    const fail = () => {
      if (speech.current?.token !== token) return;
      disable();
      notify(t('nav.voice.failed'), 'warning');
    };
    const markSpoken = () => {
      if (atLeg !== undefined) lastCue.current = Math.max(lastCue.current, atLeg);
    };
    const complete = () => {
      const pending = speech.current;
      if (pending?.token !== token) return;
      window.clearTimeout(pending.timer);
      speech.current = null;
      markSpoken();
      if (atLeg === undefined) setReady(true);
      // Playback may have reached the endpoint and stopped while the requested cue was speaking.
      else if (previewJump) setFinishedJumps((count) => count + 1);
    };
    const timeout = native ? 15_000 : atLeg === undefined ? 6_000 : 3_000;
    speech.current = { token, atLeg, previewJump, timer: window.setTimeout(fail, timeout) };
    if ('id' in selected) {
      void AndroidSpeech.speak({ voice: selected.id, text }).then(complete, fail);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = selected;
    utterance.lang = selected.lang;
    utterance.onstart = () => {
      const pending = speech.current;
      if (pending?.token !== token) return;
      markSpoken();
      window.clearTimeout(pending.timer);
      pending.timer = window.setTimeout(fail, 15_000);
    };
    utterance.onend = complete;
    utterance.onerror = fail;
    try {
      engine?.speak(utterance);
    } catch {
      fail();
    }
  }, [cancel, disable, notify, t]);

  const confirm = useCallback((targetMode: typeof mode, selected: VoiceChoice) => {
    speak(t(targetMode === 'preview' ? 'nav.voice.confirmPreview' : 'nav.voice.confirm'), selected);
  }, [speak, t]);

  const activate = (targetMode = mode) => {
    disable();
    if (isAndroidApp) {
      const request = activation.current;
      void AndroidSpeech.selectVoice({ language }).then(selected => {
        if (activation.current !== request || document.visibilityState !== 'visible') return;
        setArmed({ mode: targetMode, language, voice: selected });
        confirm(targetMode, selected);
      }, error => {
        if (activation.current !== request) return;
        console.warn('Android voice selection failed', error);
        notify(t('nav.voice.noLocalVoice'), 'warning');
      });
      return;
    }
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
      invalidateActivation();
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
      invalidateActivation();
      cancel();
    };
  }, [cancel, invalidateActivation]);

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
    const cue = voiceCueAt(sample, Math.max(lastCue.current, speech.current?.atLeg ?? -1),
      mode === 'preview' ? 'preview-progress' : 'progress');
    if (cue) {
      speak(tr(t, cue.message), voice, cue.atLeg);
    } else if (announcement && !speech.current && !announced.current.has(announcement.id)) {
      announced.current.add(announcement.id);
      speak(tr(t, announcement.message), voice);
    }
    const untilStale = sample.position.ts + MAX_VOICE_FIX_AGE_MS - now;
    const timer = window.setTimeout(cancel, untilStale);
    return () => window.clearTimeout(timer);
  }, [path, sample, mode, voice, ready, pageVisible, finishedJumps, cancel, confirm, speak, t, announcement]);

  const status: NavigationVoiceStatus = !preferred ? 'off' : !voice ? 'retry' : ready ? 'ready' : 'starting';
  return { status, activate, disable, restartPreview };
}
