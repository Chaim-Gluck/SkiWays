package com.skiways.app;

import android.content.Context;
import android.os.SystemClock;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.Tasks;
import com.google.android.gms.wearable.WearableListenerService;
import com.google.android.gms.wearable.CapabilityClient;
import com.google.android.gms.wearable.Node;
import com.google.android.gms.wearable.Wearable;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

public final class WatchGuidanceService extends WearableListenerService {
    private static final String PATH = "/skiways/guidance/v1";
    private static final String ALERT_PATH = "/skiways/turn-alert/v2";
    private static final String WATCH = "skiways_watch_turn_alerts_v2";
    private static final String TAG = "SkiWaysWatch";
    private static final byte[] IDLE = "{\"state\":\"idle\"}".getBytes(StandardCharsets.UTF_8);
    private static volatile Reading latest;
    private static final WatchAlertDispatch alerts = new WatchAlertDispatch();
    private static final WatchOngoingSignal ongoingSignal = new WatchOngoingSignal();

    private record Reading(byte[] payload, byte[] currentSession, byte[] expiredPayload, long expiresAt,
        long sessionExpiresAt, String alertKey) {}

    static void update(Context context, JSObject reading, boolean preview, String language) {
        if (!reading.optBoolean("active")) {
            clear(context);
            return;
        }
        String state = reading.optString("reason", "waiting");
        JSONObject playback = reading.optJSONObject("playback");
        boolean ongoing = !"arrived".equals(state) && (!preview || (playback != null && playback.optBoolean("playing")));
        JSObject payload = new JSObject().put("state", state).put("preview", preview).put("language", language)
            .put("ongoing", ongoing);
        JSONObject wrist = reading.optJSONObject("wrist");
        boolean guiding = "guiding".equals(state) && wrist != null && wrist.optLong("validForMs") > 0;
        if ("guiding".equals(state) && !guiding) payload.put("state", "waiting");
        byte[] expired = new JSObject().put("state", "waiting").put("preview", preview).put("language", language)
            .toString().getBytes(StandardCharsets.UTF_8);
        if (guiding) {
            payload.put("session", reading.optString("id"));
            payload.put("leg", wrist.optInt("atLeg"));
            payload.put("meters", wrist.optInt("meters"));
            payload.put("icon", wrist.optString("icon"));
            payload.put("pisteColor", wrist.optString("pisteColor"));
            payload.put("instruction", wrist.optString("instruction"));
            payload.put("actionLabel", wrist.optString("actionLabel"));
            payload.put("terrainLabel", wrist.optString("terrainLabel"));
            String eta = reading.optString("etaClock", "");
            if (!eta.isEmpty()) payload.put("etaClock", eta);
            payload.put("alert", wrist.optBoolean("alert"));
        }
        String alertKey = guiding && wrist.optBoolean("alert")
            ? reading.optString("id") + ":" + wrist.optInt("atLeg") : null;
        long now = SystemClock.elapsedRealtime();
        byte[] currentSession = new JSObject().put("state", "waiting").put("preview", preview).put("language", language)
            .put("ongoing", ongoing).toString().getBytes(StandardCharsets.UTF_8);
        latest = new Reading(payload.toString().getBytes(StandardCharsets.UTF_8), currentSession, expired,
            now + (guiding ? Math.min(3000, wrist.optLong("validForMs")) : 4500), now + 4500, alertKey);
        ongoingSignal.update(context.getApplicationContext(), ongoing);
        if (alertKey != null) notifyWatch(context.getApplicationContext(), alertKey);
    }

    private static void notifyWatch(Context context, String alertKey) {
        WatchAlertDispatch.Attempt attempt = alerts.begin(alertKey, SystemClock.elapsedRealtime());
        if (attempt == null) return;
        Tasks.withTimeout(Wearable.getCapabilityClient(context).getCapability(WATCH, CapabilityClient.FILTER_REACHABLE),
            1, TimeUnit.SECONDS)
            .addOnCompleteListener(result -> {
                if (!alerts.isPending(attempt)) return;
                Reading current = latest;
                if (current == null || !alertKey.equals(current.alertKey())
                    || current.expiresAt() <= SystemClock.elapsedRealtime()) {
                    alerts.finish(attempt, false);
                    return;
                }
                if (!result.isSuccessful()) {
                    Log.d(TAG, "Could not discover nearby watches", result.getException());
                    alerts.finish(attempt, false);
                    return;
                }
                Node watch = null;
                for (Node node : result.getResult().getNodes()) {
                    if (node.isNearby() && (watch == null || node.getId().compareTo(watch.getId()) < 0)) watch = node;
                }
                if (watch == null) {
                    alerts.finish(attempt, false);
                    return;
                }
                Tasks.withTimeout(Wearable.getMessageClient(context).sendRequest(watch.getId(), ALERT_PATH,
                    alertKey.getBytes(StandardCharsets.UTF_8)), 2500, TimeUnit.MILLISECONDS).addOnCompleteListener(reply -> {
                        boolean accepted = reply.isSuccessful() && WatchAlertDispatch.accepted(reply.getResult());
                        if (!accepted) Log.d(TAG, "Watch did not acknowledge turn alert", reply.getException());
                        alerts.finish(attempt, accepted);
                    });
            });
    }

    static void clear(Context context) {
        latest = null;
        alerts.clear();
        ongoingSignal.update(context.getApplicationContext(), false);
    }

    @Override public Task<byte[]> onRequest(String nodeId, String path, byte[] request) {
        if (!PATH.equals(path)) return null;
        Reading reading = latest;
        if (reading == null) return Tasks.forResult(IDLE);
        // Send the remaining lifetime, not a phone clock timestamp the watch cannot compare.
        long now = SystemClock.elapsedRealtime();
        long remaining = reading.expiresAt() - now;
        if (remaining <= 0) return Tasks.forResult(now < reading.sessionExpiresAt() ? reading.currentSession() : reading.expiredPayload());
        byte[] body = reading.payload();
        byte[] ttl = (",\"validMs\":" + remaining + "}").getBytes(StandardCharsets.UTF_8);
        byte[] reply = new byte[body.length - 1 + ttl.length];
        System.arraycopy(body, 0, reply, 0, body.length - 1);
        System.arraycopy(ttl, 0, reply, body.length - 1, ttl.length);
        return Tasks.forResult(reply);
    }
}
