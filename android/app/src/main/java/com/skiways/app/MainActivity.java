package com.skiways.app;

import com.getcapacitor.BridgeActivity;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

public class MainActivity extends BridgeActivity {
    private static final int SYSTEM_BAR_BACKGROUND = Color.rgb(15, 23, 32);

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SkiWaysSpeechPlugin.class);
        registerPlugin(LockedNavigationPlugin.class);
        registerPlugin(SavedDataPlugin.class);
        registerPlugin(AppVersionPlugin.class);
        registerPlugin(SharePlugin.class);
        registerPlugin(SharedLinksPlugin.class);
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setBackgroundDrawable(new ColorDrawable(SYSTEM_BAR_BACKGROUND));
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
        }
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }
        View decor = getWindow().getDecorView();
        View content = findViewById(android.R.id.content);
        content.setBackgroundColor(SYSTEM_BAR_BACKGROUND);
        var barsController = WindowCompat.getInsetsController(getWindow(), decor);
        barsController.setAppearanceLightStatusBars(false);
        barsController.setAppearanceLightNavigationBars(false);
        ViewCompat.setOnApplyWindowInsetsListener(decor, (view, insets) -> {
            int bars = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();
            int keyboard = WindowInsetsCompat.Type.ime();
            Insets padding = insets.getInsets(bars | keyboard);
            content.setPadding(padding.left, padding.top, padding.right, padding.bottom);
            // The WebView is already inset, including dialogs and fixed-position controls.
            return new WindowInsetsCompat.Builder(insets)
                .setInsets(bars | keyboard, Insets.NONE)
                .setVisible(keyboard, false)
                .build();
        });
        ViewCompat.requestApplyInsets(decor);
    }
}
