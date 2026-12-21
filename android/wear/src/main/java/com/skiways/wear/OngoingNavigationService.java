package com.skiways.wear;

import android.content.Context;
import android.os.SystemClock;
import android.util.Log;
import com.google.android.gms.tasks.Tasks;
import com.google.android.gms.wearable.MessageEvent;
import com.google.android.gms.wearable.Wearable;
import com.google.android.gms.wearable.WearableListenerService;
import java.util.concurrent.TimeUnit;
import org.json.JSONException;

public final class OngoingNavigationService extends WearableListenerService {
    private static final String PATH = "/skiways/ongoing/v1";
    private static final String TAG = "SkiWaysWear";

    @Override public void onMessageReceived(MessageEvent event) {
        if (!PATH.equals(event.getPath())) return;
        Context context = getApplicationContext();
        long requestedAt = SystemClock.elapsedRealtime();
        Tasks.withTimeout(Wearable.getMessageClient(context)
            .sendRequest(event.getSourceNodeId(), WatchReading.PATH, new byte[0]), 3, TimeUnit.SECONDS)
            .addOnCompleteListener(result -> {
                if (!result.isSuccessful()) {
                    Log.d(TAG, "Could not refresh ongoing navigation", result.getException());
                    return;
                }
                long elapsed = SystemClock.elapsedRealtime() - requestedAt;
                if (elapsed >= 3000) return;
                try {
                    OngoingNavigation.update(context, WatchReading.parse(result.getResult(), elapsed), requestedAt);
                } catch (JSONException error) {
                    Log.w(TAG, "Invalid ongoing navigation response", error);
                }
            });
    }
}
