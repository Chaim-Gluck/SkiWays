package com.skiways.app;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Hands links to our own website to the web app. Android sends them here once it has verified the site. */
@CapacitorPlugin(name = "SkiWaysSharedLinks")
public class SharedLinksPlugin extends Plugin {
    /** The link that started the app, once. Reopening it from Recents must not bring an old link back. */
    @PluginMethod
    public void take(PluginCall call) {
        Intent intent = getActivity().getIntent();
        JSObject result = new JSObject();
        String url = link(intent);
        if (url != null && (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) result.put("url", url);
        if (url != null) getActivity().setIntent(new Intent(Intent.ACTION_MAIN));
        call.resolve(result);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        String url = link(intent);
        if (url == null) return;
        JSObject data = new JSObject();
        data.put("url", url);
        notifyListeners("link", data, true);
    }

    private static String link(Intent intent) {
        return intent != null && Intent.ACTION_VIEW.equals(intent.getAction()) ? intent.getDataString() : null;
    }
}
