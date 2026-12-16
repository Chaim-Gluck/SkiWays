package com.skiways.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.function.Consumer;
import org.json.JSONObject;

@CapacitorPlugin(
    name = "SkiWaysLockedNavigation",
    permissions = {
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class LockedNavigationPlugin extends Plugin {
    private final Consumer<JSObject> observer = state -> notifyListeners("state", state);
    private String wantedId;
    private boolean askedNotifications;

    @Override public void load() {
        ActiveNavigationService.observe(observer);
    }

    @Override protected void handleOnDestroy() {
        ActiveNavigationService.unobserve(observer);
        wantedId = null;
    }

    @PluginMethod
    public void start(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSONObject trip = call.getData();
            String id = trip.optString("id");
            if (id.isEmpty() || trip.optJSONObject("path") == null || trip.optJSONArray("steps") == null) {
                call.reject("Missing navigation route");
                return;
            }
            wantedId = id;
            if (trip.optJSONObject("preview") == null && !preciseLocationGranted()) requestPermissionForAlias("location", call, "locationResult");
            else locationResult(call);
        });
    }

    @PermissionCallback
    private void locationResult(PluginCall call) {
        if (call.getData().optJSONObject("preview") == null && !preciseLocationGranted()) {
            call.reject("Precise location is required for locked-screen navigation", "LOCATION_DENIED");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !askedNotifications
            && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            askedNotifications = true;
            requestPermissionForAlias("notifications", call, "notificationsResult");
        } else notificationsResult(call);
    }

    @PermissionCallback
    private void notificationsResult(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!call.getData().optString("id").equals(wantedId)) {
                call.reject("Navigation request was cancelled", "CANCELLED");
                return;
            }
            try {
                ActiveNavigationService.startTrip(getContext(), call.getData());
                call.resolve();
            } catch (RuntimeException error) {
                call.reject("Android could not start the route service", error);
            }
        });
    }

    @PluginMethod
    public void controlPreview(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            boolean applied = ActiveNavigationService.controlPreview(call.getString("id", ""), call.getString("command", ""),
                call.getData().optDouble("factor", 0));
            call.resolve(new JSObject().put("applied", applied).put("state", ActiveNavigationService.snapshot()));
        });
    }

    @PluginMethod
    public void update(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSONObject data = call.getData();
            ActiveNavigationService.updateTrip(data.optString("id"), data.optBoolean("blocked"),
                data.isNull("expiresAt") ? null : data.optLong("expiresAt"),
                data.optBoolean("voice"), data.optBoolean("retryVoice"));
            call.resolve();
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String id = call.getString("id");
            if (id == null || id.equals(wantedId)) wantedId = null;
            ActiveNavigationService.stopTrip(getContext(), id);
            call.resolve();
        });
    }

    @PluginMethod
    public void getState(PluginCall call) {
        getActivity().runOnUiThread(() -> call.resolve(ActiveNavigationService.snapshot()));
    }

    private boolean preciseLocationGranted() {
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
    }
}
