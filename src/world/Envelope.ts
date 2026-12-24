import {
  BufferAttribute, BufferGeometry, Color, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Shape,
} from 'three';
import { ENVELOPE } from '../content';
import { PALETTE, seeded } from '../core/shared';
import { makeStar } from './starShape';
import { canvas, fibre, sprig, starPath, toTexture } from './textures';

export const ENV_W = 2.06;
export const ENV_H = 1.36;
const HW = ENV_W / 2, HH = ENV_H / 2;

function panel(shape: Shape, depth = 0.003): ExtrudeGeometry {
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.0025, bevelSize: 0.0025, bevelSegments: 2, curveSegments: 12 });
}

/** Tam giác có mũi bo tròn. */
function flapShape(ax: number, ay: number, bx: number, by: number, tx: number, ty: number, round = 0.1): Shape {
  const s = new Shape();
  const mix = (p: number, q: number, t: number) => p + (q - p) * t;
  s.moveTo(ax, ay);
  s.lineTo(mix(tx, ax, round), mix(ty, ay, round));
  s.quadraticCurveTo(tx, ty, mix(tx, bx, round), mix(ty, by, round));
  s.lineTo(bx, by);
  s.closePath();
  return s;
}

function addressTexture() {
  const [c, g] = canvas(1648, 1088);
  g.fillStyle = PALETTE.wine;
  g.fillRect(0, 0, c.width, c.height);
  // Tem: răng cưa, cây thông khắc nét.
  const sx = 1262, sy = 104, sw = 270, sh = 330;
  g.fillStyle = '#efe4cd';
  g.fillRect(sx, sy, sw, sh);
  g.fillStyle = PALETTE.wine;
  for (let x = 0; x <= sw; x += 27) for (const y of [0, sh]) { g.beginPath(); g.arc(sx + x, sy + y, 8, 0, 7); g.fill(); }
  for (let y = 0; y <= sh; y += 27.5) for (const x of [0, sw]) { g.beginPath(); g.arc(sx + x, sy + y, 8, 0, 7); g.fill(); }
  g.fillStyle = '#1d4636';
  g.fillRect(sx + 26, sy + 26, sw - 52, sh - 92);
  const cx = sx + sw / 2;
  for (let i = 0; i < 9; i++) {
    const y = sy + 70 + i * 17, l = 18 + i * 9;
    sprig(g, cx, y, l, Math.PI * 0.5 - 0.95, '#efe4cd', 2);
    sprig(g, cx, y, l, Math.PI * 0.5 + 0.95, '#efe4cd', 2);
  }
  g.fillStyle = PALETTE.champagne;
  starPath(g, cx, sy + 58, 15); g.fill();
  g.fillStyle = '#1d4636';
  g.font = "italic 25px 'Old Standard TT'";
  g.textAlign = 'center';
  g.fillText(ENVELOPE.stamp, cx, sy + sh - 28);
  // Dấu bưu điện.
  g.strokeStyle = 'rgba(241,231,211,.62)';
  g.lineWidth = 4;
  g.beginPath(); g.arc(1172, 306, 104, 0, 7); g.stroke();
  g.lineWidth = 2.5;
  g.beginPath(); g.arc(1172, 306, 74, 0, 7); g.stroke();
  g.fillStyle = 'rgba(241,231,211,.7)';
  g.font = "42px 'Old Standard TT'";
  g.fillText('24.12', 1172, 320);
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    for (let x = 0; x <= 240; x += 6) g[x ? 'lineTo' : 'moveTo'](820 + x, 246 + i * 30 + Math.sin(x * 0.05) * 7);
    g.stroke();
  }
  // Địa chỉ.
  g.textAlign = 'left';
  g.fillStyle = PALETTE.ivory;
  g.font = "190px 'Charm'";
  g.fillText(ENVELOPE.to, 170, 640);
  g.font = "74px 'Charm'";
  g.fillText(ENVELOPE.line1, 180, 780);
  g.fillText(ENVELOPE.line2, 180, 894);
  return toTexture(c);
}

function linerTexture() {
  const [c, g] = canvas(1024, 700);
  g.fillStyle = '#17392d';
  g.fillRect(0, 0, 1024, 700);
  const rnd = seeded(3);
  for (let j = 0; j < 9; j++) for (let i = 0; i < 12; i++) {
    const x = i * 92 + (j % 2 ? 46 : 0), y = j * 84 + 20;
    if ((i + j * 2) % 3 === 0) { g.fillStyle = '#d8b074'; starPath(g, x, y, 11); g.fill(); }
    else sprig(g, x - 16, y + 10, 42, -0.6 + rnd() * 0.5, '#4f7f69', 2.2);
  }
  return toTexture(c);
}

function sealGeometry(): BufferGeometry {
  const rings = 14, segs = 72, R = 0.148;
  const rnd = seeded(91);
  const ph = [rnd() * 6, rnd() * 6, rnd() * 6];
  const pos: number[] = [], idx: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const u = r / rings;
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const edge = 1 + 0.045 * Math.sin(a * 3 + ph[0]!) + 0.03 * Math.sin(a * 5 + ph[1]!) + 0.02 * Math.sin(a * 9 + ph[2]!);
      const rad = R * u * (u > 0.72 ? 1 + (edge - 1) * ((u - 0.72) / 0.28) : 1);
      // Lòng lõm phẳng, gờ tròn bao quanh, mép ngoài đổ xuống.
      const rimBump = Math.exp(-Math.pow((u - 0.82) / 0.1, 2)) * 0.017;
      const z = (u > 0.86 ? 0.02 * Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.86) / 0.14, 2))) : 0.02) + rimBump;
      pos.push(Math.cos(a) * rad, Math.sin(a) * rad, z);
      if (r < rings) {
        const n = (s + 1) % segs, p = r * segs;
        idx.push(p + s, p + segs + s, p + n, p + n, p + segs + s, p + segs + n);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Phong bì. Mặt có dấu sáp hướng +z, mặt địa chỉ hướng -z. */
export class Envelope extends Group {
  /** Bản lề nắp: 0 đóng, 1 mở hết ra sau. */
  readonly flap = new Group();
  readonly seal = new Group();

  constructor() {
    super();
    const paper = new MeshStandardMaterial({ color: PALETTE.wine, roughness: 0.78, bumpMap: fibre(), bumpScale: 0.6, envMapIntensity: 0.5 });
    const paperLight = paper.clone();
    paperLight.color = new Color('#741a29');
    const liner = new MeshStandardMaterial({ map: linerTexture(), roughness: 0.7, envMapIntensity: 0.5 });
    const address = new MeshStandardMaterial({ map: addressTexture(), roughness: 0.78, bumpMap: fibre(), bumpScale: 0.6, envMapIntensity: 0.5 });

    const add = (g: BufferGeometry, m: MeshStandardMaterial, z: number, parent: Group = this) => {
      const mesh = new Mesh(g, m);
      mesh.position.z = z;
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    const r = 0.02;
    const body = new Shape();
    body.moveTo(-HW + r, -HH); body.lineTo(HW - r, -HH); body.quadraticCurveTo(HW, -HH, HW, -HH + r);
    body.lineTo(HW, HH); body.lineTo(-HW, HH); body.lineTo(-HW, -HH + r); body.quadraticCurveTo(-HW, -HH, -HW + r, -HH);
    add(panel(body), paper, -0.026);
    const front = add(new PlaneGeometry(ENV_W - 0.004, ENV_H - 0.004), address, -0.0292);
    front.rotation.y = Math.PI;
    add(new PlaneGeometry(ENV_W - 0.05, ENV_H - 0.03), liner, -0.0195);

    add(panel(flapShape(-HW, -HH, -HW, HH, -0.02, -0.02, 0.05)), paper, 0.018);
    add(panel(flapShape(HW, HH, HW, -HH, 0.02, -0.02, 0.05)), paper, 0.019);
    add(panel(flapShape(HW, -HH, -HW, -HH, 0, 0.1, 0.09)), paperLight, 0.026);

    // Nắp quay quanh mép trên; bản lề nằm ở mặt sau để khi mở nó lùi ra sau tờ giấy.
    this.flap.position.set(0, HH, -0.018);
    const flapGeo = panel(flapShape(-HW, 0, HW, 0, 0, -0.86, 0.1));
    add(flapGeo, paperLight, 0.053, this.flap);
    const linerShape = flapShape(-HW + 0.07, 0, HW - 0.07, 0, 0, -0.79, 0.1);
    const lg = new ExtrudeGeometry(linerShape, { depth: 0.0005, bevelEnabled: false, curveSegments: 12 });
    const luv = lg.attributes.uv!;
    for (let i = 0; i < luv.count; i++) luv.setXY(i, luv.getX(i) / ENV_W + 0.5, luv.getY(i) / ENV_H + 1);
    add(lg, liner, 0.0488, this.flap);

    const wax = new MeshStandardMaterial({ color: '#c08a3e', roughness: 0.34, metalness: 0.55, envMapIntensity: 1.1 });
    const disc = new Mesh(sealGeometry(), wax);
    disc.castShadow = true;
    const star = new Mesh(makeStar(0.082, 0.042, 0.016), wax);
    star.position.z = 0.019;
    this.seal.add(disc, star);
    this.seal.position.set(0, -0.755, 0.057);
    this.flap.add(this.seal);
    this.add(this.flap);
  }

  set open(v: number) { this.flap.rotation.x = -Math.PI * 1.02 * v; }
  get open() { return this.flap.rotation.x / (-Math.PI * 1.02); }

  reset() {
    this.open = 0;
    this.seal.scale.setScalar(1);
    this.visible = true;
  }
}
