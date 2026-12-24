// Chụp các thời điểm chính của câu chuyện để phê bình thẩm mỹ.
// Dùng: node tests/shoot.mjs <thư mục> <rộngxcao[@m]> <mốc,...>   (cần `npm run dev -- --port 5188`)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [dir = 'tests/shots', size = '1440x900', list = 'all'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const mobile = size.endsWith('@m');
const [w, h] = size.replace('@m', '').split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
const p = await ctx.newPage();
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 900)); });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto('http://localhost:5188/');
await p.waitForFunction(() => window.__letter, null, { timeout: 40000 });
await p.waitForTimeout(400);
const want = (n) => list === 'all' || list.split(',').includes(n);
const shot = async (n) => { if (want(n)) { await p.waitForTimeout(350); await p.screenshot({ path: `${dir}/${size.replace('@m', 'm')}-${n}.png` }); } };
const phase = (n) => p.waitForFunction((x) => __letter.director.phase === x, n, { timeout: 25000 });
// Đứng hình tại một mốc thời gian của timeline chính.
const at = async (t) => { await p.evaluate((x) => { const l = __letter.director.tl; l.pause(); l.time(x, false); }, t); };
const go = () => p.evaluate(() => __letter.director.tl.play());
const end = () => p.evaluate(() => { const l = __letter.director.tl; l.play(); l.totalTime(l.duration(), false); });
for (const [n, t] of [['a1', 2.2], ['a2', 3], ['a3', 3.8], ['a4', 4.6], ['a5', 5.6], ['a6', 8.8], ['a7', 9.9], ['a8', 10.4]]) if (want(n)) { await at(t); await shot(n); }
await end(); await phase('sealed'); await p.waitForTimeout(1300); await shot('b0');
await p.evaluate(() => __letter.director.open());
for (const [n, t] of [['b1', 1.3], ['b2', 2.9], ['b3', 4.3], ['b4', 5.3]]) if (want(n)) { await at(t); await shot(n); }
await end(); await phase('reading');
if (want('c1')) { await at(6); await shot('c1'); }
await end(); await p.waitForTimeout(900); await shot('c2');
await p.evaluate(() => __letter.director.foldLetter());
for (const [n, t] of [['d1', 1.1], ['d2', 2.4], ['d3', 3.6], ['d4', 4.9], ['d5', 5.7], ['d6', 6.5], ['d7', 7.6]]) if (want(n)) { await at(t); await shot(n); }
await end(); await phase('flight');
for (const [n, t] of [['e1', 1.6], ['e2', 4], ['e3', 6], ['e4', 9.2], ['e5', 11.4], ['e6', 13]]) if (want(n)) { await at(t); await shot(n); }
await end(); await phase('wonderland'); await p.waitForTimeout(2600); await shot('f0');
if (list === 'all' || /f[1-9]/.test(list)) {
  const gifts = p.locator('#spots button');
  for (let i = 0; i < 5; i++) {
    await gifts.nth(2 + i).click();
    await p.waitForTimeout(i === 2 || i === 3 ? 4500 : 2300);
    await shot(`f${i + 1}`);
  }
  await p.locator('#tag-close').click();
  await p.waitForTimeout(9000); await shot('f6');
}
console.log(await p.evaluate(() => { const r = __letter.stage.renderer; const e = r.getContext().getExtension('WEBGL_debug_renderer_info'); return JSON.stringify({ gpu: r.getContext().getParameter(e.UNMASKED_RENDERER_WEBGL), tris: r.info.render.triangles, scale: __letter.stage.scale, overflow: document.documentElement.scrollWidth > innerWidth }); }));
await b.close();
