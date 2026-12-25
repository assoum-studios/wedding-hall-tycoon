// Composes designed Play screenshots ("Planner's Desk" frame) from raw game captures.
// Usage: node store/tools/compose.cjs <rawDir> <outDir> <kind: phone|tablet-7|tablet-10> <prefix>
// Needs the fonts from web/node_modules/@fontsource. Captions below; images in the order of SHOTS.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const [raw, out, kind, prefix] = process.argv.slice(2);
const SIZES = { phone: [1080, 1920], 'tablet-7': [1200, 1920], 'tablet-10': [1600, 2560] };
const SHOTS = [
  ['07-day', 'YOUR HALL', 'Run the wedding hall<br>of your dreams'],
  ['09-meeting', 'CLIENT MEETINGS', 'Meet every couple,<br>hear every wish'],
  ['10-invoice', 'THE INVOICE', 'Set your price.<br>Close the deal.'],
  ['12-planning', 'THE PLAN', 'Plan every detail<br>of the big day'],
  ['08-bookings', 'BOOKINGS', 'Book couples,<br>fill your calendar'],
  ['15-night-arrive', 'THE WEDDING NIGHT', 'Run the big night<br>live'],
  ['16-night-dinner', 'ON THE FLOOR', 'Fix problems before<br>the guests notice'],
  ['19-report', 'SPECIAL REQUESTS', 'Say yes to the<br>couple\'s wishes'],
];
const data = (file, mime) => `data:${mime};base64,` + fs.readFileSync(file).toString('base64');
const font = (f) => data(path.resolve(__dirname, '../../web/node_modules/@fontsource', f), 'font/woff2');
(async () => {
  const [W, H] = SIZES[kind]; const k = W / 1080;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: W, height: H } });
  fs.mkdirSync(out, { recursive: true });
  let i = 0;
  // Tablet capture 19 caught a problem bubble instead of a special request.
  const OVERRIDE = kind === 'phone' ? {} : { '19-report': ['ON THE FLOOR', 'Every night has<br>its surprises'] };
  for (const [file, label0, cap0] of SHOTS) {
    const [label, cap] = OVERRIDE[file] ?? [label0, cap0];
    const src = path.join(raw, `${prefix}-${file}.png`); if (!fs.existsSync(src)) { console.log('missing', src); continue; }
    i++; const tilt = i % 2 ? -1.2 : 1.2; const imgW = Math.round(W * (kind === 'phone' ? 0.74 : 0.8));
    const html = `<!doctype html><html><head><style>
@font-face{font-family:PF;src:url(${font('playfair-display/files/playfair-display-latin-800-normal.woff2')})}
@font-face{font-family:OS;src:url(${font('oswald/files/oswald-latin-600-normal.woff2')})}
*{margin:0;box-sizing:border-box}
body{width:${W}px;height:${H}px;overflow:hidden;background:radial-gradient(120% 80% at 50% 0%,#8e2a47 0%,#5a1428 55%,#3a0c1b 100%);display:flex;flex-direction:column;align-items:center}
.lab{margin-top:${70*k}px;font:600 ${30*k}px OS;letter-spacing:.32em;color:#e6c67a}
.rule{width:${180*k}px;height:${2*k}px;background:linear-gradient(90deg,transparent,#e6c67a,transparent);margin:${18*k}px 0}
h1{font:800 ${78*k}px/1.08 PF;color:#fbf7ef;text-align:center;text-shadow:0 ${4*k}px ${18*k}px rgba(0,0,0,.35)}
.card{margin-top:${44*k}px;background:#fbf7ef;padding:${16*k}px;border-radius:${18*k}px;transform:rotate(${tilt}deg);box-shadow:0 ${30*k}px ${60*k}px rgba(0,0,0,.45);position:relative}
.card:before{content:"";position:absolute;inset:${6*k}px;border:${2*k}px solid #b98e3e;border-radius:${14*k}px;pointer-events:none}
.card img{display:block;width:${imgW}px;border-radius:${10*k}px}
.seal{position:absolute;${i % 2 ? 'right' : 'left'}:${-30*k}px;top:${-34*k}px;width:${96*k}px;height:${96*k}px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#c0405f,#7e1f3a 60%,#561226);box-shadow:0 ${6*k}px ${14*k}px rgba(0,0,0,.4),inset 0 0 0 ${8*k}px rgba(255,255,255,.08);display:grid;place-items:center;font:800 ${40*k}px PF;color:#f3d9a0}
</style></head><body><div class="lab">${label}</div><div class="rule"></div><h1>${cap}</h1>
<div class="card"><div class="seal">W</div><img src="${data(src, 'image/png')}"></div></body></html>`;
    await p.setContent(html); await p.waitForLoadState('networkidle'); await p.evaluate(() => document.fonts.ready);
    const dst = path.join(out, String(i).padStart(2, '0') + '.png'); await p.screenshot({ path: dst }); console.log(dst);
  }
  await b.close();
})();
