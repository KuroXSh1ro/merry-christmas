import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { seeded } from '../core/shared';

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d')!];
}

export function toTexture(c: HTMLCanvasElement, opts: { srgb?: boolean; repeat?: boolean } = {}): CanvasTexture {
  const t = new CanvasTexture(c);
  if (opts.srgb !== false) t.colorSpace = SRGBColorSpace;
  if (opts.repeat) t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

let fibreCache: CanvasTexture | null = null;
/** Thớ giấy: dùng làm bump cho thư, phong bì và giấy gói quà. */
export function fibre(): CanvasTexture {
  if (fibreCache) return fibreCache;
  const [c, g] = canvas(512, 512);
  const rnd = seeded(5);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * 512, y = rnd() * 512, a = rnd() * 6.28, l = 4 + rnd() * 16;
    g.strokeStyle = rnd() > 0.5 ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.09)';
    g.lineWidth = 0.6 + rnd() * 0.8;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.6) * l * 1.6, y + Math.sin(a + 0.6) * l * 1.6);
    g.stroke();
  }
  return (fibreCache = toTexture(c, { srgb: false, repeat: true }));
}

/** Một cành thông nhỏ vẽ bằng nét, dùng làm hoạ tiết in. */
export function sprig(g: CanvasRenderingContext2D, x: number, y: number, len: number, angle: number, color: string, width = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.5, -len * 0.06, len, 0);
  const n = 11;
  for (let i = 1; i <= n; i++) {
    const u = i / (n + 0.4);
    const l = len * 0.26 * (1 - u * 0.55);
    const yy = -len * 0.12 * u * (1 - u);
    g.moveTo(len * u, yy);
    g.lineTo(len * u + l * 0.75, yy - l);
    g.moveTo(len * u, yy);
    g.lineTo(len * u + l * 0.75, yy + l);
  }
  g.stroke();
  g.restore();
}

/** Ngôi sao năm cánh phẳng, đỉnh hướng lên. */
export function starPath(g: CanvasRenderingContext2D, x: number, y: number, r: number, inner = 0.52) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * inner : r;
    g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
}

let goldCache: CanvasTexture | null = null;
/** Mặt lưng tờ thư: giấy ánh champagne in sao và cành thông cùng tông. */
export function goldPaper(): CanvasTexture {
  if (goldCache) return goldCache;
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#d3a560';
  g.fillRect(0, 0, 512, 512);
  const step = 128;
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 4; i++) {
      const x = i * step + (j % 2 ? step / 2 : 0) + 32;
      const y = j * step + 64;
      if ((i + j) % 2) {
        g.fillStyle = '#edcf97';
        for (const dx of [0, -512]) { starPath(g, x + dx, y, 17); g.fill(); }
      } else {
        for (const dx of [0, -512]) sprig(g, x - 20 + dx, y + 20, 52, -0.75, '#b98a45', 2.6);
      }
      g.fillStyle = '#c0914c';
      for (const dx of [0, -512]) { g.beginPath(); g.arc(x + 64 + dx, y, 3, 0, 7); g.fill(); }
    }
  }
  return (goldCache = toTexture(c, { repeat: true }));
}
