import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, LinearMipmapLinearFilter, Mesh, PlaneGeometry, Points, ShaderMaterial, SRGBColorSpace,
} from 'three';
import { FOG_GLSL, U, lerp, seeded } from '../core/shared';
import type { Stage } from '../core/Stage';
import { groundHeight } from './Terrain';

/** Vẽ ba dáng thông khác nhau vào một atlas, từng nhánh một. */
function drawPines(): CanvasTexture {
  const W = 384, H = 1024, N = 3;
  const c = document.createElement('canvas');
  c.width = W * N; c.height = H;
  const g = c.getContext('2d')!;
  g.lineCap = 'round';
  for (let k = 0; k < N; k++) {
    const rnd = seeded(40 + k * 17);
    const cx = W * k + W / 2;
    const half = [150, 116, 172][k]!;
    const top = 26, bottom = H - 34;
    g.fillStyle = '#0a1512';
    g.fillRect(cx - 9, bottom - 120, 18, 154);
    // Từng tầng tán chồng lên nhau, vẽ từ gốc lên ngọn để tầng trên phủ tầng dưới.
    const rows = 24;
    for (let r = rows; r >= 0; r--) {
      const t = r / rows;
      const y = lerp(top, bottom - 172, Math.pow(t, 0.94));
      const w = half * Math.pow(t, 0.84) * (0.86 + rnd() * 0.24) + 4;
      const thick = 26 + t * 58;
      const lean = (rnd() - 0.5) * 10 * t;
      const strokes = Math.round(70 + w * 7.5);
      for (let i = 0; i < strokes; i++) {
        const k = 1 - i / strokes; // từ gầm tán tối lên mặt trên sáng
        const u = (rnd() * 2 - 1);
        const edge = Math.abs(u);
        const clump = 0.86 + 0.14 * Math.sin(u * 13 + r * 2.1);
        const x = cx + u * w * clump + lean * u;
        const yy = y + Math.pow(edge, 1.35) * w * 0.34 + k * thick * (1 - edge * 0.55);
        const l = (9 + rnd() * 13) * (0.6 + t * 0.5);
        const lum = (1 - k) * 26 + 9 + rnd() * 9;
        const snow = k < 0.34 && rnd() < 0.42 * (1 - k);
        g.strokeStyle = snow
          ? `rgba(${132 + rnd() * 30},${164 + rnd() * 26},${158 + rnd() * 24},${0.35 + rnd() * 0.4})`
          : `rgb(${lum * 0.5},${lum * 1.18},${lum * 0.95})`;
        g.lineWidth = snow ? 2.6 : 2.4;
        g.beginPath();
        g.moveTo(x, yy);
        g.lineTo(x + u * l * 0.95 + (rnd() - 0.5) * 5, yy + l * (snow ? 0.34 : 0.72));
        g.stroke();
      }
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

export class Forest extends Group {
  constructor(stage: Stage) {
    super();
    const rnd = seeded(7);
    const trees: { x: number; y: number; z: number; h: number; v: number; tint: number }[] = [];
    const want = stage.lite ? 120 : 190;
    for (let guard = 0; trees.length < want && guard < 9000; guard++) {
      const x = (rnd() * 2 - 1) * 58;
      const z = lerp(-52, 27, rnd());
      const r = Math.hypot(x, z);
      if (r < 11.5) continue;
      // Hành lang bay của camera, từ lá thư đến cây.
      if (z > -2 && Math.abs(x) < 7.4 + Math.max(0, z) * 0.17) continue;
      // Khoảng trống bên trái để đặt chữ.
      if (z > -24 && z < 9 && x < 0 && x > -25) continue;
      // Chừa lối nhìn lên căn nhà trên đồi.
      if (z < -20 && z > -34 && Math.abs(x + 9) < 8.5) continue;
      const h = 5 + rnd() * 6.5;
      if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2 + (t.h + h) * 0.07)) continue;
      trees.push({ x, z, y: groundHeight(x, z) - 0.05 * h, h, v: Math.floor(rnd() * 3), tint: 0.75 + rnd() * 0.5 });
    }
    trees.sort((a, b) => a.z - b.z); // xa vẽ trước, camera luôn nhìn từ +z

    const base = new PlaneGeometry(1, 1);
    base.translate(0, 0.5, 0);
    const geo = new InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.attributes.position!);
    geo.setAttribute('uv', base.attributes.uv!);
    geo.instanceCount = trees.length;
    geo.setAttribute('aPos', new InstancedBufferAttribute(new Float32Array(trees.flatMap((t) => [t.x, t.y, t.z, t.h])), 4));
    geo.setAttribute('aVar', new InstancedBufferAttribute(new Float32Array(trees.flatMap((t) => [t.v, t.tint, rnd() * 6.28])), 3));

    const mesh = new Mesh(geo, new ShaderMaterial({
      transparent: true,
      uniforms: {
        uMap: { value: drawPines() }, uTime: U.uTime, uLit: U.uLit, uForest: U.uForest,
        uFogColor: U.uFogColor, uFogDensity: U.uFogDensity,
      },
      vertexShader: /* glsl */ `
        attribute vec4 aPos;
        attribute vec3 aVar;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vInfo;
        void main() {
          vec2 toCam = normalize(cameraPosition.xz - aPos.xz);
          vec3 right = vec3(toCam.y, 0.0, -toCam.x);
          float sway = sin(uTime * 0.45 + aVar.z) * 0.012 * position.y * position.y;
          vec3 w = aPos.xyz + right * (position.x * 0.375 + sway) * aPos.w + vec3(0.0, position.y * aPos.w, 0.0);
          vec4 mv = viewMatrix * vec4(w, 1.0);
          vUv = vec2((uv.x + aVar.x) / 3.0, uv.y);
          vInfo = vec3(aVar.y, -mv.z, exp(-dot(aPos.xz, aPos.xz) / 260.0) * (1.0 - position.y * 0.7));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uLit, uForest;
        varying vec2 vUv;
        varying vec3 vInfo;
        ${FOG_GLSL}
        void main() {
          vec4 t = texture2D(uMap, vUv);
          if (t.a < 0.06) discard;
          vec3 base = t.rgb / max(t.a, 0.001);
          vec3 col = base * vInfo.x * 0.85;
          col += base * vec3(2.6, 1.4, 0.62) * (vInfo.z * uLit * 1.5 + uForest * 0.5);
          col = mix(col, uFogColor, fogAt(vInfo.y));
          gl_FragColor = vec4(col, t.a);
        }`,
    }));
    mesh.frustumCulled = false;
    this.add(mesh);

    // Đèn của khu rừng: tắt cho đến đoạn kết.
    const lights: number[] = [];
    const info: number[] = [];
    for (const t of trees) {
      const n = Math.round(t.h * (stage.lite ? 1.8 : 3));
      for (let i = 0; i < n; i++) {
        const u = Math.pow(rnd(), 0.6);
        const a = rnd() * Math.PI; // nửa phía trước
        const r = t.h * 0.15 * u;
        lights.push(t.x + Math.cos(a) * r, t.y + t.h * (0.96 - u * 0.84), t.z + Math.sin(a) * r * 0.6 + 0.35);
        info.push(Math.min(1, Math.hypot(t.x, t.z) / 60), rnd(), rnd() * 6.28);
      }
    }
    const lg = new BufferGeometry();
    lg.setAttribute('position', new BufferAttribute(new Float32Array(lights), 3));
    lg.setAttribute('aInfo', new BufferAttribute(new Float32Array(info), 3));
    const points = new Points(lg, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: {
        uTime: U.uTime, uPx: U.uPx, uForest: U.uForest, uFogDensity: U.uFogDensity, uFogColor: U.uFogColor,
        uWarm: { value: new Color('#ffb45e') }, uPale: { value: new Color('#ffe3b4') },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aInfo;
        uniform float uTime, uPx, uForest;
        uniform vec3 uWarm, uPale;
        varying vec3 vC;
        ${FOG_GLSL}
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float on = smoothstep(0.0, 0.18, uForest * 1.2 - aInfo.x - aInfo.y * 0.06);
          float s = (0.2 + aInfo.y * 0.12) * uPx / -mv.z;
          gl_PointSize = on > 0.0 ? max(s, 2.0) : 0.0;
          float tw = 0.8 + 0.2 * sin(uTime * 0.9 + aInfo.z);
          vC = mix(uWarm, uPale, aInfo.y) * on * tw * (1.0 - fogAt(-mv.z) * 0.7) * 1.5;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = exp(-d * d * 9.0) * 1.4 + exp(-d * d * 2.6) * 0.16;
          gl_FragColor = vec4(vC * a * smoothstep(1.0, 0.75, d), 1.0);
        }`,
    }));
    points.frustumCulled = false;
    points.renderOrder = 2; // luôn vẽ sau tán lá, không phụ thuộc cách sắp xếp theo độ sâu
    this.add(points);
  }
}
