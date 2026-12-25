package com.assoumstudios.studio;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.HashMap;
import java.util.Map;
import org.junit.Test;

public class PolicyTest {
    static final class MapStore implements Policy.Store {
        final Map<String, Long> m = new HashMap<>();
        public long getLong(String k, long f) { return m.getOrDefault(k, f); }
        public void putLong(String k, long v) { m.put(k, v); }
    }

    static final long T0 = 1_800_000_000_000L;
    static final long MIN = 60_000L;

    private Policy policy(MapStore s, boolean paid) { return new Policy(s, 180, 2, 2, 8, 7, paid); }

    @Test public void noInterstitialInFirstSession() {
        MapStore s = new MapStore();
        Policy p = policy(s, false);
        p.startSession(T0);
        assertEquals("first_session", p.interstitialBlockedReason(T0 + 60 * MIN));
    }

    @Test public void interstitialAtMostOncePerThreeMinutes() {
        MapStore s = new MapStore();
        policy(s, false).startSession(T0);
        Policy p = policy(s, false);
        p.startSession(T0 + Policy.DAY);
        long t = T0 + Policy.DAY;
        assertEquals("cooldown", p.interstitialBlockedReason(t + 2 * MIN));
        assertNull(p.interstitialBlockedReason(t + 3 * MIN));
        p.interstitialShown(t + 3 * MIN);
        assertEquals("cooldown", p.interstitialBlockedReason(t + 5 * MIN));
        assertNull(p.interstitialBlockedReason(t + 6 * MIN));
    }

    @Test public void cooldownNeverBelowThreeMinutes() {
        MapStore s = new MapStore();
        Policy p = new Policy(s, 30, 2, 2, 8, 7, false);
        p.startSession(T0); p.startSession(T0 + Policy.DAY);
        assertEquals("cooldown", p.interstitialBlockedReason(T0 + Policy.DAY + 2 * MIN));
    }

    @Test public void noInterstitialInTutorialOrAfterRemoveAds() {
        MapStore s = new MapStore();
        Policy p = policy(s, false);
        p.startSession(T0); p.startSession(T0 + Policy.DAY);
        long t = T0 + Policy.DAY + 10 * MIN;
        p.setTutorialActive(true);
        assertEquals("tutorial", p.interstitialBlockedReason(t));
        p.setTutorialActive(false);
        p.setRemoveAds(true);
        assertEquals("remove_ads", p.interstitialBlockedReason(t));
        assertFalse(p.bannerAllowed(true));
    }

    @Test public void paidGameHasNoAdsAndNoStarter() {
        MapStore s = new MapStore();
        Policy p = policy(s, true);
        p.startSession(T0);
        assertFalse(p.adsAllowed());
        assertEquals("paid_game", p.interstitialBlockedReason(T0 + Policy.DAY));
        assertFalse(p.starterActive(T0 + MIN));
    }

    @Test public void bannerAndAppOpenOffByDefault() {
        MapStore s = new MapStore();
        Policy p = policy(s, false);
        p.startSession(T0); p.startSession(T0 + Policy.DAY);
        assertFalse(p.bannerAllowed(false));
        assertFalse(p.appOpenAllowed(false));
        assertTrue(p.appOpenAllowed(true));
    }

    @Test public void rateNeverInFirstSessionAndOnlyOnce() {
        MapStore s = new MapStore();
        Policy p = policy(s, false);
        p.startSession(T0);
        assertFalse(p.happyMoment());
        assertFalse(p.happyMoment());
        p.startSession(T0 + Policy.DAY);
        assertFalse(p.happyMoment());
        assertTrue(p.happyMoment());
        p.reviewShown();
        assertFalse(p.happyMoment());
        p.startSession(T0 + 2 * Policy.DAY);
        p.happyMoment();
        assertFalse(p.happyMoment());
    }

    @Test public void notificationPermissionAfterPlayTimeOnly() {
        MapStore s = new MapStore();
        Policy p = policy(s, false);
        p.startSession(T0);
        assertFalse(p.shouldAskNotificationPermission());
        p.addPlayTime(7 * MIN);
        assertFalse(p.shouldAskNotificationPermission());
        p.addPlayTime(MIN);
        assertTrue(p.shouldAskNotificationPermission());
        p.notificationPermissionAsked();
        assertFalse(p.shouldAskNotificationPermission());
    }

    @Test public void starterBundleEndsOneWeekAfterFirstOpen() {
        MapStore s = new MapStore();
        Policy p = policy(s, false);
        p.startSession(T0);
        assertTrue(p.starterActive(T0 + 6 * Policy.DAY));
        assertFalse(p.starterActive(T0 + 7 * Policy.DAY));
        p.startSession(T0 + 3 * Policy.DAY);
        assertEquals(T0 + 7 * Policy.DAY, p.starterEndsAt());
        p.starterBought();
        assertFalse(p.starterActive(T0 + 4 * Policy.DAY));
    }
}
