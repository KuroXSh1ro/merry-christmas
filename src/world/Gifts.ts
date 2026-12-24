import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { GiftId } from '../content';
import { U, seeded } from '../core/shared';
import type { Stage } from '../core/Stage';
import { canvas, fibre, sprig, starPath, toTexture } from './textures';

/** Dải ruy băng: bề rộng theo trục z, chạy dọc đường cong trong mặt phẳng xy. */
function band(points: [number, number][], width: number, pinch = 0): BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const n = points.length - 1;
  points.forEach(([x, y], i) => {
    const u = i / n;
    const w = width * (1 - pinch * Math.pow(Math.abs(u - 0.5) * 2, 3)) * 0.5;
    pos.push(x, y, -w, x, y, w);
    uv.push(u, 0, u, 1);
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Nơ thắt tay: bốn vòng, hai đuôi và nút giữa. Dùng chung cho hộp quà và chuông. */
export function makeBow(material: MeshStandardMaterial, size: number, tails = true): Group {
  const g = new Group();
  const loop: [number, number][] = [];
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const r = Math.sin(a / 2);
    loop.push([Math.pow(r, 1.25) * 1.02 * (0.5 - 0.5 * Math.cos(a)) + 0.03, Math.sin(a) * -0.34 * r + 0.16 * r]);
  }
  const lg = band(loop, 0.36, 0.62);
  for (const [ry, rz, sc] of [[0.32, 0.2, 1], [Math.PI + 0.32, 0.2, 1], [1.8, 0.52, 0.78], [Math.PI + 1.8, 0.52, 0.78]] as const) {
    const m = new Mesh(lg, material);
    m.rotation.set(0, ry, rz, 'YXZ');
    m.scale.setScalar(sc);
    m.castShadow = true;
    g.add(m);
  }
  if (tails) {
    const tail: [number, number][] = Array.from({ length: 14 }, (_, i) => {
      const u = i / 13;
      return [u * 0.95, 0.05 + Math.sin(u * 5.2) * 0.07 * (1 - u * 0.3) - u * 0.1];
    });
    const tg = band(tail, 0.24, 0);
    for (const ry of [0.98, -0.62 + Math.PI]) {
      const m = new Mesh(tg, material);
      m.rotation.y = ry;
      m.castShadow = true;
      g.add(m);
    }
  }
  const knot = new Mesh(new RoundedBoxGeometry(0.24, 0.2, 0.26, 3, 0.08), material);
  knot.position.y = 0.09;
  g.add(knot);
  g.scale.setScalar(size);
  return g;
}

function wrap(kind: GiftId): CanvasTexture {
  const S = 512;
  const [c, g] = canvas(S, S);
  const rnd = seeded(kind.length * 31);
  const fill = (col: string) => { g.fillStyle = col; g.fillRect(0, 0, S, S); };
  if (kind === 'home') {
    fill('#701526');
    for (let i = 0; i < 16; i++) {
      g.fillStyle = 'rgba(241,226,200,.85)'; g.fillRect(i * 32, 0, 5, S);
      g.fillStyle = 'rgba(214,160,90,.8)'; g.fillRect(i * 32 + 12, 0, 1.6, S);
    }
  } else if (kind === 'calm') {
    fill('#e8dcc4');
    for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
      sprig(g, i * 86 + (j % 2) * 43 + 10, j * 86 + 52, 48, -0.9 + rnd() * 1.1, '#285443', 2.6);
      g.fillStyle = '#8b2436';
      g.beginPath(); g.arc(i * 86 + (j % 2) * 43 + 14, j * 86 + 56, 4.4, 0, 7); g.fill();
    }
  } else if (kind === 'joy') {
    fill('#bf9a62');
    g.strokeStyle = '#ecd6ac'; g.lineWidth = 3;
    for (let i = -8; i < 17; i++) {
      g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + S, S); g.stroke();
      g.beginPath(); g.moveTo(i * 64, S); g.lineTo(i * 64 + S, 0); g.stroke();
    }
  } else if (kind === 'love') {
    fill('#1b4738');
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      g.fillStyle = (i + j) % 3 ? '#d9b173' : '#efe3cb';
      starPath(g, i * 64 + (j % 2) * 32 + 16, j * 64 + 32, (i + j) % 3 ? 9 : 14); g.fill();
    }
  } else {
    // Kẻ ô kiểu len dệt.
    fill('#183c35');
    for (const [w, col] of [[74, 'rgba(120,24,40,.72)'], [14, 'rgba(232,214,180,.75)'], [4, 'rgba(220,170,100,.95)']] as const) {
      g.fillStyle = col;
      for (let i = 0; i < 4; i++) { g.fillRect(i * 128 + 64 - w / 2, 0, w, S); g.fillRect(0, i * 128 + 64 - w / 2, S, w); }
    }
  }
  const t = toTexture(c, { repeat: true });
  return t;
}

const SPEC: Record<GiftId, { at: [number, number]; size: [number, number, number]; turn: number; ribbon: string; bow: number }> = {
  home: { at: [-3.05, 1.75], size: [1.3, 1.05, 1.15], turn: 0.42, ribbon: '#e3bd7f', bow: 0.44 },
  calm: { at: [-1.62, 3.25], size: [0.98, 0.62, 0.98], turn: -0.22, ribbon: '#7a1729', bow: 0.36 },
  joy: { at: [0.12, 3.75], size: [0.8, 0.92, 0.8], turn: 0.3, ribbon: '#eee0c6', bow: 0.32 },
  love: { at: [1.72, 3.1], size: [1.08, 0.7, 0.9], turn: -0.36, ribbon: '#8c1c30', bow: 0.38 },
  hope: { at: [3.1, 1.65], size: [1.12, 1.3, 1.12], turn: 0.24, ribbon: '#dcb06a', bow: 0.42 },
};

export class Gift extends Group {
  readonly lid = new Group();
  /** 0 đóng, 1 mở. */
  readonly state = { open: 0, glow: 0 };
  opened = false;
  readonly top: Vector3;
  private beam: ShaderMaterial;
  private inner: MeshBasicMaterial;

  constructor(readonly kind: GiftId, stage: Stage) {
    super();
    const sp = SPEC[kind];
    const [w, h, d] = sp.size;
    const lidH = Math.max(0.15, h * 0.2);
    const map = wrap(kind);
    const mat = new MeshStandardMaterial({ map, roughness: 0.52, metalness: kind === 'joy' ? 0.12 : 0.04, bumpMap: fibre(), bumpScale: 0.3, envMapIntensity: 0.8 });
    const rib = new MeshStandardMaterial({ color: sp.ribbon, roughness: 0.36, metalness: 0.2, side: DoubleSide, envMapIntensity: 1.1 });

    const add = (mesh: Mesh, parent: Group, x = 0, y = 0, z = 0) => {
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    // Thân hộp rỗng, để khi mở nắp thấy ánh sáng bên trong.
    const bh = h - lidH, th = 0.035;
    add(new Mesh(new RoundedBoxGeometry(w, bh, th, 2, 0.012), mat), this, 0, bh / 2, d / 2 - th / 2);
    add(new Mesh(new RoundedBoxGeometry(w, bh, th, 2, 0.012), mat), this, 0, bh / 2, -d / 2 + th / 2);
    add(new Mesh(new RoundedBoxGeometry(th, bh, d, 2, 0.012), mat), this, w / 2 - th / 2, bh / 2, 0);
    add(new Mesh(new RoundedBoxGeometry(th, bh, d, 2, 0.012), mat), this, -w / 2 + th / 2, bh / 2, 0);
    this.inner = new MeshBasicMaterial({ color: new Color(0, 0, 0) });
    const floor = new Mesh(new BoxGeometry(w - th * 2, 0.02, d - th * 2), this.inner);
    floor.position.y = bh * 0.55;
    this.add(floor);

    const rw = 0.085 + w * 0.05;
    for (const sgn of [-1, 1]) {
      add(new Mesh(new BoxGeometry(rw, bh, 0.012), rib), this, 0, bh / 2, sgn * (d / 2 + 0.002));
      add(new Mesh(new BoxGeometry(0.012, bh, rw), rib), this, sgn * (w / 2 + 0.002), bh / 2, 0);
    }

    // Nắp, bản lề ở cạnh sau.
    this.lid.position.set(0, bh, -d / 2 - 0.02);
    const lw = w + 0.06, ld = d + 0.06;
    add(new Mesh(new RoundedBoxGeometry(lw, lidH, ld, 3, 0.022), mat), this.lid, 0, lidH / 2, d / 2 + 0.02);
    add(new Mesh(new BoxGeometry(rw, lidH + 0.012, ld + 0.014), rib), this.lid, 0, lidH / 2, d / 2 + 0.02);
    add(new Mesh(new BoxGeometry(lw + 0.014, lidH + 0.012, rw), rib), this.lid, 0, lidH / 2, d / 2 + 0.02);
    const bow = makeBow(rib, sp.bow);
    bow.position.set(0, lidH + 0.005, d / 2 + 0.02);
    bow.rotation.y = 0.5;
    this.lid.add(bow);
    this.add(this.lid);

    // Luồng sáng hắt lên khi mở.
    this.beam = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      uniforms: { uGlow: { value: 0 }, uTime: U.uTime },
      vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uGlow; varying vec2 vUv; varying vec3 vN, vV;
        void main(){ float f = pow(abs(dot(vN, vV)), 1.6); float a = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.7) * f * uGlow; gl_FragColor = vec4(vec3(1.0, 0.68, 0.34) * a * 0.55, 1.0); }`,
    });
    const beam = new Mesh(new CylinderGeometry(w * 0.95, w * 0.36, 2.3, 28, 1, true), this.beam);
    beam.position.y = bh + 1.05;
    beam.renderOrder = 8;
    this.add(beam);

    this.position.set(sp.at[0], 0.0, sp.at[1]);
    this.rotation.y = sp.turn;
    this.top = new Vector3(sp.at[0], h * 0.62, sp.at[1]);
    stage.onUpdate(() => {
      this.lid.rotation.x = -this.state.open * 1.95;
      const g = this.state.glow;
      this.beam.uniforms.uGlow!.value = g;
      beam.visible = g > 0.003;
      const k = this.state.open * (0.55 + g * 1.4);
      this.inner.color.setRGB(k * 1.25, k * 0.72, k * 0.32);
    });
  }

  reset() {
    this.opened = false;
    this.state.open = this.state.glow = 0;
    this.rotation.z = 0;
    this.scale.setScalar(1);
  }
}
