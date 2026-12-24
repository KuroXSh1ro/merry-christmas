import {
  BackSide, BufferAttribute, BufferGeometry, Color, FrontSide, Group, Mesh, MeshStandardMaterial, type Side, type Texture,
} from 'three';
import { lerp } from '../core/shared';
import { composeLetter, type LetterInk } from './letterInk';
import { starRim } from './starShape';
import { fibre, goldPaper } from './textures';

export const PAPER_W = 1.72;
/** Hình dạng cuối cùng của ngôi sao giấy, dùng lại cho ngôi sao trên ngọn cây. */
export const FOLDED_STAR = { outer: 0.215, inner: 0.121, puff: 0.078 };

const COLS = 80; // 8 cột mỗi 72 độ, để cạnh cánh sao rơi đúng vào lưới
const ROWS = 64; // chia hết cho 8: ba lần gấp đôi
const T = 0.0032; // độ dày giấy
const WRAPS = 2;

/**
 * Giấy ánh vàng. Khi phát sáng, mỗi mặt gấp vẫn giữ độ sáng tối riêng để đọc được khối.
 * Tờ thư và ngôi sao trên cây dùng cùng một vật liệu.
 */
export function foldedGold(side: Side = FrontSide, uvExpr = 'uv'): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({
    map: goldPaper(), roughness: 0.46, metalness: 0.3, side, flatShading: true, envMapIntensity: 0.9,
    emissive: new Color('#ffc860'), emissiveIntensity: 0,
  });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = ${uvExpr};`);
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `
      {
        float facet = 0.5 + 0.5 * dot(normalize(normal), normalize(vec3(-0.62, 0.7, 0.3)));
        totalEmissiveRadiance *= mix(vec3(0.72, 0.44, 0.14), vec3(1.0, 0.92, 0.58), facet) * (0.28 + 1.1 * facet * facet);
      }`);
  };
  mat.customProgramCacheKey = () => `folded-gold-${uvExpr}`;
  return mat;
}

/** Tham số biến dạng của tờ giấy. Director tween trực tiếp các giá trị này. */
export interface FoldState {
  /** Ba nếp gấp đôi theo chiều dọc (0 mở, 1 gấp). */
  a: number; b: number; c: number;
  /** Cuộn dải giấy thành vòng, rồi khép mép thành sao. */
  roll: number; star: number;
  /** Độ cong tự nhiên của tờ giấy. */
  bow: number;
}

export class Letter extends Group {
  readonly fold: FoldState = { a: 0, b: 0, c: 0, roll: 0, star: 0, bow: 0 };
  readonly reveal = { value: 0 };
  /** Vật liệu mặt lưng; `emissiveIntensity` là lượng ánh sáng giấy đang giữ. */
  readonly glow: MeshStandardMaterial;
  sheet!: LetterInk;
  private geo = new BufferGeometry();
  private uniforms = {
    uInk: { value: null as Texture | null },
    uTimes: { value: null as Texture | null },
    uReveal: this.reveal,
  };
  private last = '';

  constructor() {
    super();
    const n = (COLS + 1) * (ROWS + 1);
    this.geo.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    const uv = new Float32Array(n * 2);
    const idx: number[] = [];
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) {
      const i = r * (COLS + 1) + c;
      uv.set([c / COLS, r / ROWS], i * 2);
      if (r < ROWS && c < COLS) idx.push(i, i + 1, i + COLS + 1, i + 1, i + COLS + 2, i + COLS + 1);
    }
    this.geo.setAttribute('uv', new BufferAttribute(uv, 2));
    this.geo.setIndex(idx);

    const front = new MeshStandardMaterial({ color: '#f2e9da', roughness: 0.86, side: FrontSide, flatShading: true, bumpMap: fibre(), bumpScale: 0.35, envMapIntensity: 0.4 });
    front.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSheet;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet = uv;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSheet;\nuniform sampler2D uInk, uTimes;\nuniform float uReveal;')
        .replace('#include <map_fragment>', `
          {
            vec4 ink = texture2D(uInk, vSheet, -0.85); // lệch mip về phía nét
            vec4 tm = texture2D(uTimes, vec2(0.5, vSheet.y));
            float at = mix(tm.x, tm.y, clamp((vSheet.x - tm.z) / max(tm.w - tm.z, 1e-3), 0.0, 1.0));
            float shown = smoothstep(at, at + 0.16, uReveal);
            // Khung chỉ in sẵn trên giấy, không thuộc nét viết.
            if (abs(vSheet.x - 0.5) > 0.44) shown = 1.0;
            // Nếp gấp cũ còn hằn trên giấy.
            float y = vSheet.y * 4.0;
            float crease = 0.0;
            for (int i = 1; i < 4; i++) crease += exp(-abs(y - float(i)) * 260.0) * 0.1 - exp(-abs(y - float(i) - 0.012) * 200.0) * 0.045;
            diffuseColor.rgb *= 1.0 - crease;
            // Mực vừa viết còn ướt nên đậm hơn, rồi khô lại.
            float wet = 1.0 - smoothstep(at + 0.1, at + 1.1, uReveal);
            diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb * (1.0 - wet * 0.45), pow(ink.a, 0.82) * shown);
          }`);
    };
    const back = foldedGold(BackSide, 'uv * vec2(2.4, 3.0)');
    this.glow = back;
    const A = new Mesh(this.geo, front);
    const B = new Mesh(this.geo, back);
    A.castShadow = true;
    B.castShadow = false;
    A.receiveShadow = B.receiveShadow = true;
    A.frustumCulled = B.frustumCulled = false;
    this.add(A, B);
  }

  /** Dàn trang lại cho kích thước màn hình hiện tại. */
  compose(viewW: number, availH: number, dpr: number) {
    const old = this.sheet;
    this.sheet = composeLetter(viewW, availH, dpr);
    this.uniforms.uInk.value = this.sheet.ink;
    this.uniforms.uTimes.value = this.sheet.times;
    old?.ink.dispose();
    old?.times.dispose();
    this.last = '';
    this.deform();
  }

  get paperH() { return (PAPER_W * this.sheet.h) / this.sheet.w; }

  reset() {
    Object.assign(this.fold, { a: 1, b: 1, c: 0, roll: 0, star: 0, bow: 0 });
    this.reveal.value = 0;
    this.glow.emissiveIntensity = 0;
    this.deform();
  }

  /** Tính lại lưới khi tham số thay đổi. Gọi mỗi khung hình, tự bỏ qua nếu không có gì mới. */
  deform() {
    const f = this.fold;
    const key = `${f.a},${f.b},${f.c},${f.roll},${f.star},${f.bow},${this.sheet.h}`;
    if (key === this.last) return;
    this.last = key;

    const H = this.paperH;
    const W = PAPER_W;
    const attr = this.geo.attributes.position as BufferAttribute;
    const p = attr.array as Float32Array;
    const folds = [f.a, f.b, f.c];
    const cos = folds.map((v) => Math.cos(v * Math.PI));
    const sin = folds.map((v) => Math.sin(v * Math.PI));
    const row = new Float32Array((ROWS + 1) * 2);
    let lo = Infinity, hi = -Infinity;
    // Gấp chỉ phụ thuộc hàng, nên tính một lần cho mỗi hàng.
    for (let r = 0; r <= ROWS; r++) {
      let y = (r / ROWS - 0.5) * H;
      let z = f.bow * 0.09 * (0.25 - Math.pow(r / ROWS - 0.5, 2)) * 4 * (1 - f.a);
      const a = -H / 2;
      let b = H / 2;
      for (let k = 0; k < 3; k++) {
        const m = (a + b) / 2;
        if (folds[k]! > 0 && y > m + 1e-5) {
          const pivot = (Math.pow(2, k) - 0.5) * T;
          const dy = y - m, dz = z - pivot;
          y = m + dy * cos[k]! - dz * sin[k]!;
          z = pivot + dy * sin[k]! + dz * cos[k]!;
        }
        b = m;
      }
      row[r * 2] = y;
      row[r * 2 + 1] = z;
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    const mid = (lo + hi) / 2;
    const half = Math.max(1e-4, (hi - lo) / 2);
    const PHI = Math.PI * 2 * WRAPS;
    const rolling = f.roll > 0.002;
    const rho = rolling ? W / (f.roll * PHI) : 0;
    const { outer, inner, puff } = FOLDED_STAR;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let r = 0; r <= ROWS; r++) {
      const y = row[r * 2]! - mid;
      const z = row[r * 2 + 1]!;
      const v = y / half;
      for (let c = 0; c <= COLS; c++) {
        const i = (r * (COLS + 1) + c) * 3;
        const s = c / COLS;
        let px = (s - 0.5) * W, py = y, pz = z;
        if (rolling) {
          const al = f.roll * PHI * (s - 0.5);
          const out = z + s * 0.062 * f.roll; // vòng ngoài ôm lấy vòng trong
          let rad = rho + out;
          if (f.star > 0) {
            const shell = 1 + (out / 0.09) * 0.05;
            const target = starRim(al - Math.PI, outer, inner) * Math.max(0, 1 - Math.abs(v)) * shell;
            rad = lerp(rad, target, f.star);
            py = lerp(y, v * puff * shell, f.star);
          }
          px = Math.sin(al) * rad;
          pz = Math.cos(al) * rad - rho;
          if (px < x0) x0 = px;
          if (px > x1) x1 = px;
          if (pz < z0) z0 = pz;
          if (pz > z1) z1 = pz;
        }
        p[i] = px; p[i + 1] = py; p[i + 2] = pz;
      }
    }
    if (rolling) {
      const k = Math.min(1, f.roll * 4);
      const cx = lerp(((x0 + x1) / 2) * k, 0, f.star);
      const cz = lerp(((z0 + z1) / 2) * k, -rho, f.star);
      for (let i = 0; i < p.length; i += 3) { p[i]! -= cx; p[i + 2]! -= cz; }
    }
    attr.needsUpdate = true;
  }
}
