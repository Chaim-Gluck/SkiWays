package com.skiways.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import java.io.IOException;
import java.util.Date;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArraySet;
import java.util.function.Consumer;
import org.json.JSONException;
import org.json.JSONObject;

public class ActiveNavigationService extends Service implements LocationListener {
    private static final String TAG = "SkiWaysNavigation";
    private static final String CHANNEL = "active-navigation";
    private static final String STOP = "com.skiways.app.STOP_NAVIGATION";
    private static final int NOTICE_ID = 24;
    private static final long SESSION_LIMIT_MS = 12 * 60 * 60 * 1000L;
    private static final Set<Consumer<JSObject>> observers = new CopyOnWriteArraySet<>();
    private static ActiveNavigationService running;
    private static JSONObject pending;
    private static JSObject snapshot = new JSObject().put("active", false);

    private final Handler handler = new Handler(Looper.getMainLooper());
    private JSONObject trip;
    private JSONObject vocabulary;
    private LockedRouteEngine navigator;
    private LocationManager locations;
    private PowerManager.WakeLock wakeLock;
    private TextToSpeech speech;
    private boolean speechReady;
    private boolean wantsVoice;
    private Voice voice;
    private String position = "null";
    private String reason = "waiting";
    private String pendingCue;
    private long pendingCueAt;
    private String pendingCueReason;
    private boolean blocked;
    private boolean arrived;
    private Long expiresAt;
    private long startedAt;
    private boolean acquiringAudio;
    private boolean preview;
    private long previewTickAt;
    private JSObject previewReading;
    private final Runnable finishPlayback = () -> stopSelf();
    private final Runnable heartbeat = new Runnable() {
        @Override public void run() {
            if (SystemClock.elapsedRealtime() - startedAt >= SESSION_LIMIT_MS) {
                stopSelf();
                return;
            }
            if (preview) {
                if (evaluatePreview(null, 0)) handler.postDelayed(this, 500);
            } else {
                evaluateFix();
                if (navigator != null && !arrived) handler.postDelayed(this, 1000);
            }
        }
    };

    static void startTrip(Context context, JSONObject next) {
        pending = next;
        try {
            ContextCompat.startForegroundService(context, new Intent(context, ActiveNavigationService.class));
        } catch (RuntimeException error) {
            pending = null;
            throw error;
        }
    }

    static void stopTrip(Context context, String id) {
        boolean matchesPending = pending != null && (id == null || id.equals(pending.optString("id")));
        if (matchesPending) pending = null;
        if (running != null && (id == null || (running.trip != null && id.equals(running.trip.optString("id"))))) {
            context.stopService(new Intent(context, ActiveNavigationService.class));
        }
    }

    static void observe(Consumer<JSObject> observer) { observers.add(observer); }
    static void unobserve(Consumer<JSObject> observer) { observers.remove(observer); }
    static JSObject snapshot() { return snapshot; }

    static void updateTrip(String id, boolean blocked, Long expiresAt, boolean voice, boolean retryVoice) {
        if (pending != null && id.equals(pending.optString("id"))) {
            try {
                pending.put("blocked", blocked);
                pending.put("expiresAt", expiresAt == null ? JSONObject.NULL : expiresAt);
                pending.put("voice", voice);
            } catch (JSONException error) {
                Log.e(TAG, "Could not update pending navigation", error);
            }
        }
        ActiveNavigationService current = running;
        if (current == null || current.trip == null || !id.equals(current.trip.optString("id"))) return;
        current.blocked = blocked;
        current.expiresAt = expiresAt;
        if (!voice && current.wantsVoice) current.cancelAudio();
        current.wantsVoice = voice;
        if (voice && (retryVoice || (current.preview && current.speech == null))) current.chooseVoice();
        if (!current.preview) current.evaluateFix();
        else if (blocked) {
            current.cancelAudio();
            current.evaluatePreview("pause", 0);
        }
    }

    static boolean controlPreview(String id, String command, double factor) {
        ActiveNavigationService current = running;
        if (current == null || !current.preview || !id.equals(current.trip.optString("id"))) return false;
        switch (command) {
            case "play":
            case "pause":
            case "reset":
            case "skip":
            case "pace":
                current.handler.removeCallbacks(current.heartbeat);
                if (!command.equals("pace") && !command.equals("play")) current.cancelAudio();
                if (current.evaluatePreview(command, factor)) current.handler.postDelayed(current.heartbeat, 500);
                return true;
            default:
                return false;
        }
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && STOP.equals(intent.getAction())) {
            pending = null;
            stopSelf();
            return START_NOT_STICKY;
        }
        JSONObject next = pending;
        pending = null;
        if (next == null) {
            if (trip == null) {
                // A start may have been cancelled before Android delivered its command. Still
                // satisfy the foreground-service start contract before stopping.
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) getSystemService(NotificationManager.class)
                        .createNotificationChannel(new NotificationChannel(CHANNEL, "SkiWays", NotificationManager.IMPORTANCE_LOW));
                    ServiceCompat.startForeground(this, NOTICE_ID, notification(),
                        Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0);
                } catch (RuntimeException error) {
                    Log.w(TAG, "Cancelled foreground start", error);
                } finally {
                    stopSelf();
                }
            }
            return START_NOT_STICKY;
        }
        tearDownRoute();
        WatchGuidanceService.clear(this);
        trip = next;
        preview = next.optJSONObject("preview") != null;
        previewReading = null;
        vocabulary = next.optJSONObject("text");
        blocked = next.optBoolean("blocked");
        expiresAt = next.isNull("expiresAt") ? null : next.optLong("expiresAt");
        wantsVoice = next.optBoolean("voice");
        position = "null";
        reason = "waiting";
        arrived = false;
        startedAt = SystemClock.elapsedRealtime();
        try {
            NotificationManager notifications = getSystemService(NotificationManager.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                notifications.createNotificationChannel(new NotificationChannel(
                    CHANNEL, text("nav.android.notificationTitle"), NotificationManager.IMPORTANCE_LOW
                ));
            }
            int type = preview ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION;
            ServiceCompat.startForeground(this, NOTICE_ID, notification(), Build.VERSION.SDK_INT >= 29 ? type : 0);
            running = this;
            navigator = new LockedRouteEngine(this, next.toString());
            if (!preview) {
                locations = getSystemService(LocationManager.class);
                locations.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, this, Looper.getMainLooper());
            }
            PowerManager power = getSystemService(PowerManager.class);
            wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SkiWays:ActiveNavigation");
            wakeLock.setReferenceCounted(false);
            wakeLock.acquire(SESSION_LIMIT_MS);
            if (wantsVoice) chooseVoice();
            if (preview) {
                previewTickAt = SystemClock.elapsedRealtime();
                if (evaluatePreview(null, 0)) handler.postDelayed(heartbeat, 500);
            } else {
                evaluateFix();
                handler.postDelayed(heartbeat, 1000);
            }
        } catch (IOException | RuntimeException error) {
            fail(error);
        }
        return START_NOT_STICKY;
    }

    @Override public void onLocationChanged(Location location) {
        if (preview) return;
        long ageMs = Math.max(0, (SystemClock.elapsedRealtimeNanos() - location.getElapsedRealtimeNanos()) / 1_000_000L);
        position = new JSObject()
            .put("lon", location.getLongitude())
            .put("lat", location.getLatitude())
            .put("accuracy", location.hasAccuracy() ? location.getAccuracy() : 0)
            .put("ts", System.currentTimeMillis() - ageMs)
            .put("heading", location.hasBearing() ? location.getBearing() : JSONObject.NULL)
            .put("speed", location.hasSpeed() ? location.getSpeed() : JSONObject.NULL)
            .toString();
        evaluateFix();
    }

    @Override public void onProviderDisabled(String provider) {
        if (preview) return;
        position = "null";
        evaluateFix();
    }

    @Override public void onProviderEnabled(String provider) {}

    @Override public void onStatusChanged(String provider, int status, Bundle extras) {}

    private void evaluateFix() {
        if (navigator == null || trip == null) return;
        try {
            JSObject reading = new JSObject(navigator.tick(position, System.currentTimeMillis(), blocked, expiresAt));
            String nextReason = reading.getString("reason", "waiting");
            String cue = reading.getString("utterance", "");
            reading.remove("utterance");
            if (!nextReason.equals(reason)) {
                reason = nextReason;
                if (!reason.equals("guiding")) cancelAudio();
                getSystemService(NotificationManager.class).notify(NOTICE_ID, notification());
            }
            publish(reading.put("active", true).put("id", trip.optString("id")).put("voiceStatus", voiceStatus()));
            if (!cue.isEmpty()) say(cue);
            if (reason.equals("arrived") && !arrived) {
                arrived = true;
                releaseLocation();
                // Allow the arrival utterance to finish before ending the service.
                handler.postDelayed(this::stopSelf, 8000);
            }
        } catch (JSONException | RuntimeException error) {
            fail(error);
        }
    }

    private boolean evaluatePreview(String command, double factor) {
        try {
            long tickAt = SystemClock.elapsedRealtime();
            long now = System.currentTimeMillis();
            boolean hold = blocked || (expiresAt != null && now >= expiresAt);
            if (hold) cancelAudio();
            long delta = acquiringAudio && tickAt - startedAt < 4000 ? 0 : tickAt - previewTickAt;
            JSObject reading = new JSObject(navigator.previewTick(delta, now, hold, wantsVoice && (voice != null || acquiringAudio), command, factor));
            previewTickAt = tickAt;
            String cue = reading.getString("utterance", "");
            reading.remove("utterance");
            if (!cue.isEmpty()) say(cue);
            previewReading = reading.put("active", true).put("id", trip.optString("id")).put("voiceStatus", voiceStatus());
            publish(previewReading);
            boolean playing = reading.optJSONObject("playback").optBoolean("playing");
            handler.removeCallbacks(finishPlayback);
            if (!playing) {
                // Skip from pause and arrival can leave one last line to speak.
                handler.postDelayed(finishPlayback, !cue.isEmpty() || (command == null && !hold) ? 8000 : 0);
            }
            return playing;
        } catch (JSONException | RuntimeException error) {
            fail(error);
            return false;
        }
    }

    private String voiceStatus() {
        return !wantsVoice ? "off" : voice != null ? "ready" : acquiringAudio ? "starting" : "retry";
    }

    private void chooseVoice() {
        if (speechReady) {
            voice = LocalSpeechVoices.select(speech, trip.optString("language"));
            return;
        }
        if (acquiringAudio) return;
        if (speech != null) speech.shutdown();
        final JSONObject startingTrip = trip;
        acquiringAudio = true;
        speech = new TextToSpeech(getApplicationContext(), status -> handler.post(() -> {
            if (trip != startingTrip || speech == null) return;
            acquiringAudio = false;
            speechReady = status == TextToSpeech.SUCCESS;
            if (speechReady) {
                speech.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
                voice = LocalSpeechVoices.select(speech, trip.optString("language"));
            }
            String cue = pendingCue;
            String cueReason = pendingCueReason;
            long cueAge = SystemClock.elapsedRealtime() - pendingCueAt;
            pendingCue = null;
            if (preview) {
                if (!blocked && voice != null && previewReading != null) {
                    if (trip.optJSONObject("preview").optJSONObject("progress").optDouble("s") == 0)
                        say(text("nav.android.previewIntro"));
                    if (cue != null && cueAge < 4000) say(cue);
                }
                if (previewReading != null) publish(previewReading.put("voiceStatus", voiceStatus()));
            } else {
                evaluateFix();
                if (cue != null && cueAge < 3000 && reason.equals(cueReason)) say(cue);
            }
        }));
    }

    private void say(String text) {
        if (!wantsVoice) return;
        if (acquiringAudio) {
            pendingCue = text;
            pendingCueAt = SystemClock.elapsedRealtime();
            pendingCueReason = reason;
            return;
        }
        if (voice != null && (speech.setVoice(voice) != TextToSpeech.SUCCESS
            || speech.speak(text, preview ? TextToSpeech.QUEUE_ADD : TextToSpeech.QUEUE_FLUSH, null, "skiways-navigation") != TextToSpeech.SUCCESS)) {
            voice = null;
            Log.w(TAG, "Navigation speech was rejected by the Android speech engine");
        }
    }

    private void cancelAudio() {
        pendingCue = null;
        if (speechReady) speech.stop();
    }

    private Notification notification() {
        Intent launch = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open = PendingIntent.getActivity(this, 0, launch, PendingIntent.FLAG_IMMUTABLE);
        Intent stop = new Intent(this, ActiveNavigationService.class).setAction(STOP);
        PendingIntent end = PendingIntent.getService(this, 1, stop, PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_menu_directions)
            .setContentTitle(text(preview ? "nav.android.previewTitle" : "nav.android.notificationTitle"))
            .setContentText(text(preview ? "nav.android.previewNotification" : "nav.android.notification." + reason))
            .setOngoing(true).setOnlyAlertOnce(true).setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setContentIntent(open).addAction(0, text(preview ? "nav.android.stopPreview" : "nav.android.stop"), end).build();
    }

    private String text(String key) {
        return vocabulary == null ? "SkiWays" : vocabulary.optString(key, "SkiWays");
    }

    private void publish(JSObject value) {
        long etaAtMs = value.optLong("etaAtMs", 0);
        value.remove("etaAtMs");
        if (etaAtMs > 0) {
            value.put("etaClock", android.text.format.DateFormat.getTimeFormat(this).format(new Date(etaAtMs)));
        }
        snapshot = value;
        if (running == this && trip != null) WatchGuidanceService.update(this, value, preview, trip.optString("language"));
        for (Consumer<JSObject> observer : observers) observer.accept(value);
    }

    private void fail(Exception error) {
        Log.e(TAG, "Active navigation stopped", error);
        publish(stoppedState().put("failed", true));
        stopSelf();
    }

    private JSObject stoppedState() {
        JSObject state = new JSObject().put("active", false).put("id", trip == null ? "" : trip.optString("id"));
        if (previewReading != null) {
            JSObject playback = previewReading.getJSObject("playback");
            if (playback != null) state.put("playback", playback.put("playing", false));
            state.put("position", previewReading.opt("position"));
            state.put("snap", previewReading.opt("snap"));
        }
        return state;
    }

    private void releaseLocation() {
        if (locations != null) {
            locations.removeUpdates(this);
            locations = null;
        }
    }

    private void tearDownRoute() {
        handler.removeCallbacksAndMessages(null);
        releaseLocation();
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
        cancelAudio();
        if (speech != null) speech.shutdown();
        speech = null;
        voice = null;
        speechReady = false;
        acquiringAudio = false;
        navigator = null;
    }

    @Override public void onDestroy() {
        tearDownRoute();
        if (snapshot.optBoolean("active")) publish(stoppedState());
        if (running == this) WatchGuidanceService.clear(this);
        trip = null;
        if (running == this) running = null;
        super.onDestroy();
    }
}
