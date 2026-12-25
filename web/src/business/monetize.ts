// Ads and in-app purchases through the studio core (studio-android: AdMob + UMP consent + Google Play Billing),
// reached via src/studio/bridge.ts. In a browser (the iPhone test build) none of this exists, so every
// ad/purchase button is simply hidden and the game plays exactly the same.
import type { Game } from '../core/game';
import { hasStudio, startStudio, studio, onStudio, studioState } from '../studio/bridge';

export type ProductId = 'remove_ads' | 'starter_bundle' | 'cash_small' | 'cash_medium' | 'cash_large' | 'luxury_decor_pack' | 'owner_style_pack';
export interface Product { id: ProductId; kind: 'consumable' | 'one_time'; cash?: number; fallbackPrice: string; icon: string; }
export const PRODUCTS: Product[] = [
  { id: 'starter_bundle', kind: 'one_time', cash: 200000, fallbackPrice: '$1.99', icon: '🎁' },
  { id: 'remove_ads', kind: 'one_time', fallbackPrice: '$0.99', icon: '🚫' },
  { id: 'luxury_decor_pack', kind: 'one_time', fallbackPrice: '$0.99', icon: '💎' },
  { id: 'owner_style_pack', kind: 'one_time', fallbackPrice: '$0.99', icon: '👔' },
  { id: 'cash_small', kind: 'consumable', cash: 100000, fallbackPrice: '$0.99', icon: '💵' },
  { id: 'cash_medium', kind: 'consumable', cash: 200000, fallbackPrice: '$1.99', icon: '💰' },
  { id: 'cash_large', kind: 'consumable', cash: 1000000, fallbackPrice: '$4.99', icon: '🏦' },
];
export const isNative = hasStudio;

// Owned one-time products live on the device (they belong to the Google account, not to one save slot).
const OWN_KEY = 'whot_owned'; const PENDING_KEY = 'whot_pending_cash';
const read = (k: string, d: any) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (k: string, v: any) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
let owned = new Set<string>(read(OWN_KEY, []));
const prices: Record<string, string> = {};
let game: Game | null = null; const listeners = new Set<() => void>();
let privacyRequired = false;
let onToast: (text: string, kind: 'good' | 'bad' | 'info') => void = () => {};
let tr: (k: string, p?: any) => string = (k) => k;

export function owns(id: ProductId) { return owned.has(id); }
export function adsRemoved() { return owned.has('remove_ads') || owned.has('starter_bundle') || !!game?.s.removeAds; }
export function decorOwned() { return owned.has('luxury_decor_pack') || owned.has('starter_bundle'); }
export function styleOwned() { return owned.has('owner_style_pack'); }
export function priceOf(id: ProductId) { return prices[id] || PRODUCTS.find((p) => p.id === id)!.fallbackPrice; }
export function onStoreChange(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn); }
const changed = () => listeners.forEach((f) => f());

/** Called once at boot with the toast and translate functions (keeps this module free of UI imports). */
export function initMonetize(toast: typeof onToast, translate: typeof tr) {
  onToast = toast; tr = translate;
  if (!hasStudio()) return;
  onStudio('owned', (d) => handle({ type: 'owned', list: ids(d.products) }));
  onStudio('purchase', (d) => handle({ type: 'purchase', id: d.productId }));
  onStudio('consent', (d) => { privacyRequired = !!d.privacyOptionsRequired; changed(); });
  onStudio('ready', (d) => { privacyRequired = !!d.privacyOptionsRequired || privacyRequired; loadPrices(); });
  startStudio();
}
const ids = (list: any): string[] => (Array.isArray(list) ? list : []).map((x: any) => typeof x === 'string' ? x : x?.productId).filter(Boolean);
async function loadPrices() {
  const r = await studio<{ products: any[] }>('billing.products');
  for (const p of r?.products ?? []) if (p.price) prices[p.productId] = p.price;
  changed();
}
/** The game currently loaded (cash packs go into it; pending cash waits until one is loaded). */
export function bindGame(g: Game | null) {
  game = g; if (!g || g.s.slot < 0) return;
  syncOwnedIntoSave();
  const pending: number = read(PENDING_KEY, 0);
  if (pending > 0) { write(PENDING_KEY, 0); g.addMoney(pending); onToast(tr('store.cashAdded', { m: pending.toLocaleString() }), 'good'); }
}
function syncOwnedIntoSave() {
  const g = game; if (!g || g.s.slot < 0) return;
  if (owned.has('remove_ads') || owned.has('starter_bundle')) g.s.removeAds = true;
  if (decorOwned()) for (const id of PREMIUM_DECOR()) if (!g.s.shopOwned.includes(id)) g.s.shopOwned.push(id);
  g.emit('cosmetics');
}
let PREMIUM_DECOR: () => string[] = () => [];
export function setPremiumDecorList(fn: () => string[]) { PREMIUM_DECOR = fn; }

function grantCash(n: number) {
  if (game && game.s.slot >= 0) { game.addMoney(n); onToast(tr('store.cashAdded', { m: n.toLocaleString() }), 'good'); }
  else { write(PENDING_KEY, read(PENDING_KEY, 0) + n); onToast(tr('store.cashPending'), 'good'); }
}
function handle(e: any) {
  switch (e.type) {
    case 'products': for (const p of e.list ?? []) if (p.price) prices[p.id] = p.price; changed(); break;
    case 'owned': for (const id of e.list ?? []) owned.add(id); write(OWN_KEY, [...owned]); syncOwnedIntoSave(); changed(); break;
    case 'purchase': {
      const p = PRODUCTS.find((x) => x.id === e.id); if (!p) break;
      if (p.kind === 'one_time') {
        const isNew = !owned.has(p.id); owned.add(p.id); write(OWN_KEY, [...owned]);
        if (isNew && p.cash) grantCash(p.cash);
        syncOwnedIntoSave(); if (isNew) onToast(tr('store.thanks'), 'good');
      } else if (p.cash) grantCash(p.cash);
      game?.emit('money', 0); changed(); break;
    }
  }
}

export async function buy(id: ProductId) {
  if (!isNative()) { onToast(tr('store.androidOnly'), 'info'); return; }
  const r = await studio<{ purchased: boolean; reason?: string }>('billing.buy', { productId: id });
  if (!r) onToast(tr('store.failed'), 'bad');
  else if (!r.purchased && r.reason && r.reason !== 'cancelled') onToast(r.reason === 'pending' ? tr('store.pending') : tr('store.failed'), r.reason === 'pending' ? 'info' : 'bad');
}
export function restore() { if (isNative()) studio('billing.restore'); }
export function rewardedAvailable() { return isNative(); }
/** Show a rewarded ad; resolves true only if the player watched it to the end. */
export async function showRewarded(tag: string): Promise<boolean> {
  if (!isNative()) return false;
  const r = await studio<{ rewarded: boolean }>('ads.rewarded', { placement: tag });
  if (!r?.rewarded) onToast(tr('ads.notReady'), 'info');
  return !!r?.rewarded;
}
// Interstitials: rare, only at a natural break (after the wedding report), never in the first in-game days,
// at most one every 3 in-game days; the studio core adds its own floor (4 real minutes, never in the first
// session or the tutorial) and never shows one to players who removed ads.
let lastDay = -99;
export function maybeInterstitial(day: number) {
  if (!isNative() || adsRemoved() || day < 3 || day - lastDay < 3) return;
  lastDay = day; studio('ads.interstitial', { placement: 'after_report' });
}
export function privacyOptionsRequired() { return isNative() && (privacyRequired || !!studioState.privacyOptionsRequired); }
export function showPrivacyOptions() { studio('consent.showPrivacyOptions'); }
