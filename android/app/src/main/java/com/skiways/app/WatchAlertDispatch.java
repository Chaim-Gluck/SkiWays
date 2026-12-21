package com.skiways.app;

/** Allows a retry for an unacknowledged turn, without marking a queued request as delivered. */
final class WatchAlertDispatch {
    private static final long RETRY_MS = 1500;
    private Attempt pending;
    private String acknowledged;
    private long retryAt;

    record Attempt(String key) {}

    Attempt begin(String key, long now) {
        if (key.equals(acknowledged) || (pending != null && key.equals(pending.key())) || now < retryAt) return null;
        retryAt = now + RETRY_MS;
        pending = new Attempt(key);
        return pending;
    }

    boolean isPending(Attempt attempt) {
        return pending == attempt;
    }

    void finish(Attempt attempt, boolean accepted) {
        if (!isPending(attempt)) return;
        pending = null;
        if (accepted) acknowledged = attempt.key();
    }

    void clear() {
        pending = null;
        acknowledged = null;
        retryAt = 0;
    }

    static boolean accepted(byte[] reply) {
        return reply != null && reply.length == 1 && reply[0] == 1;
    }
}
