package com.assoumstudios.studio;

import com.google.android.gms.games.AuthenticationResult;
import com.google.android.gms.games.GamesSignInClient;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.PlayGamesSdk;
import com.google.android.gms.games.SnapshotsClient;
import com.google.android.gms.games.snapshot.Snapshot;
import com.google.android.gms.games.snapshot.SnapshotMetadataChange;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/** Play Games Services v2: automatic sign-in, leaderboards, achievements, Saved Games. */
final class PlayGamesService {
    private static final String SNAPSHOT = "studio-save";
    private static final int RC_UI = 7310;
    private final Studio studio;
    private final JSONObject cfg;
    private boolean enabled;
    private boolean signedIn;

    PlayGamesService(Studio studio) {
        this.studio = studio;
        JSONObject c = studio.config.optJSONObject("playGames");
        cfg = c == null ? new JSONObject() : c;
    }

    void start() {
        // Without a project ID the SDK would stop with a developer error, so stay off (dev/test builds).
        enabled = cfg.optBoolean("enabled") && !cfg.optString("appId").isEmpty();
        if (!enabled) return;
        PlayGamesSdk.initialize(studio.activity);
        // v2 signs players in automatically at launch; we only read the result.
        PlayGames.getGamesSignInClient(studio.activity).isAuthenticated()
                .addOnCompleteListener(t -> setSignedIn(t.isSuccessful() && t.getResult().isAuthenticated()));
    }

    boolean signedIn() { return signedIn; }

    private void setSignedIn(boolean value) {
        signedIn = value;
        studio.emit("signin", Studio.obj("signedIn", value));
    }

    /** Manual sign-in button (only needed when automatic sign-in was declined). */
    void signIn(String id) {
        if (!enabled) { studio.fail(id, "play_games_off"); return; }
        GamesSignInClient c = PlayGames.getGamesSignInClient(studio.activity);
        c.signIn().addOnCompleteListener(t -> {
            AuthenticationResult r = t.isSuccessful() ? t.getResult() : null;
            setSignedIn(r != null && r.isAuthenticated());
            studio.ok(id, Studio.obj("signedIn", signedIn));
        });
    }

    private String idFor(String kind, String key) {
        JSONObject m = cfg.optJSONObject(kind);
        return m == null ? "" : m.optString(key);
    }

    private boolean ready(String id) {
        if (!enabled || !signedIn) { studio.fail(id, "not_signed_in"); return false; }
        return true;
    }

    void submitScore(String key, long score, String id) {
        String lb = idFor("leaderboards", key);
        if (!ready(id)) return;
        if (lb.isEmpty()) { studio.fail(id, "unknown_leaderboard"); return; }
        PlayGames.getLeaderboardsClient(studio.activity).submitScore(lb, score);
        studio.ok(id, null);
    }

    void unlock(String key, String id) {
        String a = idFor("achievements", key);
        if (!ready(id)) return;
        if (a.isEmpty()) { studio.fail(id, "unknown_achievement"); return; }
        PlayGames.getAchievementsClient(studio.activity).unlock(a);
        studio.ok(id, null);
    }

    void increment(String key, int steps, String id) {
        String a = idFor("achievements", key);
        if (!ready(id)) return;
        if (a.isEmpty()) { studio.fail(id, "unknown_achievement"); return; }
        PlayGames.getAchievementsClient(studio.activity).increment(a, steps);
        studio.ok(id, null);
    }

    void showLeaderboard(String key, String id) {
        if (!ready(id)) return;
        String lb = idFor("leaderboards", key);
        (lb.isEmpty() ? PlayGames.getLeaderboardsClient(studio.activity).getAllLeaderboardsIntent()
                : PlayGames.getLeaderboardsClient(studio.activity).getLeaderboardIntent(lb))
                .addOnSuccessListener(intent -> { studio.activity.startActivityForResult(intent, RC_UI); studio.ok(id, null); })
                .addOnFailureListener(e -> studio.fail(id, "ui_failed"));
    }

    void showAchievements(String id) {
        if (!ready(id)) return;
        PlayGames.getAchievementsClient(studio.activity).getAchievementsIntent()
                .addOnSuccessListener(intent -> { studio.activity.startActivityForResult(intent, RC_UI); studio.ok(id, null); })
                .addOnFailureListener(e -> studio.fail(id, "ui_failed"));
    }

    void saveSnapshot(String data, String description, String id) {
        if (!cfg.optBoolean("cloudSave", true)) { studio.fail(id, "cloud_save_off"); return; }
        if (!ready(id)) return;
        SnapshotsClient client = PlayGames.getSnapshotsClient(studio.activity);
        client.open(SNAPSHOT, true, SnapshotsClient.RESOLUTION_POLICY_MOST_RECENTLY_MODIFIED)
                .addOnSuccessListener(result -> {
                    Snapshot s = result.getData();
                    if (s == null) { studio.fail(id, "conflict"); return; }
                    s.getSnapshotContents().writeBytes(data.getBytes(StandardCharsets.UTF_8));
                    SnapshotMetadataChange change = new SnapshotMetadataChange.Builder()
                            .setDescription(description == null || description.isEmpty() ? "Progress" : description).build();
                    client.commitAndClose(s, change)
                            .addOnSuccessListener(m -> studio.ok(id, null))
                            .addOnFailureListener(e -> studio.fail(id, "commit_failed"));
                })
                .addOnFailureListener(e -> studio.fail(id, "open_failed"));
    }

    void loadSnapshot(String id) {
        if (!cfg.optBoolean("cloudSave", true)) { studio.fail(id, "cloud_save_off"); return; }
        if (!ready(id)) return;
        SnapshotsClient client = PlayGames.getSnapshotsClient(studio.activity);
        client.open(SNAPSHOT, true, SnapshotsClient.RESOLUTION_POLICY_MOST_RECENTLY_MODIFIED)
                .addOnSuccessListener(result -> {
                    Snapshot s = result.getData();
                    if (s == null) { studio.fail(id, "conflict"); return; }
                    try {
                        String text = new String(s.getSnapshotContents().readFully(), StandardCharsets.UTF_8);
                        client.discardAndClose(s);
                        studio.ok(id, Studio.obj("data", text));
                    } catch (IOException e) {
                        studio.fail(id, "read_failed");
                    }
                })
                .addOnFailureListener(e -> studio.fail(id, "open_failed"));
    }
}
