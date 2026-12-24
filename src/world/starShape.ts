import { BufferAttribute, BufferGeometry } from 'three';

const S36 = Math.sin(Math.PI / 5);
const C36 = Math.cos(Math.PI / 5);

/** Bán kính đường viền sao năm cánh tại góc phi (đỉnh cánh ở phi = 0). */
export function starRim(phi: number, outer: number, inner: number): number {
  const seg = (Math.PI * 2) / 5;
  let a = ((phi % seg) + seg) % seg;
  if (a > seg / 2) a = seg - a;
  const ix = inner * C36, iy = inner * S36;
  return (outer * iy) / (Math.cos(a) * iy - Math.sin(a) * (ix - outer));
}

/**
 * Sao giấy phồng: hai chóp mười mặt úp vào nhau. Mặt hướng +z, đỉnh trên hướng +y.
 * Cùng công thức với trạng thái cuối của tờ thư khi gấp, nên thay thế được mà không lộ.
 */
export function makeStar(outer: number, inner: number, puff: number): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const rim = Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5;
    const r = i % 2 ? inner : outer;
    return [Math.sin(a) * r, Math.cos(a) * r] as const;
  });
  for (const side of [1, -1]) {
    for (let i = 0; i < 10; i++) {
      const a = rim[i]!, b = rim[(i + 1) % 10]!;
      const tri = side > 0 ? [[0, 0, puff], [b[0], b[1], 0], [a[0], a[1], 0]] : [[0, 0, -puff], [a[0], a[1], 0], [b[0], b[1], 0]];
      for (const v of tri) {
        pos.push(v[0]!, v[1]!, v[2]!);
        uv.push((v[0]! / outer) * 0.5 + 0.5, (v[1]! / outer) * 0.5 + 0.5);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.computeVertexNormals();
  return g;
}
