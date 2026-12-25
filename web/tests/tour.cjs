// Screenshot tour of every main screen (dev server only). Usage: node tests/tour.cjs <url> <outDir> <lang> <w> <h> [tutorial]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [url, out, lang = 'en', vw = '412', vh = '915', tut = ''] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: +vw, height: +vh } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const tag = `${lang}-${vw}x${vh}`;
  const shot = async (n) => { await page.waitForTimeout(700); await page.screenshot({ path: path.join(out, `${tag}-${n}.png`) }); };
  const closeAll = async () => { for (let i = 0; i < 4; i++) { const c = await page.$('.modal .close'); if (!c) break; await c.click({ force: true }); await page.waitForTimeout(250); } };
  const open = async (sel, n) => { const b = await page.$(sel); if (!b) { console.log('missing', sel); return false; } await b.click({ force: true }); await shot(n); return true; };
  await page.addInitScript((l) => { if (sessionStorage.getItem('t')) return; sessionStorage.setItem('t', '1'); localStorage.clear(); localStorage.setItem('whot_lang', l); localStorage.setItem('whot_quality', 'smooth'); }, lang);
  await page.goto(url + '?fast'); await page.waitForTimeout(4500); await shot('01-title');
  await page.evaluate((tut) => { const d = window.__dev; const s = d.newGameState(0, 'normal', d.defaultOwner('f'), 'Layla', 7); s.money = 48250; if (!tut) { s.tutorial.done = true; } document.querySelectorAll('#ui > .screen').forEach((e) => e.remove()); window.__app.startNew(0, s, true); }, tut);
  await page.waitForTimeout(3500); await page.evaluate(() => document.querySelectorAll('.backdrop').forEach((b) => b.remove()));
  await shot('02-day');
  await open('#btn-bookings', '03-bookings');
  const req = await page.$('[data-req]'); if (req) { await req.click({ force: true }); await page.waitForTimeout(2200); await shot('04-meeting');
    for (let i = 0; i < 6; i++) { const n = await page.$('#meet-next'); if (!n) break; await n.click(); await page.waitForTimeout(250); }
    const inv = await page.$('#meet-invoice'); if (inv) { await inv.click({ force: true }); await shot('05-invoice'); } }
  await closeAll(); await page.evaluate(() => document.querySelectorAll('.backdrop').forEach((b) => b.remove()));
  if (!tut) {
    await open('#btn-office', '06-office'); await closeAll();
    await open('#btn-goals', '07-goals'); await closeAll();
    await open('#btn-phone', '08-phone'); await page.evaluate(() => document.querySelectorAll('.backdrop').forEach((b) => b.remove()));
    await open('#btn-build', '09-studio'); await page.evaluate(() => window.__buildClose && window.__buildClose()); await page.waitForTimeout(500);
    await open('#btn-office', '_'); const st = await page.$('#btn-settings'); if (st) { await st.click({ force: true }); await shot('10-settings'); } await closeAll();
  }
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
})();
