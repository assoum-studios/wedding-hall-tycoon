package com.assoumstudios.studio;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Google Play Billing. Products come from game.config.json → billing.
 * Sends "purchase" {productId, consumable, grants} once per purchase (the engine applies
 * the grants and saves), and "owned" {products: [...]} for restore.
 */
final class Billing {
    private final Studio studio;
    private final Map<String, JSONObject> catalog = new HashMap<>(); // productId -> {consumable, grants, kind}
    private final Map<String, ProductDetails> details = new HashMap<>();
    private BillingClient client;
    private boolean ready;
    private String pendingBuyId;

    Billing(Studio studio) {
        this.studio = studio;
        JSONObject b = studio.config.optJSONObject("billing");
        if (b == null) return;
        JSONObject remove = b.optJSONObject("removeAds");
        if (remove != null && !remove.optString("productId").isEmpty())
            catalog.put(remove.optString("productId"), Studio.obj("kind", "removeAds", "consumable", false,
                    "grants", Studio.obj("removeAds", true)));
        JSONObject starter = b.optJSONObject("starterBundle");
        if (starter != null && !starter.optString("productId").isEmpty())
            catalog.put(starter.optString("productId"), Studio.obj("kind", "starter", "consumable", false,
                    "grants", starter.optJSONObject("grants")));
        JSONArray packs = b.optJSONArray("packs");
        for (int i = 0; packs != null && i < packs.length(); i++) {
            JSONObject p = packs.optJSONObject(i);
            if (p != null && !p.optString("productId").isEmpty())
                catalog.put(p.optString("productId"), Studio.obj("kind", "pack",
                        "consumable", p.optBoolean("consumable", true), "grants", p.optJSONObject("grants")));
        }
    }

    void start() {
        if (catalog.isEmpty()) return;
        client = BillingClient.newBuilder(studio.activity)
                .setListener(this::onPurchasesUpdated)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection()
                .build();
        client.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult r) {
                ready = r.getResponseCode() == BillingClient.BillingResponseCode.OK;
                if (ready) { queryDetails(null); refreshOwned(); }
            }
            @Override public void onBillingServiceDisconnected() { ready = false; }
        });
    }

    void stop() { if (client != null) client.endConnection(); }

    private void queryDetails(Runnable after) {
        List<QueryProductDetailsParams.Product> list = new ArrayList<>();
        for (String id : catalog.keySet())
            list.add(QueryProductDetailsParams.Product.newBuilder().setProductId(id)
                    .setProductType(BillingClient.ProductType.INAPP).build());
        client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(list).build(),
                (result, query) -> studio.runOnMain(() -> {
                    for (ProductDetails d : query.getProductDetailsList()) details.put(d.getProductId(), d);
                    if (after != null) after.run();
                }));
    }

    void products(String id) {
        if (!ready) { studio.fail(id, "billing_unavailable"); return; }
        queryDetails(() -> {
            JSONArray out = new JSONArray();
            for (Map.Entry<String, JSONObject> e : catalog.entrySet()) {
                ProductDetails d = details.get(e.getKey());
                ProductDetails.OneTimePurchaseOfferDetails offer = d == null ? null : d.getOneTimePurchaseOfferDetails();
                out.put(Studio.obj("productId", e.getKey(), "kind", e.getValue().optString("kind"),
                        "available", offer != null, "price", offer == null ? "" : offer.getFormattedPrice(),
                        "title", d == null ? "" : d.getName()));
            }
            studio.ok(id, Studio.obj("products", out));
        });
    }

    void buy(String productId, String id) {
        ProductDetails d = details.get(productId);
        if (!ready || d == null) { studio.fail(id, "product_unavailable"); return; }
        BillingFlowParams params = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(
                        BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d).build()))
                .build();
        pendingBuyId = id;
        BillingResult r = client.launchBillingFlow(studio.activity, params);
        if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) {
            pendingBuyId = null;
            studio.fail(id, "launch_failed:" + r.getResponseCode());
        }
    }

    private void onPurchasesUpdated(BillingResult r, List<Purchase> purchases) {
        studio.runOnMain(() -> {
            String id = pendingBuyId;
            pendingBuyId = null;
            int code = r.getResponseCode();
            if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
                for (Purchase p : purchases) handle(p);
                if (id != null) studio.ok(id, Studio.obj("purchased", true));
            } else if (id != null) {
                studio.ok(id, Studio.obj("purchased", false,
                        "reason", code == BillingClient.BillingResponseCode.USER_CANCELED ? "cancelled" : "error_" + code));
            }
        });
    }

    private void handle(Purchase p) {
        if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) return; // pending: wait for the next update
        for (Purchase.Product product : p.getProductsList()) {
            String productId = product.getProductId();
            JSONObject item = catalog.get(productId);
            if (item == null) continue;
            boolean consumable = item.optBoolean("consumable");
            if (!consumable) entitle(productId, item);
            if (consumable || !p.isAcknowledged()) {
                // Grant once, then consume/acknowledge so Play does not refund it.
                studio.emit("purchase", Studio.obj("productId", productId, "consumable", consumable,
                        "grants", item.optJSONObject("grants"), "orderId", String.valueOf(p.getOrderId())));
                studio.analytics.event("purchase_done", Studio.obj("product", productId));
            }
            if (consumable) {
                client.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), (res, token) -> { });
            } else if (!p.isAcknowledged()) {
                client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder()
                        .setPurchaseToken(p.getPurchaseToken()).build(), res -> { });
            }
        }
    }

    private void entitle(String productId, JSONObject item) {
        JSONObject grants = item.optJSONObject("grants");
        if (grants != null && grants.optBoolean("removeAds")) {
            studio.policy.setRemoveAds(true);
            if (studio.ads != null) studio.ads.removeAdsNow();
        }
        if ("starter".equals(item.optString("kind"))) studio.policy.starterBought();
    }

    void refreshOwned() { if (ready) queryOwned(null); }

    void restore(String id) {
        if (!ready) { studio.fail(id, "billing_unavailable"); return; }
        queryOwned(id);
    }

    private void queryOwned(String id) {
        client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (result, list) -> studio.runOnMain(() -> {
                    JSONArray owned = new JSONArray();
                    for (Purchase p : list) {
                        if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                        handle(p); // also finishes any purchase that was interrupted
                        for (Purchase.Product product : p.getProductsList()) {
                            String productId = product.getProductId();
                            JSONObject item = catalog.get(productId);
                            if (item != null && !item.optBoolean("consumable")) owned.put(productId);
                        }
                    }
                    studio.emit("owned", Studio.obj("products", owned));
                    if (id != null) studio.ok(id, Studio.obj("products", owned));
                }));
    }
}
