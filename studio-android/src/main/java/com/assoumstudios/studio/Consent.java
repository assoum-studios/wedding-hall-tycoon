package com.assoumstudios.studio;

import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

/** Google UMP consent popup (Europe and US state laws). Shown before any ad or tracking. */
final class Consent {
    interface Done { void run(boolean canRequestAds); }

    private final Studio studio;
    private ConsentInformation info;

    Consent(Studio studio) { this.studio = studio; }

    void start(Done done) {
        if (studio.isPaidGame()) {
            // Paid game: no ads, so no ad consent form. Analytics stays off until a later version asks.
            done.run(false);
            return;
        }
        info = UserMessagingPlatform.getConsentInformation(studio.activity);
        ConsentRequestParameters params = new ConsentRequestParameters.Builder()
                .setTagForUnderAgeOfConsent(false)
                .build();
        info.requestConsentInfoUpdate(studio.activity, params,
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(studio.activity,
                        formError -> done.run(info.canRequestAds())),
                requestError -> done.run(info.canRequestAds()));
    }

    boolean required() {
        return info != null && info.getConsentStatus() != ConsentInformation.ConsentStatus.NOT_REQUIRED;
    }

    boolean privacyOptionsRequired() {
        return info != null && info.getPrivacyOptionsRequirementStatus()
                == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
    }

    /** Settings → Privacy options. */
    void showPrivacyOptions(Runnable after) {
        UserMessagingPlatform.showPrivacyOptionsForm(studio.activity, formError -> {
            studio.analytics.applyConsent(studio.activity, info != null && info.canRequestAds());
            if (info != null && info.canRequestAds() && studio.policy.adsAllowed()) studio.ads.start();
            after.run();
        });
    }
}
