package com.assoumstudios.studio;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import com.google.firebase.FirebaseApp;
import com.google.firebase.analytics.FirebaseAnalytics;
import com.google.firebase.crashlytics.FirebaseCrashlytics;
import java.util.EnumMap;
import java.util.Iterator;
import java.util.Map;
import org.json.JSONObject;

/** Firebase Analytics + Crashlytics. Collection stays off until consent allows it. */
final class Analytics {
    private final FirebaseAnalytics fa;
    private final boolean available;

    Analytics(Context context) {
        available = !FirebaseApp.getApps(context).isEmpty(); // false without google-services.json
        fa = available ? FirebaseAnalytics.getInstance(context) : null;
    }

    /** Store/access purpose (TCF purpose 1) where GDPR applies; otherwise follow UMP. */
    void applyConsent(Context context, boolean allowed) {
        if (!available) return;
        SharedPreferences tcf = context.getSharedPreferences(context.getPackageName() + "_preferences", Context.MODE_PRIVATE);
        boolean gdpr = tcf.getInt("IABTCF_gdprApplies", 0) == 1;
        String purposes = tcf.getString("IABTCF_PurposeConsents", "");
        boolean grant = allowed && (!gdpr || (purposes.length() > 0 && purposes.charAt(0) == '1'));
        Map<FirebaseAnalytics.ConsentType, FirebaseAnalytics.ConsentStatus> c = new EnumMap<>(FirebaseAnalytics.ConsentType.class);
        FirebaseAnalytics.ConsentStatus s = grant ? FirebaseAnalytics.ConsentStatus.GRANTED : FirebaseAnalytics.ConsentStatus.DENIED;
        c.put(FirebaseAnalytics.ConsentType.ANALYTICS_STORAGE, s);
        c.put(FirebaseAnalytics.ConsentType.AD_STORAGE, s);
        c.put(FirebaseAnalytics.ConsentType.AD_USER_DATA, s);
        c.put(FirebaseAnalytics.ConsentType.AD_PERSONALIZATION, s);
        fa.setConsent(c);
        fa.setAnalyticsCollectionEnabled(grant);
        FirebaseCrashlytics.getInstance().setCrashlyticsCollectionEnabled(grant);
    }

    void event(String name, JSONObject params) {
        if (!available || name == null || name.isEmpty()) return;
        Bundle b = new Bundle();
        if (params != null) {
            for (Iterator<String> it = params.keys(); it.hasNext(); ) {
                String k = it.next();
                Object v = params.opt(k);
                if (v instanceof Number) b.putDouble(k, ((Number) v).doubleValue());
                else if (v != null) b.putString(k, String.valueOf(v));
            }
        }
        fa.logEvent(name, b);
    }

    void recordError(String message) {
        if (available) FirebaseCrashlytics.getInstance().recordException(new RuntimeException(message));
    }
}
