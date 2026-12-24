import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide,
  DynamicDrawUsage, Euler, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh,
  MeshPhysicalMaterial, MeshStandardMaterial, Points, Quaternion, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { FOG_GLSL, LIT_GLSL, U, clamp, lerp, seeded } from '../core/shared';
import type { Stage } from '../core/Stage';
import { FOLDED_STAR, foldedGold } from './Letter';
import { makeStar } from './starShape';

const BASE_Y = 0.62;
const TOP_Y = 8.05;
export const STAR_Y = 8.34;
export const STAR_SCALE = 2.35;

/** Bán kính tán lá ở độ cao chuẩn hoá t (0 gốc, 1 ngọn). */
export const treeRadius = (t: number) => 2.95 * Math.pow(1 - t, 0.86) + 0.1;

interface Tip { p: Vector3; out: Vector3; h: number }

/** Một nhánh con: thân mảnh và lá kim thật, mỗi lá một tam giác. */
function sprigGeometry(needles: number): BufferGeometry {
  const rnd = seeded(77);
  const pos: number[] = [], nor: number[] = [], tip: number[] = [];
  const axis = new Vector3(0, 1, 0);
  const push = (v: Vector3, n: Vector3, t: number) => { pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); tip.push(t); };
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2, b = ((k + 1) / 3) * Math.PI * 2;
    const A = new Vector3(Math.cos(a) * 0.022, -0.05, Math.sin(a) * 0.022);
    const B = new Vector3(Math.cos(b) * 0.022, -0.05, Math.sin(b) * 0.022);
    const n = A.clone().add(B).setY(0).normalize();
    push(A, n, -1); push(B, n, -1); push(new Vector3(0, 0.95, 0), n, -1);
  }
  for (let i = 0; i < needles; i++) {
    const u = (i + 0.5) / needles;
    const a = i * 2.39996 + rnd() * 0.5;
    const radial = new Vector3(Math.cos(a), 0, Math.sin(a) * 0.72).normalize();
    const lean = lerp(0.62, 1.7, u * u);
    const dir = radial.clone().addScaledVector(axis, lean).normalize();
    const len = (0.34 + rnd() * 0.1) * (1 - 0.34 * u);
    const root = new Vector3(0, u * 0.94, 0);
    const side = new Vector3().crossVectors(dir, radial).normalize().multiplyScalar(0.0165);
    push(root.clone().add(side), radial, 0);
    push(root.clone().sub(side), radial, 0);
    push(root.clone().addScaledVector(dir, len), radial, 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aTip', new BufferAttribute(new Float32Array(tip), 1));
  return g;
}

/** Chọn các đầu cành cách nhau tối thiểu `gap`, trải đều quanh cây. */
function scatter(tips: Tip[], count: number, gap: (h: number) => number, rnd: () => number, avoid: Vector3[] = [], keep = 0): Tip[] {
  const picked: Tip[] = [];
  for (let tries = 0; tries < 14000 && picked.length < count; tries++) {
    const t = tips[Math.floor(rnd() * tips.length)]!;
    const d = gap(t.h);
    if (picked.some((q) => q.p.distanceToSquared(t.p) < d * d)) continue;
    if (keep && avoid.some((q) => q.distanceToSquared(t.p) < keep * keep)) continue;
    picked.push(t);
  }
  return picked;
}

export class Tree extends Group {
  readonly star: Mesh<BufferGeometry, MeshStandardMaterial>;
  /** Điểm trên mặt tán, để treo chuông và đặt đường bay sao giấy. */
  readonly hooks: Tip[];
  /** Biên độ đung đưa của đồ treo; tăng khi rung chuông rồi tắt dần. */
  swing = 0.35;
  /** Tiến độ bay của những ngôi sao giấy (0 ẩn, 1 đã treo). */
  readonly paper = { t: 0 };
  readonly paperFrom = new Vector3();
  private paperMesh: InstancedMesh;
  private lastPaper = -1;

  constructor(stage: Stage, bellAt: Vector3) {
    super();
    const rnd = seeded(2024);
    const lite = stage.lite;

    // ---- Cành ----
    const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), up = new Vector3(0, 1, 0);
    const twist = new Quaternion();
    const mats: Matrix4[] = [];
    const info: number[] = [];
    const centers: Vector3[] = [];
    const tips: Tip[] = [];
    const addSprig = (p: Vector3, dir: Vector3, size: number, h: number, ao: number) => {
      q.setFromUnitVectors(up, dir);
      q.multiply(twist.setFromAxisAngle(up, rnd() * 6.28));
      s.set(size, size, size);
      mats.push(m.clone().compose(p, q, s));
      info.push(h, ao, rnd());
      centers.push(p.clone().addScaledVector(dir, size * 0.6));
    };
    const whorls = 30;
    const step = lite ? 0.225 : 0.165;
    for (let w = 0; w < whorls; w++) {
      const t0 = Math.pow(w / (whorls - 1), 0.94);
      const n = Math.round(lerp(14, 5, t0));
      const spin = w * 2.4 + rnd();
      for (let b = 0; b < n; b++) {
        const t = clamp(t0 + (rnd() - 0.5) * 0.026, 0, 1);
        const az = spin + (b / n) * Math.PI * 2 + (rnd() - 0.5) * 0.3;
        // Độ dài không đều cho ra đường viền tán tự nhiên.
        const L = treeRadius(t) * lerp(0.8, 1.1, rnd());
        const rise = lerp(-0.26, 0.95, Math.pow(t, 1.7));
        const out = new Vector3(Math.cos(az), 0, Math.sin(az));
        const side = new Vector3(-out.z, 0, out.x);
        const y0 = lerp(BASE_Y, TOP_Y, t) + 0.12;
        const at = (u: number) => new Vector3()
          .addScaledVector(out, L * u)
          .setY(y0 + L * (rise * u - 0.24 * Math.sin(u * Math.PI * 0.85) + 0.17 * u * u * u));
        const count = Math.max(2, Math.round(L / step));
        for (let i = 0; i <= count; i++) {
          const u = lerp(0.2, 1, i / count);
          const p = at(u);
          const tan = at(Math.min(1, u + 0.05)).sub(at(u - 0.05)).normalize();
          const ao = clamp((u - 0.12) / 0.88, 0, 1);
          const size = lerp(0.52, 0.34, u) * lerp(1, 0.78, t) * lerp(0.85, 1.15, rnd()) * (lite ? 1.16 : 1);
          if (i === count) {
            addSprig(p, tan, size * 1.05, t, 1);
            tips.push({ p: p.clone().addScaledVector(tan, size * 0.55), out: out.clone(), h: t });
          } else {
            for (const sgn of [-1, 1]) {
              const d = tan.clone().multiplyScalar(0.78).addScaledVector(side, sgn * lerp(0.95, 0.6, u))
                .addScaledVector(up, (rnd() - 0.35) * 0.3).normalize();
              addSprig(p, d, size, t, ao);
              if (u > 0.68) tips.push({ p: p.clone().addScaledVector(d, size * 0.8), out: out.clone().addScaledVector(side, sgn * 0.35).normalize(), h: t });
            }
          }
        }
      }
    }
    // Chồi ngọn.
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      addSprig(new Vector3(0, TOP_Y - 0.3 + i * 0.03, 0), new Vector3(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4).normalize(), 0.34, 1, 1);
    }

    // ---- Đèn ----
    const surface = tips.filter((t) => t.h < 0.985);
    const bulbs = scatter(surface, lite ? 230 : 330, (h) => lerp(0.36, 0.2, h), rnd);
    const bulbTone = [new Color('#ffb25a'), new Color('#ffcf8c'), new Color('#ffe6bf'), new Color('#ff7a52')];
    const bulbCol = bulbs.map(() => { const r = rnd(); return bulbTone[r < 0.42 ? 0 : r < 0.74 ? 1 : r < 0.92 ? 2 : 3]!; });

    // Bake ánh đèn lên lá: mỗi nhánh nhận sáng từ những bóng ở gần, đúng màu của chúng.
    const glow = new Float32Array(mats.length * 3);
    centers.forEach((c, i) => {
      let r = 0, g = 0, b = 0;
      bulbs.forEach((bulb, k) => {
        const d2 = bulb.p.distanceToSquared(c);
        if (d2 > 1.1) return;
        const e = 1 / (1 + d2 / 0.05);
        r += bulbCol[k]!.r * e; g += bulbCol[k]!.g * e; b += bulbCol[k]!.b * e;
      });
      glow.set([r, g, b], i * 3);
    });

    const geo = sprigGeometry(lite ? 26 : 44);
    geo.setAttribute('aInfo', new InstancedBufferAttribute(new Float32Array(info), 3));
    geo.setAttribute('aGlow', new InstancedBufferAttribute(glow, 3));
    const needles = new InstancedMesh(geo, new ShaderMaterial({
      side: DoubleSide,
      uniforms: {
        uTime: U.uTime, uLit: U.uLit, uWave: U.uWave, uFrost: U.uFrost, uFogColor: U.uFogColor, uFogDensity: U.uFogDensity,
        uStarPos: U.uStarPos, uStarPower: U.uStarPower,
      },
      vertexShader: /* glsl */ `
        attribute float aTip;
        attribute vec3 aInfo, aGlow;
        uniform float uTime, uFrost, uStarPower;
        uniform vec3 uStarPos;
        varying vec3 vCol;
        varying float vDepth;
        ${LIT_GLSL}
        void main() {
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          float reach = length(w.xz);
          float gust = sin(uTime * 0.7 + w.x * 0.6 + w.y * 0.4) * 0.5 + sin(uTime * 1.9 + aInfo.z * 6.28) * 0.18;
          w.x += gust * 0.016 * reach;
          w.y += gust * 0.009 * reach;
          vec3 n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          float tip = max(aTip, 0.0);
          float ao = mix(0.16, 1.0, aInfo.y * aInfo.y);
          vec3 leaf = mix(vec3(0.007, 0.036, 0.028), vec3(0.030, 0.140, 0.098), tip * 0.75 + aInfo.z * 0.25);
          leaf = mix(leaf, vec3(0.052, 0.150, 0.085), step(0.8, aInfo.z) * 0.5);
          if (aTip < -0.5) leaf = vec3(0.05, 0.032, 0.02);
          float sky = 0.5 + 0.5 * n.y;
          float moon = max(0.0, dot(n, normalize(vec3(-0.55, 0.55, -0.62))));
          float front = max(0.0, dot(n, normalize(vec3(-0.35, 0.45, 0.8))));
          vec3 light = vec3(0.34, 0.5, 0.46) * sky + vec3(0.75, 1.1, 1.0) * moon * 1.3 + vec3(0.7, 0.72, 0.62) * front * 0.55;
          // Tuyết bám ở mặt trên, dày hơn phía đầu cành.
          float frost = clamp(smoothstep(0.1, 0.9, n.y + (aInfo.z - 0.5) * 0.7) * uFrost * (0.35 + 0.65 * tip) * aInfo.y * 1.5, 0.0, 0.92);
          vec3 alb = mix(leaf, vec3(0.5, 0.62, 0.58), frost);
          vCol = alb * light * ao;
          float on = litAt(aInfo.x);
          vCol += (alb * 1.55 + vec3(0.010, 0.006, 0.002)) * aGlow * on * mix(0.55, 1.0, tip);
          vec3 ds = uStarPos - w.xyz;
          float d2 = dot(ds, ds);
          vCol += alb * vec3(1.0, 0.74, 0.4) * uStarPower * 2.6 / (0.5 + d2) * (0.35 + 0.65 * max(0.0, dot(n, ds / sqrt(d2))));
          vec4 mv = viewMatrix * w;
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol;
        varying float vDepth;
        ${FOG_GLSL}
        void main() { gl_FragColor = vec4(mix(vCol, uFogColor, fogAt(vDepth)), 1.0); }`,
    }), mats.length);
    mats.forEach((mm, i) => needles.setMatrixAt(i, mm));
    needles.castShadow = true;
    needles.frustumCulled = false;
    this.add(needles);

    // ---- Thân và lõi tối, để không nhìn xuyên qua tán ----
    const bark = new MeshStandardMaterial({ color: '#2a1c14', roughness: 1 });
    const trunk = new Mesh(new CylinderGeometry(0.05, 0.24, TOP_Y, 10), bark);
    trunk.position.y = TOP_Y / 2 - 0.1;
    trunk.castShadow = true;
    const coreMat = new MeshStandardMaterial({ color: '#040d0a', roughness: 1, envMapIntensity: 0 });
    const core = new Mesh(new ConeGeometry(1.25, 6.6, 14, 1), coreMat);
    core.position.y = 4.15;
    this.add(trunk, core);

    // ---- Bóng đèn và quầng sáng ----
    const bulbGeo = new IcosahedronGeometry(0.034, 1);
    bulbGeo.setAttribute('aH', new InstancedBufferAttribute(new Float32Array(bulbs.map((b) => b.h)), 1));
    bulbGeo.setAttribute('aCol', new InstancedBufferAttribute(new Float32Array(bulbCol.flatMap((c) => [c.r, c.g, c.b])), 3));
    bulbGeo.setAttribute('aPh', new InstancedBufferAttribute(new Float32Array(bulbs.map(() => rnd() * 6.28)), 1));
    const bulbMesh = new InstancedMesh(bulbGeo, new ShaderMaterial({
      uniforms: { uTime: U.uTime, uLit: U.uLit, uWave: U.uWave, uFogColor: U.uFogColor, uFogDensity: U.uFogDensity },
      vertexShader: /* glsl */ `
        attribute float aH, aPh;
        attribute vec3 aCol;
        uniform float uTime;
        varying vec3 vCol;
        varying float vDepth;
        ${LIT_GLSL}
        void main() {
          vec4 mv = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
          vec3 n = normalize(position);
          float tw = 0.84 + 0.16 * sin(uTime * 1.1 + aPh);
          vCol = aCol * (0.05 + 0.05 * n.y) + mix(aCol, vec3(1.0, 0.93, 0.8), 0.35) * litAt(aH) * tw * 2.6;
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol;
        varying float vDepth;
        ${FOG_GLSL}
        void main() { gl_FragColor = vec4(mix(vCol, uFogColor, fogAt(vDepth) * 0.6), 1.0); }`,
    }), bulbs.length);
    bulbs.forEach((b, i) => bulbMesh.setMatrixAt(i, m.makeTranslation(b.p.x + b.out.x * 0.05, b.p.y + 0.02, b.p.z + b.out.z * 0.05)));
    bulbMesh.frustumCulled = false;
    this.add(bulbMesh);

    const hg = new BufferGeometry();
    hg.setAttribute('position', new BufferAttribute(new Float32Array(bulbs.flatMap((b) => [b.p.x + b.out.x * 0.09, b.p.y + 0.02, b.p.z + b.out.z * 0.09])), 3));
    hg.setAttribute('aH', bulbGeo.getAttribute('aH').clone());
    hg.setAttribute('aCol', bulbGeo.getAttribute('aCol').clone());
    hg.setAttribute('aPh', bulbGeo.getAttribute('aPh').clone());
    // clone() giữ kiểu instanced; Points cần attribute thường.
    for (const k of ['aH', 'aCol', 'aPh']) {
      const a = hg.getAttribute(k);
      hg.setAttribute(k, new BufferAttribute(a.array as Float32Array, a.itemSize));
    }
    const halos = new Points(hg, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uTime: U.uTime, uPx: U.uPx, uLit: U.uLit, uWave: U.uWave },
      vertexShader: /* glsl */ `
        attribute float aH, aPh;
        attribute vec3 aCol;
        uniform float uTime, uPx;
        varying vec3 vCol;
        ${LIT_GLSL}
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float on = litAt(aH);
          float tw = 0.8 + 0.2 * sin(uTime * 1.1 + aPh);
          gl_PointSize = on > 0.01 ? 0.52 * uPx / -mv.z : 0.0;
          vCol = aCol * on * tw * 0.34;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vCol * pow(max(0.0, 1.0 - d), 2.6), 1.0);
        }`,
    }));
    halos.frustumCulled = false;
    halos.renderOrder = 5;
    this.add(halos);

    // ---- Chuỗi hạt ----
    const beads: Vector3[] = [];
    const turns = 6.2, spans = 62;
    const total = lite ? 420 : 640;
    for (let i = 0; i < total; i++) {
      const u = i / total;
      const t = lerp(0.05, 0.93, Math.pow(u, 0.86));
      const a = u * turns * Math.PI * 2 + 0.6;
      const sag = Math.abs(Math.sin(u * spans * Math.PI * 0.5));
      const r = treeRadius(t) * 0.97 + 0.02 + sag * 0.03;
      beads.push(new Vector3(Math.cos(a) * r, lerp(BASE_Y, TOP_Y, t) + 0.02 - sag * 0.13 * (1 - t * 0.5) + treeRadius(t) * -0.04, Math.sin(a) * r));
    }
    const beadMesh = new InstancedMesh(
      new IcosahedronGeometry(0.027, 1),
      new MeshStandardMaterial({ color: '#e9cf9f', metalness: 0.75, roughness: 0.28, envMapIntensity: 1.25 }),
      beads.length,
    );
    beads.forEach((b, i) => beadMesh.setMatrixAt(i, m.makeTranslation(b.x, b.y, b.z)));
    beadMesh.frustumCulled = false;
    this.add(beadMesh);

    // ---- Quả châu ----
    const outer = surface.filter((t) => t.h < 0.9 && Math.hypot(t.p.x, t.p.z) > treeRadius(t.h) * 0.86);
    const balls = scatter(outer, 74, (h) => lerp(0.74, 0.42, h), rnd, [bellAt], 0.72);
    const tones = ['#a3182f', '#e2b264', '#f3e8d2', '#1f6a62', '#c8674a', '#8f1429', '#e2b264'];
    const gloss: number[] = [], satin: number[] = [];
    balls.forEach((_, i) => (rnd() > 0.36 ? gloss : satin).push(i));
    const size = balls.map((b) => lerp(0.205, 0.118, b.h) * lerp(0.82, 1.18, rnd()));
    const tone = balls.map(() => new Color(tones[Math.floor(rnd() * tones.length)]!));
    const ballGeo = new SphereGeometry(1, 28, 20);
    const make = (ids: number[], mat: MeshStandardMaterial) => {
      const mesh = new InstancedMesh(ballGeo, mat, ids.length);
      ids.forEach((id, k) => mesh.setColorAt(k, tone[id]!));
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.add(mesh);
      return mesh;
    };
    const glossMesh = make(gloss, new MeshPhysicalMaterial({ metalness: 0.72, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 2 }));
    const satinMesh = make(satin, new MeshStandardMaterial({ metalness: 0.55, roughness: 0.44, envMapIntensity: 1.8 }));
    const caps = new InstancedMesh(new CylinderGeometry(0.22, 0.26, 0.22, 12), new MeshStandardMaterial({ color: '#d9ae66', metalness: 0.95, roughness: 0.3, envMapIntensity: 1.3 }), balls.length);
    caps.instanceMatrix.setUsage(DynamicDrawUsage);
    caps.frustumCulled = false;
    this.add(caps);
    const phase = balls.map(() => rnd() * 6.28);
    const e = new Euler(), v = new Vector3(), one = new Vector3();
    const slot = new Map<number, [InstancedMesh, number]>();
    gloss.forEach((id, k) => slot.set(id, [glossMesh, k]));
    satin.forEach((id, k) => slot.set(id, [satinMesh, k]));
    stage.onUpdate((dt, time) => {
      this.swing += (0.35 - this.swing) * (1 - Math.exp(-dt * 0.7));
      balls.forEach((b, i) => {
        const r = size[i]!;
        const a = this.swing * 0.1;
        q.setFromEuler(e.set(Math.sin(time * 1.15 + phase[i]!) * a, 0, Math.cos(time * 0.95 + phase[i]! * 1.3) * a));
        const hx = b.p.x + b.out.x * 0.05, hy = b.p.y - 0.02, hz = b.p.z + b.out.z * 0.05;
        v.set(0, -r * 1.16, 0).applyQuaternion(q);
        const [mesh, k] = slot.get(i)!;
        mesh.setMatrixAt(k, m.compose(v.set(v.x + hx, v.y + hy, v.z + hz), q, one.setScalar(r)));
        v.set(0, -r * 0.13, 0).applyQuaternion(q);
        caps.setMatrixAt(i, m.compose(v.set(v.x + hx, v.y + hy, v.z + hz), q, one.setScalar(r)));
      });
      glossMesh.instanceMatrix.needsUpdate = satinMesh.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = true;
      this.updatePaper();
    });

    // ---- Ngôi sao trên ngọn: chính là lá thư đã gấp ----
    this.star = new Mesh(makeStar(FOLDED_STAR.outer, FOLDED_STAR.inner, FOLDED_STAR.puff), foldedGold());
    this.star.visible = false;

    // ---- Sao giấy nhỏ, bay ra từ hộp quà "Yêu thương" ----
    const used = [...balls.map((b) => b.p), bellAt];
    this.hooks = scatter(outer.filter((t) => t.p.z > -0.4), 18, (h) => lerp(0.8, 0.5, h), rnd, used, 0.34);
    this.paperMesh = new InstancedMesh(
      makeStar(0.17, 0.095, 0.06),
      new MeshStandardMaterial({ color: '#f6e6c4', roughness: 0.6, metalness: 0.1, flatShading: true, emissive: '#ff9d3c', emissiveIntensity: 0.32 }),
      this.hooks.length,
    );
    this.paperMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.paperMesh.frustumCulled = false;
    this.paperMesh.visible = false;
    this.add(this.paperMesh);
  }

  private updatePaper() {
    const t = this.paper.t;
    this.paperMesh.visible = t > 0;
    if (t === this.lastPaper || (t <= 0 && this.lastPaper <= 0)) return;
    this.lastPaper = t;
    const m = new Matrix4(), p = new Vector3(), q = new Quaternion(), e = new Euler(), s = new Vector3();
    const n = this.hooks.length;
    this.hooks.forEach((h, i) => {
      const delay = (i / n) * 0.45;
      const raw = clamp((t - delay) / 0.55, 0, 1);
      const u = raw < 0.5 ? 4 * raw ** 3 : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      const arc = Math.sin(u * Math.PI);
      p.lerpVectors(this.paperFrom, h.p, u);
      p.addScaledVector(h.out, arc * (1.1 + (i % 3) * 0.35) + 0.1 * u);
      p.y += arc * 1.1 - 0.12 * u;
      q.setFromEuler(e.set((1 - u) * 5, Math.atan2(h.out.x, h.out.z) + (1 - u) * 7, 0));
      m.compose(p, q, s.setScalar(clamp(raw * 5, 0.0001, 1)));
      this.paperMesh.setMatrixAt(i, m);
    });
    this.paperMesh.instanceMatrix.needsUpdate = true;
  }

}
