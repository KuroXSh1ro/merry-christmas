// Kiểm thử đầu-cuối trên Chrome thật. Cần dev server: `npm run dev -- --port 5188`.
// Dùng: node tests/e2e.mjs [nhóm]   nhóm: desktop | tablet | mobile | logic   (mặc định: tất cả)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const URL = process.env.URL ?? 'http://localhost:5188/';
const OUT = process.env.OUT ?? 'tests/shots';
mkdirSync(OUT, { recursive: true });
const VIEWS = {
  desktop: [[1920, 1080], [1600, 900], [1440, 900], [1366, 768]],
  tablet: [[1024, 768], [820, 1180], [768, 1024]],
  mobile: [[390, 844], [375, 812], [360, 800], [430, 932]],
};
const only = process.argv[2];
const failures = [];
let checks = 0;
const ok = (cond, name) => { checks++; if (!cond) { failures.push(name); console.log('  FAIL', name); } };

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });

async function open(opts = {}, init) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') page.errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  if (init) await page.addInitScript(init);
  page.setDefaultTimeout(12000);
  await page.goto(URL);
  return page;
}
const phase = (p, n) => p.waitForFunction((x) => window.__letter?.director.phase === x, n, { timeout: 20000 });
const speed = (p, k) => p.evaluate((x) => { __letter.gsap.globalTimeline.timeScale(x); }, k);

/** Mọi phần tử đang thấy phải nằm trọn trong màn hình, và nút phải đủ lớn để chạm. */
const audit = (p) => p.evaluate(() => {
  const bad = [];
  if (document.documentElement.scrollWidth > innerWidth) bad.push('tràn ngang');
  const vis = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return r.width > 1 && s.visibility !== 'hidden' && +s.opacity > 0.05 && !e.closest('[hidden], .sr'); };
  for (const e of document.querySelectorAll('#app button, #title h2, #title p, #caption, #verse span, #tag')) {
    if (!vis(e)) continue;
    const r = e.getBoundingClientRect();
    const name = e.id || e.textContent.trim().slice(0, 24) || e.tagName;
    if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) bad.push(`${name} ra ngoài (${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)})`);
    if (e.tagName === 'BUTTON' && (r.width < 44 || r.height < 43.5)) bad.push(`${name} nhỏ ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (e.tagName !== 'BUTTON' && parseFloat(getComputedStyle(e).fontSize) < 15) bad.push(`${name} chữ nhỏ`);
  }
  return bad;
});

async function story(w, h, touch) {
  const id = `${w}x${h}`;
  const p = await open({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch });
  const press = (sel) => (touch ? p.locator(sel).tap() : p.locator(sel).click());
  const look = async (name) => { const b = await audit(p); ok(!b.length, `${id} ${name}: ${b.join('; ')}`); };
  const snap = (n) => p.screenshot({ path: `${OUT}/${id}-${n}.png` });
  await phase(p, 'arrival');
  await speed(p, 3);
  await phase(p, 'sealed'); await p.waitForTimeout(700); await look('phong thư'); await snap('1-sealed');
  // Phong thư trên canvas cũng chạm được, không chỉ nút chữ.
  { const b = await p.locator('#spots button').boundingBox(); const x = b.x + b.width / 2, y = b.y + b.height / 2; if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); }
  await phase(p, 'reading');
  await p.waitForTimeout(400); await press('#primary');
  await p.waitForFunction(() => document.querySelector('#primary').textContent === 'Gấp lá thư' && !document.querySelector('#primary').hidden);
  await p.waitForTimeout(500); await look('nội dung thư'); await snap('2-letter');
  const sheet = await p.evaluate(() => { const { world, director } = __letter; return { px: world.letter.sheet.bodySize, max: director.scroll.max, w: world.letter.sheet.w }; });
  ok(sheet.px >= 16, `${id} cỡ chữ thư ${sheet.px}`);
  ok(sheet.w <= w, `${id} thư rộng hơn màn`);
  await press('#primary'); await phase(p, 'flight'); await p.waitForTimeout(1100); await look('chuyến bay');
  await phase(p, 'wonderland'); await p.waitForTimeout(1300); await look('cây thông'); await snap('3-tree');
  const n = await p.locator('#spots button').count();
  ok(n === 7, `${id} đủ 7 điểm chạm, có ${n}`);
  for (let i = 2; i < 7; i++) {
    const b = p.locator('#spots button').nth(i);
    const r = await b.boundingBox(); const x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y);
    await p.waitForTimeout(500);
    if (i === 3) { await p.waitForTimeout(400); await look('nhãn quà'); await snap('4-gift'); }
  }
  ok((await p.locator('#tag-count').textContent()) === 'Hộp 5 trong 5', `${id} đếm đủ quà`);
  await press('#tag-close');
  await p.waitForFunction(() => __letter.director.finale && !document.querySelector('#again').hidden, null, { timeout: 15000 });
  await p.waitForTimeout(1500); await look('kết'); await snap('5-finale');
  ok(!p.errors.length, `${id} console: ${p.errors.join(' | ')}`);
  console.log(`${id} xong (thư ${sheet.px}px, cuộn ${Math.round(sheet.max)}px)`);
  await p.context().close();
}

async function logic() {
  // Click dồn dập ở mọi giai đoạn không được làm lệch thứ tự.
  const spam = async () => {
    const p = await open({ viewport: { width: 1280, height: 800 } });
    await phase(p, 'arrival'); await speed(p, 3);
    await p.evaluate(() => {
      // Ghi lại mọi lần chuyển phase, không bỏ sót phase ngắn.
      const d = __letter.director; let cur = d.phase; window.seen = [cur];
      Object.defineProperty(d, 'phase', { configurable: true, get: () => cur, set: (v) => { cur = v; seen.push(v); } });
      window.hit = setInterval(() => { const x = Math.random() * innerWidth, y = Math.random() * innerHeight; document.elementFromPoint(x, y)?.click?.();
        const b = document.querySelector('#primary'); if (!b.hidden) { b.click(); b.click(); }
        if (__letter.director.phase === 'wonderland') { clearInterval(window.hit); } }, 25);
      // Không bấm trúng nhóm điều khiển trong phép thử này.
      document.querySelectorAll('#controls button').forEach((b) => { b.style.pointerEvents = 'none'; });
    });
    await phase(p, 'wonderland').catch(async (e) => { throw new Error(e.message.split('\n')[0] + ' | ' + await p.evaluate(() => JSON.stringify([seen, __letter.director.phase, __letter.director.tl.time(), __letter.director.tl.duration(), __letter.director.tl.paused()]))); });
    const seen = await p.evaluate(() => seen.join('>'));
    ok(seen === 'arrival>sealed>opening>reading>folding>flight>wonderland', `thứ tự khi click dồn: ${seen}`);
    await p.evaluate(() => document.querySelectorAll('#controls button').forEach((b) => { b.style.pointerEvents = ''; }));
    await p.evaluate(() => { for (let k = 0; k < 12; k++) document.querySelectorAll('#spots button').forEach((b) => b.click()); });
    await p.waitForTimeout(5000);
    ok(await p.evaluate(() => __letter.director.opened === 5 && __letter.director.finale), 'mở quà dồn dập vẫn đếm đúng 5');
    ok(await p.evaluate(() => __letter.world.gifts.every((g) => g.state.open > 0.95 && Math.abs(g.scale.y - 1) < 0.02)), 'hộp quà về đúng trạng thái mở');
    // Xem lại: mọi thứ trở về ban đầu, bấm nhiều lần không hỏng, không rò tài nguyên.
    const mem = () => p.evaluate(() => { const i = __letter.stage.renderer.info; return [i.memory.geometries, i.memory.textures, i.programs.length]; });
    const before = await mem();
    for (let r = 0; r < 3; r++) {
      await p.evaluate(() => { const b = document.querySelector('#restart'); b.click(); b.click(); b.click(); });
      await phase(p, 'arrival'); await p.waitForTimeout(150);
    }
    const st = await p.evaluate(() => { const d = __letter.director, w = __letter.world; return { opened: d.opened, side: d.side.size, open: w.envelope.open, star: w.tree.star.visible, spots: document.querySelectorAll('#spots button').length, gifts: w.gifts.some((g) => g.opened) }; });
    ok(!st.opened && !st.side && Math.abs(st.open) < 1e-6 && !st.star && !st.spots && !st.gifts, `trạng thái sau khi xem lại ${JSON.stringify(st)}`);
    await phase(p, 'sealed'); await p.waitForTimeout(400); await p.locator('#primary').click(); await phase(p, 'reading'); await phase(p, 'reading');
    const after = await mem();
    ok(after[0] <= before[0] + 2 && after[1] <= before[1] + 3, `rò tài nguyên GPU: ${before} -> ${after}`);
    ok(!p.errors.length, `click dồn, console: ${p.errors.join(' | ')}`);
    await p.context().close(); console.log('logic: click dồn, xem lại xong');
  };
  // Đổi kích thước, xoay màn hình giữa chừng ở từng giai đoạn; tải lại trang.
  const resize = async () => {
    const p = await open({ viewport: { width: 1280, height: 800 } });
    await phase(p, 'arrival'); await speed(p, 3);
    const flip = async (name) => {
      for (const [w, h] of [[390, 844], [844, 390], [1280, 800]]) {
        await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500);
        const b = await audit(p); ok(!b.length, `đổi cỡ ${w}x${h} lúc ${name}: ${b.join('; ')}`);
        if (h === 390) await p.screenshot({ path: `${OUT}/land-${name}.png` });
      }
    };
    await flip('arrival'); await phase(p, 'sealed'); await flip('sealed');
    await p.locator('#primary').click(); await p.waitForTimeout(500); await p.setViewportSize({ width: 700, height: 900 });
    await phase(p, 'reading'); await flip('reading');
    await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(300);
    const y0 = await p.evaluate(() => __letter.world.letter.position.y);
    await p.mouse.move(400, 200); await p.mouse.wheel(0, 300); await p.waitForTimeout(700);
    ok(await p.evaluate((y) => __letter.world.letter.position.y > y + 0.05, y0), 'màn thấp cuộn được thư');
    await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(300);
    await p.locator('#primary').click(); await p.waitForTimeout(700); await p.evaluate(() => __letter.director.foldLetter());
    await phase(p, 'wonderland'); await p.waitForTimeout(600); await flip('wonderland');
    await p.reload(); await phase(p, 'arrival'); ok(true, 'tải lại');
    ok(!p.errors.length, `đổi cỡ, console: ${p.errors.join(' | ')}`);
    await p.context().close(); console.log('logic: đổi kích thước, tải lại xong');
  };
  const sharp = async () => {
    const p = await open({ viewport: { width: 1280, height: 720 } });
    await phase(p, 'sealed');
    const r = await p.evaluate(() => {
      const s = __letter.stage; s.stop();
      const run = (sec, ms) => { const seen = []; for (let t = 0; t < sec * 1000;) { const d = ms(s.scale); s.adapt(d); t += d; seen.push(s.scale); } return seen; };
      const capped = run(60, () => 33.4);                 // trình duyệt ghìm 30 khung/giây
      const weak = run(20, (k) => 8 + 32 * k * k);        // máy yếu thật: hạ độ nét thì nhanh hơn
      const low = s.scale;
      s.crisp = true; const reading = s.canvas.width / innerWidth; s.crisp = false;
      run(20, () => 5); const back = s.scale; s.start();
      return { cappedEnd: capped.at(-1), cappedShare: capped.filter((x) => x < 1).length / capped.length, weakMin: Math.min(...weak), low, reading, back };
    });
    ok(r.cappedEnd === 1 && r.cappedShare < 0.1, `trình duyệt giới hạn 30 fps vẫn nét ${JSON.stringify(r)}`);
    ok(r.weakMin >= 0.7 && r.low < 1, `máy yếu hạ có giới hạn ${JSON.stringify(r)}`);
    ok(r.reading === 1, 'lúc đọc thư luôn đủ nét'); ok(r.back === 1, 'mượt lại thì nét lại');
    ok(!p.errors.length, `độ nét, console: ${p.errors.join(' | ')}`);
    await p.context().close(); console.log('logic: tự chỉnh độ nét xong');
  };
  const calm = async () => {
    const p = await open({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true, isMobile: true });
    // Mặc định: đủ chuyển động kể cả khi hệ thống xin giảm; nút nhạc bật sẵn, chưa phát tiếng nào.
    await p.waitForFunction(() => window.__letter?.director.phase === 'arrival');
    ok(await p.evaluate(() => !__letter.rig.calm && document.querySelector('#motion').textContent === 'Giảm chuyển động'), 'mặc định đủ chuyển động');
    ok(await p.evaluate(() => !__letter.sound.playing && !__letter.sound.ctx && document.querySelector('#music').textContent === 'Tắt nhạc'), 'nhạc bật sẵn, chờ thao tác đầu');
    await p.locator('#motion').tap(); ok(await p.evaluate(() => __letter.rig.calm), 'giảm được chuyển động');
    await p.waitForFunction(() => __letter.sound.ctx?.state === 'running', null, { timeout: 3000 });
    ok(await p.evaluate(() => __letter.sound.playing), 'nhạc cất lên từ thao tác đầu');
    await phase(p, 'sealed'); await p.waitForTimeout(600); await p.keyboard.press('Tab');
    await p.locator('#primary').focus(); await p.keyboard.press('Enter'); await phase(p, 'reading');
    await p.waitForFunction(() => document.querySelector('#primary').textContent === 'Gấp lá thư');
    await p.waitForTimeout(300); await p.keyboard.press('Tab'); await p.locator('#primary').focus(); await p.keyboard.press('Enter');
    await phase(p, 'wonderland'); await p.waitForTimeout(2200);
    // Bàn phím: mở quà, đóng bằng Escape, tiêu điểm quay về hộp quà.
    const g = p.locator('#spots button').nth(2); await g.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.activeElement.id === 'tag'), 'tiêu điểm vào nhãn quà');
    await p.keyboard.press('Escape'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.activeElement.parentElement?.id === 'spots' && document.querySelector('#tag-wrap').hidden), 'Escape đóng và trả tiêu điểm');
    // Nhạc tắt rồi bật lại được. Chuông và sao phản hồi.
    await p.locator('#music').tap(); ok(await p.evaluate(() => !__letter.sound.playing && document.querySelector('#music').textContent === 'Bật nhạc'), 'tắt được nhạc');
    await p.locator('#music').tap(); ok(await p.evaluate(() => __letter.sound.playing && document.querySelector('#music').textContent === 'Tắt nhạc'), 'bật lại được nhạc');
    await p.locator('#spots button').nth(1).tap({ force: true }); await p.waitForTimeout(700);
    ok(await p.evaluate(() => +getComputedStyle(document.querySelector('#whisper')).opacity > 0.5), 'chuông hiện lời nhắn');
    await p.locator('#spots button').nth(0).tap({ force: true }); await p.locator('#music').tap();
    ok(await p.evaluate(() => !__letter.sound.playing), 'chuông không tự bật lại nhạc');
    // Thao tác đầu tiên là tắt nhạc: phải im lặng cả về sau.
    await p.reload(); await p.waitForFunction(() => window.__letter?.director.phase === 'arrival');
    await p.locator('#music').tap(); await p.locator('#motion').tap();
    ok(await p.evaluate(() => !__letter.sound.playing && document.querySelector('#music').textContent === 'Bật nhạc'), 'tắt ngay từ đầu thì không phát');
    ok(!p.errors.length, `giảm chuyển động, console: ${p.errors.join(' | ')}`);
    await p.context().close(); console.log('logic: giảm chuyển động, bàn phím, âm thanh xong');
  };
  const fallback = async () => {
    const p = await open({ viewport: { width: 390, height: 844 } }, () => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : real.call(this, t, ...a); };
    });
    await p.waitForSelector('#fallback article'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.querySelectorAll('#fallback details').length === 5 && document.documentElement.scrollWidth <= innerWidth), 'bản đọc không WebGL');
    await p.screenshot({ path: `${OUT}/fallback.png` });
    ok(!p.errors.length, `fallback console: ${p.errors.join(' | ')}`);
    await p.context().close(); console.log('logic: không WebGL xong');
  };
  await Promise.all(Object.entries({ spam, resize, calm, sharp, fallback }).map(([k, fn]) => guard(k, fn)));
}

const deadline = (name) => new Promise((_, no) => setTimeout(() => no(new Error(`${name} quá 55 giây`)), 55000).unref());
const guard = (name, fn) => Promise.race([fn(), deadline(name)]).catch((e) => { failures.push(`${name}: ${e.message.split('\n')[0]}`); console.log('  FAIL', name, e.message.split('\n')[0]); });
for (const [group, list] of Object.entries(VIEWS)) {
  if (only && only !== group) continue;
  await Promise.all(list.map(([w, h]) => guard(`${w}x${h}`, () => story(w, h, group !== 'desktop'))));
}
if (!only || only === 'logic') await logic();
await browser.close();
console.log(failures.length ? `\n${failures.length} lỗi trên ${checks} phép kiểm:\n- ${failures.join('\n- ')}` : `\nĐạt cả ${checks} phép kiểm.`);
process.exit(failures.length ? 1 : 0);
