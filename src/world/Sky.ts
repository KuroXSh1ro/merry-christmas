import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, Group, Mesh, Points, ShaderMaterial, SphereGeometry } from 'three';
import { NOISE_GLSL, U, seeded } from '../core/shared';
import type { Stage } from '../core/Stage';

export class Sky extends Group {
  constructor(stage: Stage) {
    super();
    const dome = new Mesh(
      new SphereGeometry(200, 48, 32),
      new ShaderMaterial({
        side: BackSide, depthWrite: false, fog: false,
        uniforms: {
          uFogColor: U.uFogColor,
          uLit: U.uLit,
          uZenith: { value: new Color('#04100f') },
          uMid: { value: new Color('#12342f') },
          uEmber: { value: new Color('#7a5148') },
          uFogDensity: U.uFogDensity,
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uFogColor, uZenith, uMid, uEmber;
          uniform float uLit, uFogDensity;
          varying vec3 vDir;
          ${NOISE_GLSL}
          void main() {
            vec3 d = normalize(vDir);
            float y = d.y;
            vec3 col = mix(uMid, uZenith, smoothstep(0.06, 0.62, y));
            // Quầng chiều muộn còn sót lại phía sau rừng.
            float side = pow(max(0.0, -d.z), 3.0);
            float band = exp(-pow((y - 0.07) / 0.11, 2.0));
            float cloud = vnoise(vec2(atan(d.x, -d.z) * 5.0, y * 26.0)) * 0.6
                        + vnoise(vec2(atan(d.x, -d.z) * 13.0 + 4.0, y * 60.0)) * 0.4;
            col += uEmber * band * side * (0.16 + 0.26 * cloud);
            col = mix(uFogColor, col, smoothstep(-0.02, mix(0.08, 0.3, clamp(uFogDensity * 20.0 - 0.3, 0.0, 1.0)), y));
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    );
    dome.renderOrder = -10;
    dome.frustumCulled = false;

    const n = 620;
    const rnd = seeded(11);
    const pos = new Float32Array(n * 3);
    const data = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const az = rnd() * Math.PI * 2;
      const y = 0.1 + rnd() * 0.85;
      const r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(az) * r * 190, y * 190, Math.sin(az) * r * 190], i * 3);
      data.set([0.35 + Math.pow(rnd(), 6) * 1.1, rnd() * 6.28], i * 2);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aData', new BufferAttribute(data, 2));
    const stars = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uTime: U.uTime, uPx: U.uPx },
      vertexShader: /* glsl */ `
        attribute vec2 aData;
        uniform float uTime, uPx;
        varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float s = aData.x * 0.62 * uPx / -mv.z;
          gl_PointSize = max(s, 1.5);
          vA = min(1.0, s / 1.5) * (0.62 + 0.38 * sin(uTime * (0.35 + aData.x * 0.4) + aData.y))
             * smoothstep(0.08, 0.3, normalize(position).y);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vec3(0.86, 0.95, 0.9) * vA * smoothstep(1.0, 0.0, d), 1.0);
        }`,
    }));
    stars.frustumCulled = false;
    this.add(dome, stars);
    stage.onUpdate(() => this.position.copy(stage.camera.position));
  }
}
