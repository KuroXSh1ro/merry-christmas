import { Color, Vector3 } from 'three';

/** Bảng màu duy nhất của toàn bộ trải nghiệm. */
export const PALETTE = {
  night: '#06120f',
  mist: '#12302a',
  pine: '#1f4a38',
  wine: '#6a1624',
  ivory: '#f1e7d3',
  champagne: '#e2b873',
  snow: '#dfe9e4',
} as const;

/**
 * Uniform dùng chung giữa các shader. Mỗi giá trị chỉ có một nơi ghi vào
 * (Stage hoặc Director), các vật thể chỉ đọc.
 */
export const U = {
  uTime: { value: 0 },
  /** Hệ số đổi đơn vị thế giới sang pixel cho gl_PointSize. */
  uPx: { value: 1000 },
  uFogColor: { value: new Color('#1d3f3a').multiplyScalar(0.72) },
  uFogDensity: { value: 0.05 },
  /** 0 → 1: đèn trên cây sáng dần từ ngọn xuống gốc. */
  uLit: { value: 0 },
  /** Vị trí dải sáng chạy dọc cây khi chạm vào ngôi sao (1 = ngọn, 0 = gốc). */
  uWave: { value: -1 },
  /** Lượng tuyết đọng trên cành. */
  uFrost: { value: 0.35 },
  /** 0 → 1: những cây thông xung quanh lên đèn. */
  uForest: { value: 0 },
  uStarPos: { value: new Vector3(0, 8.4, 0) },
  uStarPower: { value: 0 },
};

/** GLSL: độ sáng của một ngọn đèn ở độ cao chuẩn hoá h (0 gốc, 1 ngọn). */
export const LIT_GLSL = /* glsl */ `
  uniform float uLit;
  uniform float uWave;
  float litAt(float h) {
    float on = smoothstep(0.0, 0.16, uLit * 1.16 - (1.0 - h));
    float d = (h - uWave) / 0.12;
    return on + exp(-d * d) * 1.5;
  }
`;

export const FOG_GLSL = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  float fogAt(float depth) {
    return 1.0 - exp(-uFogDensity * uFogDensity * depth * depth);
  }
`;

export const NOISE_GLSL = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
               mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
  }
`;

/** Bộ sinh số ngẫu nhiên có seed: cảnh luôn giống nhau giữa các lần tải. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
