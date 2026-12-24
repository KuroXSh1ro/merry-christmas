import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { U, seeded } from '../core/shared';
import type { Stage } from '../core/Stage';

/** Tuyết quấn quanh camera: hạt đi ra khỏi hộp sẽ quay lại phía đối diện, tính hoàn toàn trên GPU. */
export class Snow extends Points<BufferGeometry, ShaderMaterial> {
  /** Tỉ lệ hạt hiển thị (0..1) và tốc độ rơi. */
  readonly amount: { value: number };
  private fall = 0;
  speed = 1;

  constructor(stage: Stage) {
    const n = stage.lite ? 1300 : 2600;
    const rnd = seeded(23);
    const pos = new Float32Array(n * 3);
    const data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos.set([rnd(), rnd(), rnd()], i * 3);
      data.set([0.022 + Math.pow(rnd(), 3) * 0.05, rnd() * 6.28, i / n], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aData', new BufferAttribute(data, 3));
    const amount = { value: 0.42 };
    super(g, new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        uTime: U.uTime, uPx: U.uPx, uLit: U.uLit, uFall: { value: 0 }, uAmount: amount,
        uCam: { value: new Vector3() }, uStarPos: U.uStarPos, uStarPower: U.uStarPower,
      },
      vertexShader: /* glsl */ `
        attribute vec3 aData;
        uniform float uTime, uPx, uFall, uAmount, uLit, uStarPower;
        uniform vec3 uCam, uStarPos;
        varying float vA, vSoft;
        varying vec3 vC;
        const vec3 BOX = vec3(30.0, 18.0, 30.0);
        void main() {
          vec3 p = position * BOX;
          p.y -= uFall * (0.6 + aData.x * 9.0);
          p.x += sin(uTime * 0.32 + aData.y) * 0.6 + uFall * 0.16;
          p.z += cos(uTime * 0.26 + aData.y * 1.7) * 0.5;
          vec3 c = uCam - vec3(0.0, 0.0, 9.0);
          p = mod(p - c + BOX * 0.5, BOX) + c - BOX * 0.5;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float depth = -mv.z;
          // Ở quá gần thì mất nét: hạt to ra và nhạt đi như ống kính thật.
          float blur = smoothstep(7.5, 1.4, depth);
          float s = aData.x * (1.0 + blur * 2.6) * uPx / max(depth, 0.3);
          gl_PointSize = clamp(s, 1.6, 90.0);
          vSoft = mix(0.5, 1.0, blur);
          float edge = smoothstep(15.0, 11.0, abs(p.x - c.x)) * smoothstep(9.0, 7.0, abs(p.y - c.y));
          vA = min(1.0, s / 1.6) * mix(0.6, 0.06, blur) * edge
             * smoothstep(0.35, 1.2, depth) * step(aData.z, uAmount) * step(0.0, p.y);
          float near = exp(-dot(p.xz, p.xz) / 30.0) * uLit;
          vec3 ds = p - uStarPos;
          near += uStarPower * 0.8 / (1.0 + dot(ds, ds) * 0.8);
          vC = mix(vec3(0.62, 0.78, 0.73), vec3(1.15, 0.86, 0.56), clamp(near, 0.0, 1.0));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA, vSoft;
        varying vec3 vC;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 1.0 - vSoft, d) * vA;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vC, a);
        }`,
    }));
    this.amount = amount;
    this.frustumCulled = false;
    this.renderOrder = 20;
    stage.onUpdate((dt) => {
      this.fall += dt * 0.62 * this.speed;
      this.material.uniforms.uFall!.value = this.fall;
      (this.material.uniforms.uCam!.value as Vector3).copy(stage.camera.position);
    });
  }
}
