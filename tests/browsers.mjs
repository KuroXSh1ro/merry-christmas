// Đi hết câu chuyện trên nhiều trình duyệt, khi trình duyệt bị ghìm 30 khung/giây. Cần dev server ở cổng 5188.
// Dùng: node tests/browsers.mjs [edge chrome firefox webkit iphone]   (npx playwright-core install firefox webkit)
import { chromium, firefox, webkit, devices } from 'playwright-core';
const url = process.env.URL ?? 'http://localhost:5188/';
const gpu = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'];
const desk = { viewport: { width: 1920, height: 945 } };
const all = {
  edge: [chromium, { channel: 'msedge', args: gpu }, desk], chrome: [chromium, { channel: 'chrome', args: gpu }, desk],
  firefox: [firefox, {}, desk], webkit: [webkit, {}, desk], iphone: [webkit, {}, devices['iPhone 14']],
};
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(all);
// Cảnh báo riêng của Firefox: phép thử WebGL2 lúc mở trang, tiện ích không bắt buộc, gợi ý tốc độ.
const HARMLESS = /context was lost|KHR_parallel_shader_compile|WebGL warning: .*lazy initialization|no further warnings will be reported|WEBGL_debug_renderer_info is deprecated/;
let failed = 0;
await Promise.all(names.map(async (name) => {
  const [type, launch, ctx] = all[name];
  const b = await type.launch(launch); const errors = []; let step = 'mở trang';
  const kill = setTimeout(() => b.close(), 75000);
  try {
    const p = await (await b.newContext(ctx)).newPage(); p.setDefaultTimeout(45000);
    p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !(name === 'firefox' && HARMLESS.test(m.text()))) errors.push(m.text().slice(0, 160)); }); p.on('pageerror', (e) => errors.push(String(e)));
    await p.goto(url);
    await p.waitForFunction(() => window.__letter?.director.phase === 'arrival' || document.querySelector('#fallback, .fallback'));
    const info = await p.evaluate(() => { if (!window.__letter) return null; const g = __letter.stage.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER).slice(0, 48); });
    if (!info) throw new Error('rơi về bản dự phòng');
    await p.evaluate(() => __letter.gsap.ticker.fps(30));
    const at = (n) => { step = n; return p.waitForFunction((x) => __letter.director.phase === x, n); };
    const net = () => p.evaluate(() => +(__letter.stage.canvas.width / innerWidth / Math.min(devicePixelRatio, 2)).toFixed(2));
    await at('sealed'); const sealed = await net();
    const r = await p.locator('#primary').boundingBox(); await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    await at('reading'); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('#primary').click()); await p.waitForTimeout(700);
    const reading = await net(); if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/br-${name}-1.png` });
    const music = await p.evaluate(() => `${__letter.sound.playing}/${__letter.sound.ctx?.state}`);
    await p.evaluate(() => { __letter.gsap.ticker.fps(240); __letter.gsap.globalTimeline.timeScale(3); document.querySelector('#primary').click(); });
    await at('wonderland'); await p.waitForTimeout(1500); const tree = await net();
    // Chữ không dấu và có dấu đều phải dùng đúng font viết tay, kể cả khi vẽ trong canvas.
    const font = await p.evaluate(() => { const g = document.createElement('canvas').getContext('2d'); return ["'Charm'", "'Old Standard TT'", "italic 'Old Standard TT'"].every((f) => ['Merry Christmas', 'ạ ử ế đ ư'].every((t) => { const it = f.startsWith('italic') ? 'italic ' : '', n = f.replace('italic ', ''); g.font = `${it}40px ${n}, monospace`; const a = g.measureText(t).width; g.font = `${it}40px monospace`; return Math.abs(a - g.measureText(t).width) > 2; })); });
    const spots = await p.locator('#spots button').count(); if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/br-${name}-2.png` });
    const good = reading >= 0.99 && font && spots === 7 && !errors.length; if (!good) failed++;
    console.log(good ? 'ĐẠT ' : 'HỎNG', name, b.version(), JSON.stringify({ sealed, reading, tree, music, font, spots, errors: errors.slice(0, 3), info }));
  } catch (e) { failed++; console.log('HỎNG', name, 'ở bước', step, String(e).slice(0, 160), errors.slice(0, 3)); }
  clearTimeout(kill); await b.close();
}));
process.exit(failed ? 1 : 0);
