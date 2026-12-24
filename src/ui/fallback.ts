import { GIFTS, LETTER, LINES } from '../content';

/** Bản đọc bằng HTML khi thiết bị không dựng được 3D. Nội dung đầy đủ như bản chính. */
export function showFallback(app: HTMLElement) {
  if (document.getElementById('fallback')) return;
  document.getElementById('loading')?.remove();
  document.getElementById('story')?.setAttribute('hidden', '');
  document.getElementById('controls')?.setAttribute('hidden', '');
  const root = document.createElement('div');
  root.id = 'fallback';
  const page = document.createElement('div');
  page.className = 'page';

  const rows = Array.from({ length: 9 }, (_, i) => {
    const y = 44 + i * 22, w = 14 + i * 9.5;
    return `<path d="M110 ${y - 16}L${110 - w} ${y + 20}Q110 ${y + 6} ${110 + w} ${y + 20}Z" fill="${i % 2 ? '#1c4635' : '#235541'}"/>`;
  }).join('');
  const lights = Array.from({ length: 22 }, (_, i) => {
    const r = Math.floor(i / 2.6), y = 58 + r * 22, w = (14 + r * 9.5) * 0.74;
    return `<circle cx="${(110 + Math.sin(i * 2.4) * w).toFixed(1)}" cy="${y}" r="2.6" fill="${i % 4 ? '#ffd08a' : '#c8475a'}"/>`;
  }).join('');
  page.innerHTML = `<svg class="pine" viewBox="0 0 220 290" aria-hidden="true"><path d="M103 236h14v50h-14z" fill="#2a1c14"/>${rows}${lights}<path d="M110 4l6.500 14 15.200 1.700-11.300 10.300 3.200 15L110 37.300 96.400 45l3.200-15-11.300-10.300 15.200-1.700z" fill="#e2b873"/></svg>`;

  const article = document.createElement('article');
  for (const b of LETTER) {
    const p = document.createElement('p');
    p.className = b.kind;
    p.textContent = b.text;
    article.append(p);
  }
  const h = document.createElement('h2');
  h.textContent = LINES.title;
  page.append(article, h);
  for (const g of GIFTS) {
    const d = document.createElement('details');
    const s = document.createElement('summary');
    const p = document.createElement('p');
    s.textContent = g.name;
    p.textContent = g.wish;
    d.append(s, p);
    page.append(d);
  }
  root.append(page);
  app.append(root);
}
