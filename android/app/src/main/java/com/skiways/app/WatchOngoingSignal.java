package com.skiways.app;

import android.content.Context;
import android.os.SystemClock;
import android.util.Log;
import com.google.android.gms.tasks.Tasks;
import com.google.android.gms.wearable.CapabilityClient;
import com.google.android.gms.wearable.Node;
import com.google.android.gms.wearable.Wearable;
import java.util.concurrent.TimeUnit;

/** Notifies watches to re-read the phone's current session, not a queued session state. */
final class WatchOngoingSignal {
    private static final String CAPABILITY = "skiways_watch_ongoing_v1";
    private static final String PATH = "/skiways/ongoing/v1";
    private static final byte[] SIGNAL = new byte[0];
    private static final long REFRESH_MS = 20_000;
    private static final String TAG = "SkiWaysWatch";
    private boolean ongoing;
    private long nextRefresh;
    private int generation;

    void update(Context context, boolean active) {
        long now = SystemClock.elapsedRealtime();
        if (ongoing == active && (!active || now < nextRefresh)) return;
        ongoing = active;
        nextRefresh = now + REFRESH_MS;
        int current = ++generation;
        Tasks.withTimeout(Wearable.getCapabilityClient(context).getCapability(CAPABILITY, CapabilityClient.FILTER_REACHABLE),
            1, TimeUnit.SECONDS).addOnCompleteListener(result -> {
                if (current != generation) return;
                if (!result.isSuccessful()) {
                    Log.d(TAG, "Could not discover watches for ongoing navigation", result.getException());
                    return;
                }
                for (Node node : result.getResult().getNodes()) {
                    if (node.isNearby()) Wearable.getMessageClient(context).sendMessage(node.getId(), PATH, SIGNAL)
                        .addOnFailureListener(error -> Log.d(TAG, "Could not refresh ongoing watch navigation", error));
                }
            });
    }
}
