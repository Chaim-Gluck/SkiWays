package com.skiways.app;

import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Set;

@CapacitorPlugin(name = "SkiWaysSpeech")
public class SkiWaysSpeechPlugin extends Plugin {
    private TextToSpeech engine;
    private boolean ready;
    private boolean failed;
    private final ArrayList<PluginCall> awaitingVoices = new ArrayList<>();
    private PluginCall speaking;
    private String utteranceId;
    private long sequence;

    @PluginMethod
    public void selectVoice(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (ready || failed) {
                resolveVoice(call);
                return;
            }
            awaitingVoices.add(call);
            if (engine == null) {
                engine = new TextToSpeech(getContext(), status -> getActivity().runOnUiThread(() -> initSpeech(status)));
            }
        });
    }

    private void initSpeech(int status) {
        ready = status == TextToSpeech.SUCCESS && engine != null;
        failed = !ready;
        if (ready) {
            engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) {}
                @Override public void onDone(String id) { finish(id, true); }
                @Override public void onError(String id) { finish(id, false); }
                @Override public void onStop(String id, boolean interrupted) { finish(id, false); }
            });
        }
        for (PluginCall call : awaitingVoices) resolveVoice(call);
        awaitingVoices.clear();
    }

    private void resolveVoice(PluginCall call) {
        if (!ready) {
            call.reject("Android speech engine unavailable");
            return;
        }
        String language = call.getString("language", "");
        Voice selected = LocalSpeechVoices.select(engine, language);
        if (selected == null) {
            call.reject("No matching on-device voice");
            return;
        }
        JSObject result = new JSObject();
        result.put("id", selected.getName());
        result.put("lang", selected.getLocale().toLanguageTag());
        call.resolve(result);
    }

    @PluginMethod
    public void speak(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String text = call.getString("text", "");
            String requested = call.getString("voice", "");
            Voice voice = null;
            Set<Voice> voices = ready ? engine.getVoices() : null;
            if (voices != null) for (Voice candidate : voices) {
                if (requested.equals(candidate.getName()) && LocalSpeechVoices.available(candidate)) {
                    voice = candidate;
                    break;
                }
            }
            if (voice == null || text.isEmpty() || engine.setVoice(voice) != TextToSpeech.SUCCESS) {
                call.reject("Could not select the on-device voice");
                return;
            }
            cancelSpeech();
            speaking = call;
            utteranceId = "skiways-" + ++sequence;
            if (engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, utteranceId) != TextToSpeech.SUCCESS) {
                complete(false);
            }
        });
    }

    private void finish(String id, boolean success) {
        getActivity().runOnUiThread(() -> {
            if (id.equals(utteranceId)) complete(success);
        });
    }

    private void complete(boolean success) {
        PluginCall call = speaking;
        speaking = null;
        utteranceId = null;
        if (call != null) {
            if (success) call.resolve();
            else call.reject("Speech stopped");
        }
    }

    private void cancelSpeech() {
        complete(false);
        if (ready) engine.stop();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            cancelSpeech();
            call.resolve();
        });
    }

    @Override protected void handleOnPause() {
        getActivity().runOnUiThread(this::cancelSpeech);
    }

    @Override protected void handleOnDestroy() {
        getActivity().runOnUiThread(() -> {
            cancelSpeech();
            for (PluginCall call : awaitingVoices) call.reject("Speech engine closed");
            awaitingVoices.clear();
            if (engine != null) engine.shutdown();
            engine = null;
            ready = false;
        });
    }
}
