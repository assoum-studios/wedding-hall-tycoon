package com.assoumstudios.studio;

import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import androidx.annotation.NonNull;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AgeRestrictedTreatment;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import com.google.android.gms.ads.appopen.AppOpenAd;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import org.json.JSONObject;

/** AdMob without mediation. Rewarded is the main format; the rules live in Policy. */
final class Ads {
    private final Studio studio;
    private final JSONObject cfg;
    private boolean started;
    private RewardedAd rewarded;
    private InterstitialAd interstitial;
    private AppOpenAd appOpen;
    private AdView banner;
    private boolean showingFullScreen;
    private long pausedAt;

    Ads(Studio studio) {
        this.studio = studio;
        JSONObject c = studio.config.optJSONObject("ads");
        cfg = c == null ? new JSONObject() : c;
    }

    void start() {
        if (started) return;
        started = true;
        RequestConfiguration rc = MobileAds.getRequestConfiguration().toBuilder()
                .setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_T)
                // Audience 13+ and not child-directed: no age-restricted treatment.
                .setAgeRestrictedTreatment(AgeRestrictedTreatment.UNSPECIFIED)
                .build();
        MobileAds.setRequestConfiguration(rc);
        new Thread(() -> MobileAds.initialize(studio.activity, status -> studio.runOnMain(() -> {
            loadRewarded();
            if (!studio.policy.removeAds()) loadInterstitial();
            if (studio.policy.appOpenAllowed(cfg.optBoolean("appOpenEnabled"))) loadAppOpen();
        }))).start();
    }

    private AdRequest request() { return new AdRequest.Builder().build(); }

    private void loadRewarded() {
        String id = cfg.optString("rewarded");
        if (id.isEmpty()) return;
        RewardedAd.load(studio.activity, id, request(), new RewardedAdLoadCallback() {
            @Override public void onAdLoaded(@NonNull RewardedAd ad) { rewarded = ad; }
            @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { rewarded = null; }
        });
    }

    private void loadInterstitial() {
        String id = cfg.optString("interstitial");
        if (id.isEmpty()) return;
        InterstitialAd.load(studio.activity, id, request(), new InterstitialAdLoadCallback() {
            @Override public void onAdLoaded(@NonNull InterstitialAd ad) { interstitial = ad; }
            @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { interstitial = null; }
        });
    }

    private void loadAppOpen() {
        String id = cfg.optString("appOpen");
        if (id.isEmpty()) return;
        AppOpenAd.load(studio.activity, id, request(), new AppOpenAd.AppOpenAdLoadCallback() {
            @Override public void onAdLoaded(@NonNull AppOpenAd ad) { appOpen = ad; }
            @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { appOpen = null; }
        });
    }

    void showRewarded(String placement, String id) {
        if (!started || rewarded == null) { studio.ok(id, Studio.obj("rewarded", false, "reason", "not_loaded")); loadRewarded(); return; }
        final boolean[] earned = {false};
        RewardedAd ad = rewarded;
        rewarded = null;
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override public void onAdDismissedFullScreenContent() {
                showingFullScreen = false;
                studio.ok(id, Studio.obj("rewarded", earned[0]));
                if (earned[0]) studio.analytics.event("ad_rewarded", Studio.obj("placement", placement));
                loadRewarded();
            }
            @Override public void onAdFailedToShowFullScreenContent(@NonNull AdError e) {
                showingFullScreen = false;
                studio.ok(id, Studio.obj("rewarded", false, "reason", "show_failed"));
                loadRewarded();
            }
        });
        showingFullScreen = true;
        ad.show(studio.activity, reward -> earned[0] = true);
    }

    void showInterstitial(String placement, String id) {
        if (!started || interstitial == null) { studio.ok(id, Studio.obj("shown", false, "reason", "not_loaded")); loadInterstitial(); return; }
        InterstitialAd ad = interstitial;
        interstitial = null;
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override public void onAdShowedFullScreenContent() { studio.policy.interstitialShown(System.currentTimeMillis()); }
            @Override public void onAdDismissedFullScreenContent() {
                showingFullScreen = false;
                studio.ok(id, Studio.obj("shown", true));
                if (!studio.policy.removeAds()) loadInterstitial();
            }
            @Override public void onAdFailedToShowFullScreenContent(@NonNull AdError e) {
                showingFullScreen = false;
                studio.ok(id, Studio.obj("shown", false, "reason", "show_failed"));
                loadInterstitial();
            }
        });
        showingFullScreen = true;
        ad.show(studio.activity);
    }

    void setBanner(boolean visible, boolean top) {
        if (!visible || !started || !studio.policy.bannerAllowed(cfg.optBoolean("bannerEnabled"))) {
            if (banner != null) { ((ViewGroup) banner.getParent()).removeView(banner); banner.destroy(); banner = null; }
            return;
        }
        if (banner != null) return;
        banner = new AdView(studio.activity);
        banner.setAdUnitId(cfg.optString("banner"));
        int widthDp = (int) (studio.activity.getResources().getDisplayMetrics().widthPixels
                / studio.activity.getResources().getDisplayMetrics().density);
        banner.setAdSize(AdSize.getLargeAnchoredAdaptiveBannerAdSize(studio.activity, widthDp));
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT,
                (top ? Gravity.TOP : Gravity.BOTTOM) | Gravity.CENTER_HORIZONTAL);
        studio.activity.addContentView(banner, lp);
        banner.loadAd(request());
    }

    /** Remove Ads bought: drop interstitials and banners, keep rewarded. */
    void removeAdsNow() {
        interstitial = null;
        appOpen = null;
        setBanner(false, false);
    }

    void onPause() { pausedAt = System.currentTimeMillis(); if (banner != null) banner.pause(); }

    void onResume() {
        if (banner != null) banner.resume();
        boolean longAway = pausedAt > 0 && System.currentTimeMillis() - pausedAt > 30_000;
        if (longAway && !showingFullScreen && appOpen != null
                && studio.policy.appOpenAllowed(cfg.optBoolean("appOpenEnabled"))) {
            AppOpenAd ad = appOpen;
            appOpen = null;
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override public void onAdDismissedFullScreenContent() { showingFullScreen = false; loadAppOpen(); }
                @Override public void onAdFailedToShowFullScreenContent(@NonNull AdError e) { showingFullScreen = false; loadAppOpen(); }
            });
            showingFullScreen = true;
            ad.show(studio.activity);
        }
    }
}
