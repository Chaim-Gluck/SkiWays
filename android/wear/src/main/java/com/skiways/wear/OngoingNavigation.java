package com.skiways.wear;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.wear.ongoing.OngoingActivity;

final class OngoingNavigation {
    private static final String CHANNEL = "skiways_navigation";
    private static final int NOTICE = 2;
    private static final long REFRESH_MS = 15_000;
    private static final long EXPIRY_MS = 60_000;
    private static final String TAG = "SkiWaysWear";
    private static long latestRequest = -1;
    private static long postedAt;
    private static String postedText;

    private OngoingNavigation() {}

    static void update(Context context, WatchReading reading, long requestedAt) {
        if (requestedAt < latestRequest) return;
        latestRequest = requestedAt;
        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        if (!reading.ongoing() || !notifications.areNotificationsEnabled()) {
            if (postedText != null) notifications.cancel(NOTICE);
            postedText = null;
            return;
        }

        Context localized = reading.localized(context);
        String title = localized.getString(reading.preview() ? R.string.preview : R.string.app_name);
        String text = localized.getString(reading.preview() ? R.string.ongoing_preview : R.string.ongoing_navigation);
        long now = SystemClock.elapsedRealtime();
        if (text.equals(postedText) && now - postedAt < REFRESH_MS) return;
        if (notifications.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, localized.getString(R.string.navigation_channel),
                NotificationManager.IMPORTANCE_LOW);
            channel.setShowBadge(false);
            notifications.createNotificationChannel(channel);
        }
        if (notifications.getNotificationChannel(CHANNEL).getImportance() == NotificationManager.IMPORTANCE_NONE) return;
        PendingIntent open = PendingIntent.getActivity(context, 0,
            new Intent(context, GuidanceActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder notification = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.turn_notice).setContentTitle(title).setContentText(text)
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION).setContentIntent(open)
            .setOngoing(true).setOnlyAlertOnce(true).setSilent(true).setLocalOnly(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setTimeoutAfter(EXPIRY_MS);
        new OngoingActivity.Builder(context, NOTICE, notification)
            .setStaticIcon(R.drawable.turn_notice).setTouchIntent(open).setContentDescription(text)
            .build().apply(context);
        try {
            notifications.notify(NOTICE, notification.build());
            postedAt = now;
            postedText = text;
        } catch (SecurityException error) {
            Log.d(TAG, "Ongoing navigation notification could not be posted", error);
        }
    }
}
