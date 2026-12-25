// Line to the studio's shared Android core (studio-android) through window.StudioBridge (android/.../StudioBridge.java).
// In a browser (the iPhone test build, dev server, tests) there is no bridge: every call resolves to null and
// features that need it stay hidden. Nothing here ever throws into the game.
const found = import.meta.glob('../generated/studio/config.json', { eager: true, import: 'default' });
/** Resolved game.config.json (written by tools/config/studio_config.py generate --engine webview). Empty in plain web builds. */
export const studioConfig: any = Object.values(found)[0] ?? {};

const SB = (): any => (window as any).StudioBridge;
export const hasStudio = () => { try { return !!SB()?.call; } catch { return false; } };

type Handler = (data: any) => void;
const handlers = new Map<string, Set<Handler>>();
const pending = new Map<string, (r: { ok: boolean; data?: any }) => void>();
let next = 0; let started = false;
export let studioState: any = {};

function onEvent(type: string, data: any) {
  if (type === 'result') { const p = pending.get(data?.id); if (p) { pending.delete(data.id); p(data); } return; }
  if (type === 'ready') studioState = data ?? {};
  handlers.get(type)?.forEach((h) => { try { h(data ?? {}); } catch (e) { console.warn(e); } });
}

/** Starts the native core once (consent, ads, billing, Play Games, Firebase). */
export function startStudio() {
  if (started || !hasStudio()) return; started = true;
  (window as any).__studioEvent = onEvent;
  try { SB().init(JSON.stringify(studioConfig)); } catch (e) { console.warn(e); }
}

/** Calls a Studio method; resolves with its data, or null if unavailable or failed. */
export function studio<T = any>(method: string, args: object = {}): Promise<T | null> {
  if (!hasStudio() || !started) return Promise.resolve(null);
  const id = 'w' + (++next);
  return new Promise((resolve) => {
    pending.set(id, (r) => resolve(r.ok ? (r.data ?? {}) : null));
    try { SB().call(method, JSON.stringify(args), id); } catch { pending.delete(id); resolve(null); }
  });
}
export function onStudio(type: 'ready' | 'consent' | 'purchase' | 'owned' | 'signin' | 'updateReady', h: Handler) {
  if (!handlers.has(type)) handlers.set(type, new Set());
  handlers.get(type)!.add(h); return () => handlers.get(type)!.delete(h);
}

/** Play Games: only when enabled with a real app ID (IDs blank = feature hidden). */
export function playGamesOn() { const p = studioConfig.playGames; return hasStudio() && !!p?.enabled && !!p?.appId; }
export function achievementId(key: string) { return playGamesOn() ? (studioConfig.playGames.achievements?.[key] || '') : ''; }
export function unlock(key: string) { if (achievementId(key)) studio('games.unlock', { key }); }
export function submitScore(key: string, score: number) { if (playGamesOn() && studioConfig.playGames.leaderboards?.[key]) studio('games.submitScore', { key, score: Math.floor(score) }); }
/** Analytics: Firebase is off natively when google-services.json is missing; still cheap to call. */
export function track(name: string, params: Record<string, string | number> = {}) { studio('analytics.event', { name, params }); }
