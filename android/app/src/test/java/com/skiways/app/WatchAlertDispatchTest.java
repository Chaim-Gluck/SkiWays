package com.skiways.app;

import static org.junit.Assert.*;
import org.junit.Test;

public class WatchAlertDispatchTest {
    @Test public void retriesOnlyUntilTheWatchAcknowledgesTheTurn() {
        WatchAlertDispatch alerts = new WatchAlertDispatch();
        var first = alerts.begin("route:4", 0);
        assertNotNull(first);
        assertNull(alerts.begin("route:4", 1500));
        alerts.finish(first, WatchAlertDispatch.accepted(new byte[] {0}));
        var retry = alerts.begin("route:4", 1500);
        assertNotNull(retry);
        alerts.finish(retry, WatchAlertDispatch.accepted(new byte[] {1}));
        assertNull(alerts.begin("route:4", 5000));
        assertNotNull(alerts.begin("route:5", 5000));
    }

    @Test public void ignoresResponsesFromSupersededAttempts() {
        WatchAlertDispatch alerts = new WatchAlertDispatch();
        var old = alerts.begin("route:4", 0);
        var next = alerts.begin("route:5", 1500);
        assertNotNull(next);
        alerts.finish(old, true);
        assertTrue(alerts.isPending(next));
        alerts.clear();
        var restarted = alerts.begin("route:5", 1500);
        assertNotNull(restarted);
        alerts.finish(next, true);
        assertTrue(alerts.isPending(restarted));
        assertFalse(WatchAlertDispatch.accepted(null));
        assertFalse(WatchAlertDispatch.accepted(new byte[] {1, 0}));
    }
}
