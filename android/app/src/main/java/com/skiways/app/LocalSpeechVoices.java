package com.skiways.app;

import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import java.util.Set;

final class LocalSpeechVoices {
    private LocalSpeechVoices() {}

    static boolean available(Voice voice) {
        return !voice.isNetworkConnectionRequired()
            && !voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED);
    }

    static Voice select(TextToSpeech engine, String language) {
        Set<Voice> voices = engine.getVoices();
        if (voices == null) return null;
        Voice selected = null;
        for (Voice voice : voices) {
            String code = voice.getLocale().getLanguage();
            if (!available(voice) || !(language.equals(code) || (language.equals("he") && code.equals("iw")))) continue;
            if (selected == null || voice.getQuality() > selected.getQuality()) selected = voice;
        }
        return selected;
    }
}
