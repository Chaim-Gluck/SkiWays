package com.skiways.wear;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.util.TypedValue;
import android.view.View;
import android.view.WindowInsets;
import android.widget.TextView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.RelativeSizeSpan;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.wearable.CapabilityClient;
import com.google.android.gms.wearable.Node;
import com.google.android.gms.wearable.Wearable;
import java.text.NumberFormat;
import org.json.JSONException;

public final class GuidanceActivity extends Activity {
    private static final String TAG = "SkiWaysWear";
    private static final String PHONE = "skiways_phone_guidance_v1";
    private static final long POLL_MS = 1000;
    private static final long RETRY_MS = 2500;
    private static final long TIMEOUT_MS = 3000;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable poll = this::pollPhone;
    private final Runnable expire = this::showDisconnected;
    private TextView appTitle;
    private View maneuverCard;
    private View cue;
    private ImageView symbol;
    private TextView distance;
    private TextView instruction;
    private TextView terrain;
    private TextView statusMessage;
    private TextView eta;
    private TextView alertSettings;
    private Context labels;
    private String labelLanguage = "";
    private Node phone;
    private boolean resumed;
    private int requestId;
    private int layoutDiameter;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.guidance);
        appTitle = findViewById(R.id.app_title);
        maneuverCard = findViewById(R.id.maneuver_card);
        cue = findViewById(R.id.cue);
        symbol = findViewById(R.id.symbol);
        distance = findViewById(R.id.distance);
        instruction = findViewById(R.id.instruction);
        terrain = findViewById(R.id.terrain);
        statusMessage = findViewById(R.id.status_message);
        eta = findViewById(R.id.eta);
        alertSettings = findViewById(R.id.alert_settings);
        labels = this;
        TurnAlertService.createChannel(this);
        alertSettings.setOnClickListener(v -> openAlertSettings());
        View scroll = findViewById(R.id.scroll);
        scroll.addOnLayoutChangeListener((view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) ->
            scaleGuidance(view));
        scroll.setOnApplyWindowInsetsListener((view, insets) -> {
            Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            int sides = Math.max(safe.left, safe.right);
            view.setPadding(sides, safe.top, sides, safe.bottom);
            scaleGuidance(view);
            return insets;
        });
    }

    @Override protected void onResume() {
        super.onResume();
        Log.d(TAG, "Guidance screen resumed");
        resumed = true;
        TurnAlertService.setGuidanceVisible(true);
        showStatus(R.string.connecting);
        refreshAlertSettings();
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            && !getPreferences(MODE_PRIVATE).getBoolean("asked-for-turn-alerts", false)) {
            getPreferences(MODE_PRIVATE).edit().putBoolean("asked-for-turn-alerts", true).apply();
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
        }
        if (GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(this) == 0) pollPhone();
        else showDisconnected();
    }

    @Override protected void onPause() {
        Log.d(TAG, "Guidance screen paused");
        resumed = false;
        TurnAlertService.setGuidanceVisible(false);
        requestId++;
        handler.removeCallbacksAndMessages(null);
        showStatus(R.string.connecting);
        super.onPause();
    }

    private boolean isCurrent(int id) {
        return resumed && id == requestId;
    }

    private void pollPhone() {
        int id = ++requestId;
        Runnable timeout = () -> {
            if (isCurrent(id)) retry(id);
        };
        handler.postDelayed(timeout, TIMEOUT_MS);
        if (phone != null) {
            requestReading(id, timeout);
            return;
        }
        Wearable.getCapabilityClient(this).getCapability(PHONE, CapabilityClient.FILTER_REACHABLE)
            .addOnCompleteListener(task -> {
                if (!isCurrent(id)) return;
                if (task.isSuccessful()) {
                    for (Node node : task.getResult().getNodes()) {
                        if (node.isNearby() && (phone == null || node.getId().compareTo(phone.getId()) < 0)) phone = node;
                    }
                }
                if (phone == null) {
                    handler.removeCallbacks(timeout);
                    retry(id);
                } else requestReading(id, timeout);
            });
    }

    private void requestReading(int id, Runnable timeout) {
        long startedAt = SystemClock.elapsedRealtime();
        Wearable.getMessageClient(this).sendRequest(phone.getId(), WatchReading.PATH, new byte[0]).addOnCompleteListener(task -> {
            if (!isCurrent(id)) return;
            handler.removeCallbacks(timeout);
            if (!task.isSuccessful()) {
                retry(id);
                return;
            }
            try {
                WatchReading reading = WatchReading.parse(task.getResult(), SystemClock.elapsedRealtime() - startedAt);
                boolean idle = render(reading);
                OngoingNavigation.update(getApplicationContext(), reading, startedAt);
                handler.postDelayed(poll, idle ? RETRY_MS : POLL_MS);
            } catch (JSONException error) {
                Log.w(TAG, "Invalid guidance response", error);
                retry(id);
            }
        });
    }

    private void retry(int id) {
        if (!isCurrent(id)) return;
        requestId++;
        phone = null;
        showDisconnected();
        handler.postDelayed(poll, RETRY_MS);
    }

    private boolean render(WatchReading reading) throws JSONException {
        if (!labelLanguage.equals(reading.language())) {
            labelLanguage = reading.language();
            labels = reading.localized(this);
            int direction = labels.getResources().getConfiguration().getLayoutDirection();
            cue.setLayoutDirection(direction);
            distance.setTextDirection(direction == View.LAYOUT_DIRECTION_RTL ? View.TEXT_DIRECTION_RTL : View.TEXT_DIRECTION_LTR);
        }
        refreshAlertSettings();
        String state = reading.state();
        if (!state.equals("guiding")) {
            int message = switch (state) {
                case "idle" -> R.string.idle;
                case "waiting" -> R.string.waiting;
                case "offRoute" -> R.string.off_route;
                case "needsReview" -> R.string.review;
                case "arrived" -> R.string.arrived;
                default -> throw new JSONException("Unknown guidance state");
            };
            showStatus(message);
            return state.equals("idle");
        }
        int meters = reading.meters();
        setIcon(reading.icon(), reading.pisteColor());
        NumberFormat number = NumberFormat.getNumberInstance(labels.getResources().getConfiguration().getLocales().get(0));
        number.setMaximumFractionDigits(1);
        String amount = meters >= 1000 ? number.format(meters / 1000.0) : number.format(meters);
        SpannableString measured = new SpannableString(labels.getString(
            meters >= 1000 ? R.string.kilometers : R.string.meters, "\u2066" + amount + "\u2069"));
        int unitStart = measured.toString().indexOf('\u2069') + 1;
        if (unitStart > 0 && unitStart < measured.length()) {
            measured.setSpan(new RelativeSizeSpan(.6f), unitStart, measured.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        distance.setText(measured);
        boolean split = !reading.actionLabel().trim().isEmpty() && !reading.terrainLabel().trim().isEmpty();
        instruction.setText(split ? reading.actionLabel() : reading.instruction());
        instruction.setTextColor(split ? 0xFFB7C9DF : 0xFFDEEBF8);
        terrain.setText(split ? reading.terrainLabel() : "");
        terrain.setVisibility(split ? View.VISIBLE : View.GONE);
        statusMessage.setVisibility(View.GONE);
        maneuverCard.setVisibility(View.VISIBLE);
        boolean hasEta = !reading.etaClock().isEmpty();
        eta.setText(hasEta ? labels.getString(R.string.eta, "\u2066" + reading.etaClock() + "\u2069") : "");
        eta.setVisibility(hasEta ? View.VISIBLE : View.GONE);
        TurnAlertService.onVisibleReading(this, reading);
        handler.removeCallbacks(expire);
        handler.postDelayed(expire, reading.validMs());
        return false;
    }

    private void setIcon(String icon, String pisteColor) throws JSONException {
        int description;
        int drawable;
        float rotation = 0;
        switch (icon) {
            case "left" -> { drawable = R.drawable.direction_arrow; rotation = -45; description = R.string.left; }
            case "right" -> { drawable = R.drawable.direction_arrow; rotation = 45; description = R.string.right; }
            case "straight" -> { drawable = R.drawable.direction_arrow; description = R.string.straight; }
            case "ahead" -> { drawable = R.drawable.direction_ahead; description = R.string.ahead; }
            case "lift" -> { drawable = R.drawable.direction_lift; description = R.string.lift; }
            case "riding" -> { drawable = R.drawable.direction_riding; description = R.string.riding; }
            case "liftExit" -> { drawable = R.drawable.direction_lift_exit; description = R.string.lift_exit; }
            case "finish" -> { drawable = R.drawable.direction_finish; description = R.string.finish; }
            case "check" -> { drawable = R.drawable.direction_check; description = R.string.check; }
            default -> throw new JSONException("Unknown maneuver icon");
        }
        symbol.setImageResource(drawable);
        symbol.setRotation(rotation);
        int difficulty = "check".equals(icon) ? 0 : switch (pisteColor) {
            case "green" -> R.string.piste_green;
            case "blue" -> R.string.piste_blue;
            case "red" -> R.string.piste_red;
            case "black" -> R.string.piste_black;
            case "unknown" -> R.string.piste_unknown;
            default -> 0;
        };
        symbol.setContentDescription(difficulty == 0 ? labels.getString(description)
            : labels.getString(R.string.maneuver_and_difficulty, labels.getString(description), labels.getString(difficulty)));
        int background = "check".equals(icon) ? 0xFF5C411C : switch (pisteColor) {
            case "green" -> 0xFF23682B;
            case "blue" -> 0xFF1565C0;
            case "red" -> 0xFFB72929;
            case "black" -> 0xFF111111;
            default -> 0xFF37475A;
        };
        symbol.setColorFilter("check".equals(icon) ? 0xFFFFC050 : 0xFFFFFFFF);
        GradientDrawable halo = new GradientDrawable();
        halo.setShape(GradientDrawable.OVAL);
        halo.setColor(background);
        if (difficulty == R.string.piste_black) {
            halo.setStroke(Math.max(1, Math.round(getResources().getDisplayMetrics().density)), 0xFFB7C9DF);
        }
        symbol.setBackground(halo);
        symbol.setVisibility(View.VISIBLE);
    }

    private void scaleGuidance(View viewport) {
        int diameter = Math.min(viewport.getWidth() - viewport.getPaddingLeft() - viewport.getPaddingRight(),
            viewport.getHeight() - viewport.getPaddingTop() - viewport.getPaddingBottom());
        if (diameter <= 0 || diameter == layoutDiameter) return;
        layoutDiameter = diameter;
        // Match the round mockup's proportions using its usable face, not the outer bezel.
        int cardWidth = Math.round(diameter * .84f);
        int side = (diameter - cardWidth) / 2;
        int vertical = Math.round(diameter * .07f);
        findViewById(R.id.guidance_content).setPadding(side, vertical, side, vertical + Math.round(diameter * .025f));
        LinearLayout.LayoutParams card = (LinearLayout.LayoutParams) maneuverCard.getLayoutParams();
        card.width = cardWidth;
        card.topMargin = Math.round(diameter * .04f);
        maneuverCard.setLayoutParams(card);
        int cardPadding = Math.round(diameter * .035f);
        maneuverCard.setPadding(cardPadding, cardPadding, cardPadding, cardPadding);
        int borderWidth = Math.max(1, Math.round(getResources().getDisplayMetrics().density));
        maneuverCard.setBackground(outlinedPill(diameter * .14f, 0xFF1C2E46, 0xFF3C506A, borderWidth));
        LinearLayout.LayoutParams icon = (LinearLayout.LayoutParams) symbol.getLayoutParams();
        icon.width = icon.height = Math.round(diameter * .21f);
        icon.setMarginEnd(Math.round(diameter * .055f));
        symbol.setLayoutParams(icon);
        int iconInset = Math.round(diameter * .032f);
        symbol.setPadding(iconInset, iconInset, iconInset, iconInset);
        int textGap = Math.round(diameter * .024f);
        instruction.setPadding(0, textGap, 0, 0);
        statusMessage.setPadding(0, textGap, 0, 0);
        terrain.setPadding(0, Math.round(diameter * .009f), 0, 0);
        LinearLayout.LayoutParams etaParams = (LinearLayout.LayoutParams) eta.getLayoutParams();
        etaParams.topMargin = Math.round(diameter * .085f);
        eta.setLayoutParams(etaParams);
        int etaInset = Math.round(diameter * .04f);
        int etaVertical = Math.round(diameter * .012f);
        eta.setPadding(etaInset, etaVertical, etaInset, etaVertical);
        eta.setBackground(outlinedPill(diameter * .10f, 0xFF101C2D, 0xFF526782, borderWidth));
        float dp = diameter / getResources().getDisplayMetrics().density;
        appTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, dp * .056f);
        distance.setTextSize(TypedValue.COMPLEX_UNIT_SP, dp * .16f);
        instruction.setTextSize(TypedValue.COMPLEX_UNIT_SP, dp * .061f);
        statusMessage.setTextSize(TypedValue.COMPLEX_UNIT_SP, dp * .061f);
        terrain.setTextSize(TypedValue.COMPLEX_UNIT_SP, dp * .080f);
        eta.setTextSize(TypedValue.COMPLEX_UNIT_SP, dp * .061f);
        alertSettings.setTextSize(TypedValue.COMPLEX_UNIT_SP, dp * .058f);
    }

    private static GradientDrawable outlinedPill(float radius, int fill, int border, int width) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(fill);
        shape.setCornerRadius(radius);
        shape.setStroke(width, border);
        return shape;
    }

    private void showDisconnected() {
        showStatus(labels.getString(R.string.disconnected) + "\n" + labels.getString(R.string.phone_needed));
    }

    private void showStatus(int message) {
        showStatus(labels.getString(message));
    }

    private void showStatus(String message) {
        handler.removeCallbacks(expire);
        maneuverCard.setVisibility(View.GONE);
        eta.setVisibility(View.GONE);
        eta.setText("");
        statusMessage.setText(message);
        statusMessage.setVisibility(View.VISIBLE);
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        refreshAlertSettings();
    }

    private void refreshAlertSettings() {
        NotificationManager notifications = getSystemService(NotificationManager.class);
        var channel = notifications.getNotificationChannel(TurnAlertService.CHANNEL);
        boolean enabled = notifications.areNotificationsEnabled() && channel != null
            && channel.getImportance() >= NotificationManager.IMPORTANCE_DEFAULT && channel.shouldVibrate();
        alertSettings.setText(labels.getString(R.string.enable_turn_alerts));
        alertSettings.setVisibility(enabled ? View.GONE : View.VISIBLE);
    }

    private void openAlertSettings() {
        NotificationManager notifications = getSystemService(NotificationManager.class);
        boolean enabled = notifications.areNotificationsEnabled();
        startActivity(new Intent(enabled ? Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS : Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())
            .putExtra(Settings.EXTRA_CHANNEL_ID, TurnAlertService.CHANNEL));
    }
}
