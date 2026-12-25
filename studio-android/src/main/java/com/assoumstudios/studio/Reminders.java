package com.assoumstudios.studio;

import android.content.Context;
import androidx.work.Data;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import java.util.Calendar;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

/** Daily reminder at the configured hour. The permission is asked later by Policy, never at first launch. */
final class Reminders {
    private Reminders() {}

    static void schedule(Context context, JSONObject cfg) {
        WorkManager wm = WorkManager.getInstance(context);
        if (cfg == null || !cfg.optBoolean("dailyReminder")) {
            wm.cancelUniqueWork("studio-daily-reminder");
            return;
        }
        Calendar next = Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY, cfg.optInt("hour", 19));
        next.set(Calendar.MINUTE, 0);
        next.set(Calendar.SECOND, 0);
        if (next.getTimeInMillis() <= System.currentTimeMillis()) next.add(Calendar.DAY_OF_MONTH, 1);
        long delay = next.getTimeInMillis() - System.currentTimeMillis();
        Data data = new Data.Builder()
                .putString("title", cfg.optString("title"))
                .putString("body", cfg.optString("body"))
                .build();
        PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(ReminderWorker.class, 24, TimeUnit.HOURS)
                .setInitialDelay(delay, TimeUnit.MILLISECONDS)
                .setInputData(data)
                .build();
        // UPDATE keeps one reminder and moves it to the right hour after each launch.
        wm.enqueueUniquePeriodicWork("studio-daily-reminder", ExistingPeriodicWorkPolicy.UPDATE, req);
    }
}
