// Launch features: Google's rating popup, sharing wedding photos, the optional daily reminder, earnings while away.
// On Android they go through window.NativeExtras; in a browser they fall back gracefully (or do nothing).
import type { Game } from '../core/game';
import { L } from '../core/i18n';
import { plotIncome } from './plots';

const NX = (): any => (window as any).NativeExtras;
export const hasNative = () => { try { return !!NX(); } catch { return false; } };
const flag = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const setFlag = (k: string, v = '1') => { try { localStorage.setItem(k, v); } catch {} };

/** Ask for a rating once, after a wonderful wedding (90%+), never in the first weddings. Google limits it too. */
export function maybeAskReview(g: Game, happiness: number) {
  if (!hasNative() || happiness < 90 || g.s.history.length < 3 || flag('whot_review_asked')) return;
  setFlag('whot_review_asked'); setTimeout(() => { try { NX().requestReview(); } catch {} }, 1200);
}

/** Share a wedding photo with a caption (WhatsApp, Instagram, ...). */
export async function sharePhoto(photo: string | undefined, text: string) {
  if (hasNative()) { try { NX().shareImage(photo ?? '', text); } catch {} return; }
  try {
    const nav = navigator as any;
    if (photo && nav.canShare) { const blob = await (await fetch(photo)).blob(); const file = new File([blob], 'wedding.jpg', { type: 'image/jpeg' }); if (nav.canShare({ files: [file] })) { await nav.share({ files: [file], text }); return; } }
    if (nav.share) { await nav.share({ text }); return; }
  } catch { return; }
  if (photo) { const a = document.createElement('a'); a.href = photo; a.download = 'wedding.jpg'; document.body.append(a); a.click(); a.remove(); }
}

// ---- Daily reminder (one notification, about 22 hours after the player last left the game) ----
export function remindersWanted(g: Game) { return g.s.settings.reminders !== false && hasNative(); }
export function notificationsAllowed() { try { return hasNative() && !!NX().notificationsAllowed(); } catch { return false; } }
export function askNotifications() { try { NX().askNotifications(); } catch {} }
export function scheduleReminder(g: Game, tr: (k: string, p?: any) => string) {
  if (!remindersWanted(g) || g.s.slot < 0) return;
  const next = g.s.bookings.filter((b) => b.date >= g.s.day).sort((a, b) => a.date - b.date)[0];
  const text = next ? tr('remind.wedding', { n: L(next.req.groom) + ' & ' + L(next.req.bride) }) : tr('remind.gift');
  try { NX().scheduleReminder(tr('remind.title'), text, 22 * 60); } catch {}
}
export function cancelReminder() { try { NX()?.cancelReminder(); } catch {} }

// ---- Earnings while away: side businesses keep working while the game is closed (capped) ----
export function offlineEarnings(g: Game): { amount: number; hours: number } | null {
  const away = Date.now() - (g.s.savedAt || Date.now()); if (away < 10 * 60 * 1000) return null;
  let daily = 0; g.s.halls.forEach((h, i) => { if (!h.owned) return; for (const id in h.plots) if (h.plots[id] > 0) daily += plotIncome(g, i, id); });
  if (daily <= 0) return null;
  const hours = Math.min(8, away / 3.6e6); const amount = Math.round((daily * hours) / 8); // 8 hours away = one day of business income, at most
  return amount > 0 ? { amount, hours } : null;
}
