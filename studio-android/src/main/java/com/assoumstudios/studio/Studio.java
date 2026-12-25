package com.assoumstudios.studio;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.InstallStateUpdatedListener;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.InstallStatus;
import com.google.android.play.core.install.model.UpdateAvailability;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * One JSON bridge for every engine.
 *
 * Engines call {@link #init}, then {@link #call}(method, argsJson, requestId) and forward
 * {@link #onResume}/{@link #onPause}. Every call answers with a "result" event
 * {"id": requestId, "ok": bool, "data": {...}, "error": "..."}; other events
 * ("ready", "consent", "purchase", "owned", "signin", "updateReady") arrive unasked.
 */
public final class Studio {
    public interface Listener {
        /** May be called on any thread. */
        void onEvent(String type, String json);
    }

    static final String TAG = "Studio";
    private static final int RC_UPDATE = 7301;
    private static final int RC_NOTIFICATIONS = 7302;
    private static final Studio INSTANCE = new Studio();

    public static Studio get() { return INSTANCE; }

    private final Handler main = new Handler(Looper.getMainLooper());
    Activity activity;
    JSONObject config;
    Policy policy;
    private Listener listener;
    private Consent consent;
    Ads ads;
    Billing billing;
    PlayGamesService games;
    Analytics analytics;
    private AppUpdateManager updates;
    private InstallStateUpdatedListener updateListener;
    private long resumedAt;
    private boolean started;

    private Studio() {}

    /** Call from the activity's onCreate (or when the engine plugin is ready). */
    public void init(Activity activity, String resolvedConfigJson, Listener listener) {
        this.activity = activity;
        this.listener = listener;
        try {
            config = new JSONObject(resolvedConfigJson);
        } catch (JSONException e) {
            Log.e(TAG, "Bad config", e);
            config = new JSONObject();
        }
        if (started) { emitReady(); return; }
        started = true;
        SharedPreferences prefs = activity.getSharedPreferences("studio_policy", Context.MODE_PRIVATE);
        Policy.Store store = new Policy.Store() {
            public long getLong(String k, long f) { return prefs.getLong(k, f); }
            public void putLong(String k, long v) { prefs.edit().putLong(k, v).apply(); }
        };
        JSONObject adsCfg = config.optJSONObject("ads");
        JSONObject rate = config.optJSONObject("rate");
        JSONObject notes = config.optJSONObject("notifications");
        JSONObject starter = optPath("billing", "starterBundle");
        policy = new Policy(store,
                adsCfg == null ? 180 : adsCfg.optInt("interstitialMinSeconds", 180),
                rate == null ? 2 : rate.optInt("minSessions", 2),
                rate == null ? 2 : rate.optInt("minHappyMoments", 2),
                notes == null ? 8 : notes.optInt("askAfterPlayMinutes", 8),
                starter == null ? 7 : starter.optInt("days", 7),
                isPaidGame());
        policy.startSession(System.currentTimeMillis());
        resumedAt = System.currentTimeMillis();

        analytics = new Analytics(activity);
        games = new PlayGamesService(this);
        billing = new Billing(this);
        ads = new Ads(this);
        consent = new Consent(this);

        games.start();
        if (!isPaidGame()) billing.start();
        consent.start(canRequestAds -> {
            analytics.applyConsent(activity, canRequestAds || !consent.required());
            if (canRequestAds && policy.adsAllowed()) ads.start();
            emit("consent", obj("canRequestAds", canRequestAds, "privacyOptionsRequired", consent.privacyOptionsRequired()));
            emitReady();
        });
        Reminders.schedule(activity, notes);
        checkForUpdate();
    }

    public void onResume(Activity activity) {
        this.activity = activity;
        resumedAt = System.currentTimeMillis();
        if (ads != null) ads.onResume();
        if (billing != null) billing.refreshOwned();
    }

    public void onPause() {
        if (policy != null && resumedAt > 0) policy.addPlayTime(System.currentTimeMillis() - resumedAt);
        resumedAt = 0;
        if (ads != null) ads.onPause();
    }

    /** Engines forward onActivityResult here when they can (Play Games UIs, update flow). */
    public void onActivityResult(int requestCode, int resultCode, Intent data) {}

    public void onDestroy() {
        if (updates != null && updateListener != null) updates.unregisterListener(updateListener);
        if (billing != null) billing.stop();
    }

    // ------------------------------------------------------------------ bridge

    public void call(String method, String argsJson, String requestId) {
        JSONObject args;
        try {
            args = argsJson == null || argsJson.isEmpty() ? new JSONObject() : new JSONObject(argsJson);
        } catch (JSONException e) {
            fail(requestId, "bad_arguments");
            return;
        }
        main.post(() -> dispatch(method, args, requestId));
    }

    private void dispatch(String method, JSONObject a, String id) {
        if (policy == null) { fail(id, "not_initialized"); return; }
        long now = System.currentTimeMillis();
        switch (method) {
            case "state": ok(id, state()); break;
            case "game.setTutorial": policy.setTutorialActive(a.optBoolean("active")); ok(id, null); break;
            case "game.happyMoment":
                if (policy.happyMoment()) requestReview(id); else ok(id, obj("review", false));
                break;
            case "consent.showPrivacyOptions": consent.showPrivacyOptions(() -> ok(id, null)); break;
            case "ads.rewarded": ads.showRewarded(a.optString("placement"), id); break;
            case "ads.interstitial": {
                String reason = policy.interstitialBlockedReason(now);
                if (reason != null) ok(id, obj("shown", false, "reason", reason));
                else ads.showInterstitial(a.optString("placement"), id);
                break;
            }
            case "ads.banner": ads.setBanner(a.optBoolean("visible"), a.optBoolean("top")); ok(id, null); break;
            case "billing.products": billing.products(id); break;
            case "billing.buy": billing.buy(a.optString("productId"), id); break;
            case "billing.restore": billing.restore(id); break;
            case "offers.starter": ok(id, obj("active", policy.starterActive(now), "endsAt", policy.starterEndsAt())); break;
            case "games.signIn": games.signIn(id); break;
            case "games.submitScore": games.submitScore(a.optString("key"), a.optLong("score"), id); break;
            case "games.unlock": games.unlock(a.optString("key"), id); break;
            case "games.increment": games.increment(a.optString("key"), a.optInt("steps", 1), id); break;
            case "games.showLeaderboard": games.showLeaderboard(a.optString("key"), id); break;
            case "games.showAchievements": games.showAchievements(id); break;
            case "cloud.save": games.saveSnapshot(a.optString("data"), a.optString("description"), id); break;
            case "cloud.load": games.loadSnapshot(id); break;
            case "analytics.event": analytics.event(a.optString("name"), a.optJSONObject("params")); ok(id, null); break;
            case "analytics.error": analytics.recordError(a.optString("message")); ok(id, null); break;
            case "notifications.maybeAsk": maybeAskNotifications(id); break;
            case "app.vibrate": vibrate(a.optLong("ms", 30)); ok(id, null); break;
            case "app.openUrl": open(new Intent(Intent.ACTION_VIEW, Uri.parse(a.optString("url"))), id); break;
            case "app.email": {
                Intent i = new Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:" + a.optString("to")));
                i.putExtra(Intent.EXTRA_SUBJECT, a.optString("subject"));
                open(i, id);
                break;
            }
            case "app.minimize": if (activity != null) activity.runOnUiThread(() -> activity.moveTaskToBack(true)); ok(id, null); break;
            case "app.completeUpdate": if (updates != null) updates.completeUpdate(); ok(id, null); break;
            default: fail(id, "unknown_method:" + method);
        }
    }

    // ------------------------------------------------------------------ features

    private void requestReview(String id) {
        ReviewManager manager = ReviewManagerFactory.create(activity);
        manager.requestReviewFlow().addOnCompleteListener(task -> {
            if (!task.isSuccessful()) { ok(id, obj("review", false)); return; }
            manager.launchReviewFlow(activity, task.getResult()).addOnCompleteListener(done -> {
                policy.reviewShown();
                ok(id, obj("review", true));
            });
        });
    }

    private void checkForUpdate() {
        updates = AppUpdateManagerFactory.create(activity);
        updateListener = state -> {
            if (state.installStatus() == InstallStatus.DOWNLOADED) emit("updateReady", new JSONObject());
        };
        updates.registerListener(updateListener);
        updates.getAppUpdateInfo().addOnSuccessListener(info -> {
            if (info.installStatus() == InstallStatus.DOWNLOADED) { emit("updateReady", new JSONObject()); return; }
            if (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
                    && info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) {
                try {
                    updates.startUpdateFlowForResult(info, activity,
                            AppUpdateOptions.defaultOptions(AppUpdateType.FLEXIBLE), RC_UPDATE);
                } catch (android.content.IntentSender.SendIntentException e) {
                    Log.w(TAG, "Update flow failed", e);
                }
            }
        });
    }

    private void maybeAskNotifications(String id) {
        if (!policy.shouldAskNotificationPermission()) { ok(id, obj("asked", false)); return; }
        policy.notificationPermissionAsked();
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(activity,
                Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(activity, new String[]{Manifest.permission.POST_NOTIFICATIONS}, RC_NOTIFICATIONS);
            ok(id, obj("asked", true));
        } else {
            ok(id, obj("asked", false, "reason", "already_granted"));
        }
    }

    private void vibrate(long ms) {
        Vibrator v = (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
        if (v == null || !v.hasVibrator()) return;
        v.vibrate(VibrationEffect.createOneShot(Math.max(1, Math.min(ms, 500)), VibrationEffect.DEFAULT_AMPLITUDE));
    }

    private void open(Intent intent, String id) {
        try {
            activity.startActivity(intent);
            ok(id, null);
        } catch (ActivityNotFoundException e) {
            fail(id, "no_app");
        }
    }

    // ------------------------------------------------------------------ helpers

    boolean isPaidGame() {
        JSONObject m = config.optJSONObject("monetization");
        return m != null && "paid".equals(m.optString("mode"));
    }

    JSONObject optPath(String a, String b) {
        JSONObject o = config.optJSONObject(a);
        return o == null ? null : o.optJSONObject(b);
    }

    JSONObject state() {
        long now = System.currentTimeMillis();
        return obj("sessions", policy.sessions(), "firstSession", policy.firstSession(),
                "removeAds", policy.removeAds(), "paidGame", isPaidGame(),
                "starterActive", policy.starterActive(now), "starterEndsAt", policy.starterEndsAt(),
                "signedIn", games != null && games.signedIn(),
                "privacyOptionsRequired", consent != null && consent.privacyOptionsRequired(),
                "reviewDone", policy.reviewDone());
    }

    private void emitReady() { if (policy != null) emit("ready", state()); }

    static JSONObject obj(Object... kv) {
        JSONObject o = new JSONObject();
        try {
            for (int i = 0; i + 1 < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]);
        } catch (JSONException ignored) { }
        return o;
    }

    void emit(String type, JSONObject data) {
        Listener l = listener;
        if (l != null) l.onEvent(type, data == null ? "{}" : data.toString());
    }

    void ok(String id, JSONObject data) {
        emit("result", obj("id", id, "ok", true, "data", data == null ? new JSONObject() : data));
    }

    void fail(String id, String error) {
        emit("result", obj("id", id, "ok", false, "error", error));
    }

    void runOnMain(Runnable r) { main.post(r); }
}
