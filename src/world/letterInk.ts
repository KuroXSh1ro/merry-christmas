import { CanvasTexture, DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import { LETTER, type LetterBlock } from '../content';
import { PALETTE, clamp } from '../core/shared';
import { canvas, sprig, starPath, toTexture } from './textures';

interface Line {
  text: string; font: string; color: string; x: number; width: number;
  /** Dải dọc của dòng và đường chân chữ, theo pixel CSS. */
  top: number; bottom: number; base: number;
  start: number; end: number;
}

export interface LetterInk {
  /** Kích thước tờ giấy theo pixel CSS. */
  w: number; h: number;
  ink: CanvasTexture;
  /** Mỗi hàng: thời điểm bắt đầu, kết thúc, x trái, x phải của nét viết. */
  times: DataTexture;
  duration: number;
  bodySize: number;
}

const HAND = "'Charm'";
const SERIF = "'Old Standard TT'";
const INK = '#14291f';
const RED = '#7c1b2b';

function style(kind: LetterBlock['kind'], s: number) {
  switch (kind) {
    case 'date': return { font: `italic ${Math.max(14, s * 0.8)}px ${SERIF}`, lh: s * 1.5, color: '#3b3326', align: 'center', after: s * 0.35, rate: 0.02 };
    case 'salute': return { font: `${s * 1.75}px ${HAND}`, lh: s * 2.35, color: RED, align: 'left', after: s * 0.12, rate: 0.05 };
    case 'body': return { font: `${s}px ${HAND}`, lh: s * 1.56, color: INK, align: 'left', after: s * 0.62, rate: 0.017 };
    case 'sign': return { font: `${s * 1.16}px ${HAND}`, lh: s * 1.8, color: RED, align: 'right', after: s * 0.7, rate: 0.03 };
    case 'ps': return { font: `italic ${Math.max(14.5, s * 0.84)}px ${SERIF}`, lh: s * 1.34, color: '#2c2a20', align: 'left', after: 0, rate: 0.018 };
  }
}

function layout(g: CanvasRenderingContext2D, w: number, s: number) {
  const pad = clamp(w * 0.095, 24, 62);
  const inner = w - pad * 2;
  const lines: Line[] = [];
  let y = pad * 0.72 + s * 2.1; // chừa chỗ cho hoạ tiết đầu thư
  let t = 0.7;
  for (const block of LETTER) {
    const st = style(block.kind, s);
    g.font = st.font;
    const words = block.text.split(' ');
    const rows: string[] = [];
    let cur = '';
    for (const word of words) {
      const next = cur ? `${cur} ${word}` : word;
      if (cur && g.measureText(next).width > inner) { rows.push(cur); cur = word; } else cur = next;
    }
    rows.push(cur);
    for (const text of rows) {
      const width = g.measureText(text).width;
      const x = st.align === 'center' ? (w - width) / 2 : st.align === 'right' ? w - pad - width : pad;
      const dur = text.length * st.rate + 0.12;
      lines.push({ text, font: st.font, color: st.color, x, width, top: y, bottom: y + st.lh, base: y + st.lh * 0.7, start: t, end: t + dur });
      y += st.lh;
      t += dur * 0.96;
    }
    y += st.after;
    t += 0.22;
  }
  return { lines, height: y + pad * 0.85, duration: t };
}

/**
 * Dàn trang theo pixel CSS: tìm cỡ chữ lớn nhất vừa chiều cao cho phép.
 * Nếu cỡ nhỏ nhất vẫn không vừa thì trả về tờ giấy cao hơn màn hình để cuộn.
 */
export function composeLetter(viewW: number, availH: number, dpr: number): LetterInk {
  const w = Math.min(viewW - 24, viewW < 600 ? 460 : 640);
  const [, probe] = canvas(4, 4);
  const min = viewW < 600 ? 16 : 17;
  let s = viewW < 600 ? 20 : 25;
  let l = layout(probe, w, s);
  while (l.height > availH && s > min) { s -= 0.5; l = layout(probe, w, s); }
  const h = Math.max(l.height, Math.min(availH, w * 1.18));
  const offset = (h - l.height) / 2;

  const k = clamp(dpr * 1.15, 1.5, 2.6);
  const [c, g] = canvas(w * k, h * k);
  g.scale(k, k);
  g.textBaseline = 'alphabetic';

  // Khung chỉ in mảnh và hoạ tiết đầu thư.
  const m = clamp(w * 0.03, 9, 18);
  g.strokeStyle = 'rgba(124,27,43,.42)';
  g.lineWidth = 0.9;
  g.strokeRect(m, m, w - m * 2, h - m * 2);
  g.strokeStyle = 'rgba(176,132,70,.55)';
  g.lineWidth = 0.6;
  g.strokeRect(m + 3.5, m + 3.5, w - m * 2 - 7, h - m * 2 - 7);
  const oy = offset + m + s * 1.55;
  sprig(g, w / 2 - s * 0.75, oy, s * 2.5, Math.PI + 0.08, PALETTE.pine, 1.1);
  sprig(g, w / 2 + s * 0.75, oy, s * 2.5, -0.08, PALETTE.pine, 1.1);
  g.fillStyle = '#b3843f';
  starPath(g, w / 2, oy, s * 0.42);
  g.fill();

  for (const line of l.lines) {
    g.font = line.font;
    g.fillStyle = line.color;
    g.fillText(line.text, line.x, line.base + offset);
  }

  const N = 1024;
  const data = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const y = (1 - (i + 0.5) / N) * h - offset; // uv.y đi từ dưới lên
    const line = l.lines.find((q) => y >= q.top && y < q.bottom);
    if (line) data.set([line.start, line.end, line.x / w, (line.x + line.width) / w], i * 4);
    else data.set([0, 0.01, 0, 1], i * 4);
  }
  const times = new DataTexture(data, 1, N, RGBAFormat, FloatType);
  times.magFilter = times.minFilter = NearestFilter;
  times.needsUpdate = true;
  return { w, h, ink: toTexture(c), times, duration: l.duration + 0.4, bodySize: s };
}
