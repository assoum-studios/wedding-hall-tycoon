package com.assoumstudios.studio;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

/** Shows the daily reminder unless the player already played in the last 12 hours. */
public final class ReminderWorker extends Worker {
    private static final String CHANNEL = "studio_daily";

    public ReminderWorker(@NonNull Context context, @NonNull WorkerParameters params) { super(context, params); }

    @NonNull @Override public Result doWork() {
        Context c = getApplicationContext();
        long lastOpen = c.getSharedPreferences("studio_policy", Context.MODE_PRIVATE).getLong("lastOpen", 0);
        if (System.currentTimeMillis() - lastOpen < 12L * 60 * 60 * 1000) return Result.success();
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(c,
                Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return Result.success();
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Daily reminder", NotificationManager.IMPORTANCE_DEFAULT));
        }
        Intent launch = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        PendingIntent open = launch == null ? null
                : PendingIntent.getActivity(c, 0, launch, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.studio_notification_icon)
                .setContentTitle(getInputData().getString("title"))
                .setContentText(getInputData().getString("body"))
                .setAutoCancel(true)
                .setContentIntent(open);
        try {
            NotificationManagerCompat.from(c).notify(7320, b.build());
        } catch (SecurityException ignored) { }
        return Result.success();
    }
}
