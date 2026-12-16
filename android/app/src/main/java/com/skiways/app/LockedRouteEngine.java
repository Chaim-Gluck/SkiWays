package com.skiways.app;

import android.content.Context;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import org.mozilla.javascript.Function;
import org.mozilla.javascript.Scriptable;
import org.mozilla.javascript.ScriptableObject;

final class LockedRouteEngine {
    private final Scriptable scope;
    private final Scriptable exports;
    private final Function tick;
    private final Function previewTick;

    LockedRouteEngine(Context android, String trip) throws IOException {
        this(new InputStreamReader(android.getAssets().open("generated-navigation/engine.js"), StandardCharsets.UTF_8), trip);
    }

    LockedRouteEngine(Reader asset, String trip) throws IOException {
        org.mozilla.javascript.Context js = enter();
        try (Reader reader = asset) {
            scope = js.initSafeStandardObjects();
            js.evaluateReader(scope, reader, "skiways-navigation", 1, null);
            exports = (Scriptable) ScriptableObject.getProperty(scope, "SkiWaysLockedNavigation");
            Function begin = (Function) ScriptableObject.getProperty(exports, "begin");
            tick = (Function) ScriptableObject.getProperty(exports, "tick");
            previewTick = (Function) ScriptableObject.getProperty(exports, "previewTick");
            begin.call(js, scope, exports, new Object[] { trip });
        } finally {
            org.mozilla.javascript.Context.exit();
        }
    }

    String previewTick(long deltaMs, long now, boolean blocked, boolean voice, String command, double factor) {
        org.mozilla.javascript.Context js = enter();
        try {
            return org.mozilla.javascript.Context.toString(
                previewTick.call(js, scope, exports, new Object[] { (double) deltaMs, (double) now, blocked, voice, command, factor })
            );
        } finally {
            org.mozilla.javascript.Context.exit();
        }
    }
    String tick(String location, long now, boolean blocked, Long expiresAt) {
        org.mozilla.javascript.Context js = enter();
        try {
            return org.mozilla.javascript.Context.toString(
                tick.call(js, scope, exports, new Object[] { location, (double) now, blocked,
                    expiresAt == null ? null : expiresAt.doubleValue() })
            );
        } finally {
            org.mozilla.javascript.Context.exit();
        }
    }

    private static org.mozilla.javascript.Context enter() {
        org.mozilla.javascript.Context js = org.mozilla.javascript.Context.enter();
        js.setLanguageVersion(org.mozilla.javascript.Context.VERSION_ES6);
        js.setInterpretedMode(true);
        return js;
    }
}
