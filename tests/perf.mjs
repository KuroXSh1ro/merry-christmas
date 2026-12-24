// Đo nhịp khung hình thật ở tốc độ thường. Dùng: node tests/perf.mjs <rộngxcao[@m]> [low] [cpu=4]
import { chromium } from 'playwright-core';
const [size = '1920x1080', ...flags] = process.argv.slice(2);
const mobile = size.endsWith('@m');
const [w, h] = size.replace('@m', '').split('x').map(Number);
const args = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'];
if (flags.includes('low')) args.push('--force_low_power_gpu');
const b = await chromium.launch({ channel: 'chrome', args });
const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mobile ? 3 : 1, isMobile: mobile, hasTouch: mobile });
const p = await ctx.newPage();
const cpu = flags.find((f) => f.startsWith('cpu='));
if (cpu) await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: +cpu.slice(4) });
const t0 = Date.now();
await p.goto('http://localhost:5188/');
await p.waitForFunction(() => window.__letter?.director.phase === 'arrival', null, { timeout: 60000 });
const boot = Date.now() - t0;
await p.evaluate(() => {
  window.log = {}; let last = performance.now();
  const f = (t) => { const k = __letter.director.phase; (log[k] ??= []).push(t - last); last = t; requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
const phase = (n) => p.waitForFunction((x) => __letter.director.phase === x, n, { timeout: 60000 });
await p.waitForTimeout(7000);
await p.evaluate(() => document.querySelector('#skip').click());
await phase('sealed'); await p.waitForTimeout(600);
await p.evaluate(() => document.querySelector('#primary').click());
await phase('reading'); await p.waitForTimeout(700);
await p.evaluate(() => { __letter.director.foldLetter(); });
await phase('wonderland'); await p.waitForTimeout(3000);
await p.evaluate(() => document.querySelectorAll('#spots button').forEach((x, i) => i > 1 && x.click()));
await p.waitForTimeout(6000);
console.log(size, flags.join(' '), await p.evaluate((boot) => {
  const s = __letter.stage, r = s.renderer, g = r.getContext();
  r.info.autoReset = false; r.info.reset(); s.composer.render(0.016);
  const out = { gpu: g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL).slice(0, 60), boot, scale: +s.scale.toFixed(2), dpr: +s.pixelRatio.toFixed(2), calls: r.info.render.calls, tris: r.info.render.triangles };
  for (const [k, v] of Object.entries(log)) { const q = v.slice(3).sort((a, b) => a - b); if (q.length > 20) out[k] = `fps ${(1000 / (q.reduce((a, b) => a + b, 0) / q.length)).toFixed(0)}, p95 ${q[Math.floor(q.length * 0.95)].toFixed(0)}ms, max ${q.at(-1).toFixed(0)}ms`; }
  return out;
}, boot));
await b.close();
