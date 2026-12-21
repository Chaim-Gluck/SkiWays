package com.skiways.wear;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.Tasks;
import com.google.android.gms.wearable.Wearable;
import com.google.android.gms.wearable.WearableListenerService;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;
import org.json.JSONException;

public final class TurnAlertService extends WearableListenerService {
    static final String CHANNEL = "skiways_turns";
    private static final String PATH = "/skiways/turn-alert/v2";
    private static final int NOTICE = 1;
    private static final String TAG = "SkiWaysWear";
    private static final byte[] ACCEPTED = {1};
    private static final byte[] NOT_POSTED = {0};
    private static String lastAlert;
    private static boolean guidanceVisible;

    static void setGuidanceVisible(boolean visible) {
        guidanceVisible = visible;
    }

    static void onVisibleReading(Context context, WatchReading reading) {
        if (guidanceVisible) vibrateVisibleTurn(context, reading);
    }

    private static boolean vibrateVisibleTurn(Context context, WatchReading reading) {
        String key = reading.alertKey();
        if (!reading.canAlert(key)) return false;
        if (key.equals(lastAlert)) return true;
        if (!context.getSystemService(PowerManager.class).isInteractive()) return false;
        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        NotificationChannel channel = notifications.getNotificationChannel(CHANNEL);
        if (channel == null || !channel.shouldVibrate()
            || channel.getImportance() < NotificationManager.IMPORTANCE_DEFAULT) return false;
        int filter = notifications.getCurrentInterruptionFilter();
        if (filter != NotificationManager.INTERRUPTION_FILTER_ALL
            && filter != NotificationManager.INTERRUPTION_FILTER_UNKNOWN) return false;
        Vibrator vibrator = context.getSystemService(Vibrator.class);
        if (vibrator == null || !vibrator.hasVibrator()) return false;
        VibrationEffect pulse = VibrationEffect.createWaveform(new long[] {0, 130, 85, 130}, -1);
        if (Build.VERSION.SDK_INT >= 33) {
            vibrator.vibrate(pulse, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_NOTIFICATION));
        } else {
            vibrator.vibrate(pulse, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
        }
        lastAlert = key;
        Log.d(TAG, "Requested foreground turn vibration");
        return true;
    }

    static void createChannel(Context context) {
        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        if (notifications.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL, context.getString(R.string.turn_alerts),
            NotificationManager.IMPORTANCE_DEFAULT);
        channel.setSound(null, null);
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] {0, 130, 85, 130});
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        notifications.createNotificationChannel(channel);
    }

    @Override public Task<byte[]> onRequest(String nodeId, String path, byte[] request) {
        if (!PATH.equals(path)) return null;
        if (request == null || request.length == 0 || request.length > 128) {
            Log.w(TAG, "Invalid turn alert length");
            return Tasks.forResult(NOT_POSTED);
        }
        String alert = new String(request, StandardCharsets.UTF_8);
        // Confirm on a separate asynchronous request so this listener never blocks Data Layer delivery.
        long startedAt = SystemClock.elapsedRealtime();
        return Tasks.withTimeout(Wearable.getMessageClient(this).sendRequest(nodeId, WatchReading.PATH, new byte[0]),
            1500, TimeUnit.MILLISECONDS)
            .continueWith(result -> {
                if (!result.isSuccessful()) {
                    Log.d(TAG, "Could not confirm current turn", result.getException());
                    return NOT_POSTED;
                }
                long elapsed = SystemClock.elapsedRealtime() - startedAt;
                if (elapsed >= 1500) return NOT_POSTED;
                return postAlert(alert, result.getResult(), elapsed);
            });
    }

    private byte[] postAlert(String alert, byte[] reply, long elapsed) {
        if (alert.equals(lastAlert)) return ACCEPTED;
        try {
            WatchReading reading = WatchReading.parse(reply, elapsed);
            if (!reading.canAlert(alert)) return NOT_POSTED;
            if (guidanceVisible && vibrateVisibleTurn(this, reading)) return ACCEPTED;
            createChannel(this);
            NotificationManager notifications = getSystemService(NotificationManager.class);
            NotificationChannel channel = notifications.getNotificationChannel(CHANNEL);
            if (!notifications.areNotificationsEnabled() || channel == null
                || channel.getImportance() < NotificationManager.IMPORTANCE_DEFAULT || !channel.shouldVibrate()) {
                Log.d(TAG, "Turn notifications are disabled or silent");
                return NOT_POSTED;
            }
            Context localized = reading.localized(this);
            String title = reading.preview() ? localized.getString(R.string.preview) : localized.getString(R.string.app_name);
            PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, GuidanceActivity.class),
                PendingIntent.FLAG_IMMUTABLE);
            notifications.notify(NOTICE, new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.turn_notice).setContentTitle(title).setContentText(reading.instruction())
                .setStyle(new Notification.BigTextStyle().bigText(reading.instruction()))
                .setTimeoutAfter(reading.validMs()).setLocalOnly(true).setAutoCancel(true).setContentIntent(open).build());
            lastAlert = alert;
            Log.d(TAG, "Posted turn notification");
            return ACCEPTED;
        } catch (JSONException | SecurityException error) {
            Log.w(TAG, "Could not post current turn", error);
            return NOT_POSTED;
        }
    }
}
