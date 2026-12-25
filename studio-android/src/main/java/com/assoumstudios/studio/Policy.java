package com.assoumstudios.studio;

/**
 * Studio rules in one place, with no Android dependency so they can be unit tested.
 * Times are in milliseconds since the epoch.
 */
public final class Policy {
    /** Small persistent key-value store (SharedPreferences on device, a map in tests). */
    public interface Store {
        long getLong(String key, long fallback);
        void putLong(String key, long value);
    }

    public static final long DAY = 24L * 60 * 60 * 1000;

    private final Store store;
    private final long interstitialMinMs;
    private final int rateMinSessions;
    private final int rateMinHappyMoments;
    private final long askNotificationsAfterMs;
    private final int starterDays;
    private final boolean paidGame;
    private boolean tutorialActive;
    private int happyMomentsThisSession;

    public Policy(Store store, int interstitialMinSeconds, int rateMinSessions, int rateMinHappyMoments,
                  int askNotificationsAfterMinutes, int starterDays, boolean paidGame) {
        this.store = store;
        this.interstitialMinMs = Math.max(180, interstitialMinSeconds) * 1000L;
        this.rateMinSessions = Math.max(2, rateMinSessions);
        this.rateMinHappyMoments = Math.max(1, rateMinHappyMoments);
        this.askNotificationsAfterMs = Math.max(1, askNotificationsAfterMinutes) * 60_000L;
        this.starterDays = starterDays;
        this.paidGame = paidGame;
    }

    /** Call once per app launch. */
    public void startSession(long now) {
        if (store.getLong("firstOpen", 0) == 0) store.putLong("firstOpen", now);
        store.putLong("sessions", sessions() + 1);
        store.putLong("lastOpen", now);
        happyMomentsThisSession = 0;
    }

    public long sessions() { return store.getLong("sessions", 0); }
    public boolean firstSession() { return sessions() <= 1; }
    public long firstOpen() { return store.getLong("firstOpen", 0); }

    // Ads ---------------------------------------------------------------

    public void setTutorialActive(boolean active) { tutorialActive = active; }
    public boolean tutorialActive() { return tutorialActive; }

    public boolean removeAds() { return paidGame || store.getLong("removeAds", 0) == 1; }
    public void setRemoveAds(boolean owned) { store.putLong("removeAds", owned ? 1 : 0); }

    public boolean adsAllowed() { return !paidGame; }

    /** Returns null when an interstitial may show, otherwise the reason it may not. */
    public String interstitialBlockedReason(long now) {
        if (paidGame) return "paid_game";
        if (removeAds()) return "remove_ads";
        if (firstSession()) return "first_session";
        if (tutorialActive) return "tutorial";
        long last = store.getLong("lastInterstitial", 0);
        if (last > 0 && now - last < interstitialMinMs) return "cooldown";
        // Also respect the cooldown from the start of the session, so one never shows right at launch.
        long open = store.getLong("lastOpen", 0);
        if (now - open < interstitialMinMs) return "cooldown";
        return null;
    }

    public void interstitialShown(long now) { store.putLong("lastInterstitial", now); }

    public boolean bannerAllowed(boolean bannerEnabled) { return bannerEnabled && !removeAds(); }

    public boolean appOpenAllowed(boolean appOpenEnabled) {
        return appOpenEnabled && !removeAds() && !firstSession() && !tutorialActive;
    }

    // Rate popup --------------------------------------------------------

    /** The game calls this at a happy moment; returns true when the review flow should launch now. */
    public boolean happyMoment() {
        happyMomentsThisSession++;
        if (store.getLong("reviewDone", 0) == 1) return false;
        if (sessions() < rateMinSessions) return false;
        return happyMomentsThisSession >= rateMinHappyMoments;
    }

    public void reviewShown() { store.putLong("reviewDone", 1); }
    public boolean reviewDone() { return store.getLong("reviewDone", 0) == 1; }

    // Reminder permission ------------------------------------------------

    public void addPlayTime(long ms) { if (ms > 0) store.putLong("playMs", store.getLong("playMs", 0) + ms); }
    public long playTimeMs() { return store.getLong("playMs", 0); }

    public boolean shouldAskNotificationPermission() {
        return store.getLong("notifAsked", 0) == 0 && !firstSessionStart() && playTimeMs() >= askNotificationsAfterMs;
    }

    /** True only before any play time is recorded: never ask at first launch. */
    private boolean firstSessionStart() { return playTimeMs() == 0; }

    public void notificationPermissionAsked() { store.putLong("notifAsked", 1); }

    // Starter bundle -----------------------------------------------------

    public long starterEndsAt() { return firstOpen() == 0 ? 0 : firstOpen() + starterDays * DAY; }

    public boolean starterActive(long now) {
        return !paidGame && firstOpen() > 0 && now < starterEndsAt() && store.getLong("starterBought", 0) == 0;
    }

    public void starterBought() { store.putLong("starterBought", 1); }
}
