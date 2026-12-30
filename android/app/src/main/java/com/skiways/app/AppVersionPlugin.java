package com.skiways.app;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SkiWaysAppVersion")
public class AppVersionPlugin extends Plugin {
    @PluginMethod
    public void getVersion(PluginCall call) {
        Context context = getContext();
        try {
            PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            if (info.versionName == null || info.versionName.trim().isEmpty()) {
                call.reject("Installed app version name is missing");
                return;
            }
            call.resolve(new JSObject()
                .put("name", info.versionName)
                .put("system", "Android " + Build.VERSION.RELEASE + ", " + Build.MANUFACTURER + " " + Build.MODEL)
                .put("code", PackageInfoCompat.getLongVersionCode(info)));
        } catch (PackageManager.NameNotFoundException error) {
            call.reject("Could not read the installed app version", error);
        }
    }
}
