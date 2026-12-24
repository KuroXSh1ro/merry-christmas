// Đi hết câu chuyện trên bản đóng gói, tốc độ thật, chỉ bằng thao tác của người xem.
// Dùng: npm run build && node tests/prod.mjs [rộngxcao[@m]]
import { chromium } from 'playwright-core';
import { preview } from 'vite';
const size = process.argv[2] ?? '1440x900';
const mobile = size.endsWith('@m');
const [width, height] = size.replace('@m', '').split('x').map(Number);
const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 3 : 1 });
  page.setDefaultTimeout(20000);
  const problems = [], outside = [];
  let bytes = 0;
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('request', (r) => { if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  page.on('response', async (r) => { bytes += (await r.body().catch(() => '')).length; });
  const phase = (n) => page.waitForFunction((x) => document.getElementById('app').dataset.phase === x, n);
  const tap = async (sel) => {
    const b = await page.locator(sel).boundingBox();
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await (mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  };
  const t0 = Date.now(), log = {};
  const mark = (k) => { log[k] = +((Date.now() - t0) / 1000).toFixed(1); };
  await page.goto(url);
  await phase('arrival'); mark('bắt đầu');
  await phase('sealed'); mark('thư dừng lại');
  await page.waitForTimeout(1500); await tap('#primary');
  await phase('reading'); mark('đọc thư');
  await page.waitForTimeout(1200); await tap('#primary');
  await page.waitForTimeout(1200); await tap('#primary');
  await phase('folding'); mark('gấp thư');
  await phase('flight'); mark('sao bay');
  await phase('wonderland'); mark('cây thông');
  await page.waitForTimeout(1500);
  const spots = await page.locator('#spots button').count();
  console.log(size, { ...log, spots, KB: Math.round(bytes / 1024), outside, problems, hook: await page.evaluate(() => '__letter' in window) });
  if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/prod-${size.replace('@', '-')}.png` });
  if (problems.length || outside.length || spots !== 7) code = 1;
} catch (e) { console.error(size, String(e)); code = 1; } finally { await browser.close(); await server.close(); }
process.exit(code);
