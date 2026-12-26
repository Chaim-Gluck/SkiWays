package com.skiways.wear;

import android.content.Context;
import android.content.res.Configuration;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

record WatchReading(String state, boolean preview, boolean ongoing, String language, long validMs, int meters,
    String icon, String pisteColor, String instruction, String actionLabel, String terrainLabel, String etaClock,
    String session, int leg, boolean alert) {
    static final String PATH = "/skiways/guidance/v1";

    static WatchReading parse(byte[] data, long roundTripMs) throws JSONException {
        if (data == null || data.length > 4096) throw new JSONException("Unexpected guidance response size");
        JSONObject obj = new JSONObject(new String(data, StandardCharsets.UTF_8));
        String state = obj.getString("state");
        boolean preview = obj.optBoolean("preview");
        boolean ongoing = obj.optBoolean("ongoing");
        String language = obj.optString("language");
        if (!"guiding".equals(state)) return withoutManeuver(state, preview, ongoing, language);
        long validMs = Math.min(3000, obj.getLong("validMs")) - roundTripMs;
        if (validMs <= 0) return withoutManeuver("waiting", preview, ongoing, language);
        int meters = obj.getInt("meters");
        int leg = obj.getInt("leg");
        String instruction = obj.getString("instruction");
        String session = obj.getString("session");
        if (meters < 0 || leg < 0 || instruction.trim().isEmpty() || session.trim().isEmpty()) {
            throw new JSONException("Incomplete maneuver");
        }
        return new WatchReading(state, preview, ongoing, language, validMs, meters, obj.getString("icon"), obj.optString("pisteColor"), instruction,
            obj.optString("actionLabel"), obj.optString("terrainLabel"), obj.optString("etaClock", ""),
            session, leg, obj.optBoolean("alert"));
    }

    private static WatchReading withoutManeuver(String state, boolean preview, boolean ongoing, String language) {
        return new WatchReading(state, preview, ongoing, language, 0, 0, "", "", "", "", "", "", "", -1, false);
    }

    boolean canAlert(String key) {
        return alert && validMs > 0 && key.equals(alertKey());
    }

    String alertKey() {
        return session + ":" + leg;
    }

    Context localized(Context base) {
        if (!"he".equals(language) && !"en".equals(language)) return base;
        Configuration config = new Configuration(base.getResources().getConfiguration());
        config.setLocale(Locale.forLanguageTag(language));
        return base.createConfigurationContext(config);
    }
}
