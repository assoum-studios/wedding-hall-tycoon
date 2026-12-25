package com.assoumstudios.weddinghalltycoon;

import android.app.Activity;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.assoumstudios.studio.Studio;
import org.json.JSONObject;

/**
 * window.StudioBridge: the game's line to the studio's shared Android core (studio-android):
 * consent, ads, purchases, Play Games, Firebase, rating, in-app update, haptics.
 * JS -> Studio.call(method, argsJson, id); Studio events -> window.__studioEvent(type, data).
 * Only our own bundled page (appassets.androidplatform.net) is ever loaded into the WebView.
 */
final class StudioBridge {
    private final Activity activity;
    private final WebView web;

    StudioBridge(Activity activity, WebView web) { this.activity = activity; this.web = web; }

    @JavascriptInterface
    public void init(String resolvedConfigJson) {
        activity.runOnUiThread(() -> Studio.get().init(activity, resolvedConfigJson, this::deliver));
    }

    @JavascriptInterface
    public void call(String method, String argsJson, String requestId) {
        activity.runOnUiThread(() -> Studio.get().call(method, argsJson, requestId));
    }

    private void deliver(String type, String json) {
        String data = json == null || json.isEmpty() ? "{}" : json;
        String js = "window.__studioEvent&&window.__studioEvent(" + JSONObject.quote(type) + "," + data + ")";
        web.post(() -> web.evaluateJavascript(js, null));
    }
}
