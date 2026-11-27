package com.assoumstudios.weddinghalltycoon;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import android.util.Log;
import android.webkit.JavascriptInterface;

import androidx.core.app.NotificationCompat;
import androidx.core.content.FileProvider;

import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.InstallStateUpdatedListener;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.InstallStatus;
import com.google.android.play.core.install.model.UpdateAvailability;
import com.google.android.play.core.review.ReviewInfo;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

import java.io.File;
import java.io.FileOutputStream;

/**
 * Launch features reachable from the game as window.NativeExtras: Google's in-app rating popup, the in-app update
 * prompt, sharing a wedding photo, and one optional daily reminder notification.
 */
public class Extras {
    private static final String TAG = "WHT-Extras";
    static final String CHANNEL = "reminders";
    private final Activity act;
    private AppUpdateManager updates; private InstallStateUpdatedListener updateListener;

    Extras(Activity act) { this.act = act; }

    // ---------------- In-app updates (flexible: download in the background, then restart when ready) ----------------
    void checkForUpdate() {
        try {
            updates = AppUpdateManagerFactory.create(act);
            updateListener = state -> { if (state.installStatus() == InstallStatus.DOWNLOADED) updates.completeUpdate(); };
            updates.registerListener(updateListener);
            updates.getAppUpdateInfo().addOnSuccessListener(info -> {
                if (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE && info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) {
                    try { updates.startUpdateFlowForResult(info, act, AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build(), 4711); } catch (Exception e) { Log.w(TAG, "update flow", e); }
                }
            });
        } catch (Throwable t) { Log.w(TAG, "updates unavailable", t); }
    }
    void onResume() {
        if (updates == null) return;
        try { updates.getAppUpdateInfo().addOnSuccessListener((AppUpdateInfo info) -> { if (info.installStatus() == InstallStatus.DOWNLOADED) updates.completeUpdate(); }); } catch (Throwable ignored) {}
    }
    void onDestroy() { try { if (updates != null && updateListener != null) updates.unregisterListener(updateListener); } catch (Throwable ignored) {} }

    // ---------------- Bridge ----------------
    /** Google's rating popup. Google decides if it really shows (it has its own limits), so this is safe to call. */
    @JavascriptInterface public void requestReview() {
        act.runOnUiThread(() -> {
            try {
                ReviewManager rm = ReviewManagerFactory.create(act);
                rm.requestReviewFlow().addOnCompleteListener(task -> { if (task.isSuccessful()) { ReviewInfo info = task.getResult(); rm.launchReviewFlow(act, info); } });
            } catch (Throwable t) { Log.w(TAG, "review", t); }
        });
    }
    /** Share a wedding photo (a data: URL from the game) with a caption through Android's share menu. */
    @JavascriptInterface public void shareImage(String dataUrl, String text) {
        act.runOnUiThread(() -> {
            try {
                Intent send = new Intent(Intent.ACTION_SEND); send.putExtra(Intent.EXTRA_TEXT, text);
                int comma = dataUrl == null ? -1 : dataUrl.indexOf(',');
                if (comma > 0) {
                    byte[] bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT);
                    File dir = new File(act.getCacheDir(), "shared"); dir.mkdirs(); File f = new File(dir, "wedding.jpg");
                    try (FileOutputStream out = new FileOutputStream(f)) { out.write(bytes); }
                    Uri uri = FileProvider.getUriForFile(act, act.getPackageName() + ".files", f);
                    send.setType("image/jpeg"); send.putExtra(Intent.EXTRA_STREAM, uri); send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } else send.setType("text/plain");
                act.startActivity(Intent.createChooser(send, null));
            } catch (Throwable t) { Log.w(TAG, "share", t); }
        });
    }
    @JavascriptInterface public boolean notificationsAllowed() {
        return Build.VERSION.SDK_INT < 33 || act.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }
    /** Android 13+ asks the player; earlier versions allow notifications by default. */
    @JavascriptInterface public void askNotifications() {
        if (Build.VERSION.SDK_INT >= 33) act.runOnUiThread(() -> act.requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 4712));
    }
    /** One reminder, replacing any earlier one. delayMinutes from now. */
    @JavascriptInterface public void scheduleReminder(String title, String text, int delayMinutes) {
        try {
            AlarmManager am = (AlarmManager) act.getSystemService(Context.ALARM_SERVICE);
            Intent i = new Intent(act, ReminderReceiver.class).putExtra("title", title).putExtra("text", text);
            PendingIntent pi = PendingIntent.getBroadcast(act, 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.cancel(pi); am.set(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + delayMinutes * 60_000L, pi);
        } catch (Throwable t) { Log.w(TAG, "reminder", t); }
    }
    @JavascriptInterface public void cancelReminder() {
        try {
            AlarmManager am = (AlarmManager) act.getSystemService(Context.ALARM_SERVICE);
            am.cancel(PendingIntent.getBroadcast(act, 1, new Intent(act, ReminderReceiver.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        } catch (Throwable ignored) {}
    }

    /** Shows the reminder notification; tapping it opens the game. */
    public static class ReminderReceiver extends BroadcastReceiver {
        @Override public void onReceive(Context ctx, Intent intent) {
            try {
                if (Build.VERSION.SDK_INT >= 33 && ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
                NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_DEFAULT));
                PendingIntent open = PendingIntent.getActivity(ctx, 0, new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP), PendingIntent.FLAG_IMMUTABLE);
                NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL).setSmallIcon(R.mipmap.ic_launcher)
                        .setContentTitle(intent.getStringExtra("title")).setContentText(intent.getStringExtra("text")).setAutoCancel(true).setContentIntent(open);
                nm.notify(7, b.build());
            } catch (Throwable t) { Log.w(TAG, "notify", t); }
        }
    }
}
