import { Color, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { NOISE_GLSL, U, smoothstep } from '../core/shared';

const wave = (x: number, z: number) =>
  Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.17 - 0.4) * 0.55 +
  Math.sin(x * 0.47 - z * 0.31) * 0.2 + Math.cos(x * 0.09 + z * 0.13) * 0.8;

/** Độ cao mặt tuyết. Khoảng trống quanh cây gần như phẳng, sau lưng là sườn đồi. */
export function groundHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const open = smoothstep(6, 17, r);
  const hill = 7.4 * smoothstep(-15, -34, z) * (0.82 + 0.18 * Math.cos(x * 0.11));
  const flank = 2.4 * smoothstep(11, 30, Math.abs(x)) ;
  return (wave(x, z) * 0.75 + flank) * open + hill + (1 - open) * 0.05 * wave(x * 3, z * 3);
}

export function createTerrain(): Mesh {
  const geo = new PlaneGeometry(150, 130, 170, 150);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -14);
  const p = geo.attributes.position!;
  for (let i = 0; i < p.count; i++) p.setY(i, groundHeight(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();

  const mat = new MeshStandardMaterial({ color: new Color('#b4c8c6'), roughness: 0.92, metalness: 0, envMapIntensity: 0.25 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uLit: U.uLit, uWave: U.uWave, uStarPower: U.uStarPower, uTimeG: U.uTime });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vW;
        uniform float uLit, uWave, uStarPower, uTimeG;
        ${NOISE_GLSL}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // Mặt tuyết gợn rất nông, lấy đạo hàm từ noise thay cho normal map.
          float e = 0.06;
          vec2 q = vW.xz;
          float n0 = vnoise(q * 1.7) * 0.6 + vnoise(q * 6.0) * 0.22;
          float nx = vnoise((q + vec2(e, 0.0)) * 1.7) * 0.6 + vnoise((q + vec2(e, 0.0)) * 6.0) * 0.22;
          float nz = vnoise((q + vec2(0.0, e)) * 1.7) * 0.6 + vnoise((q + vec2(0.0, e)) * 6.0) * 0.22;
          vec3 bump = vec3(n0 - nx, 0.0, n0 - nz) / e * 0.16;
          normal = normalize(normal + (viewMatrix * vec4(bump, 0.0)).xyz);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float r = length(vW.xz);
          float pool = exp(-r * r / 26.0) * 0.55 + exp(-r * r / 130.0) * 0.16;
          float on = smoothstep(0.55, 1.0, uLit) + max(0.0, 1.0 - abs(uWave) * 6.0) * 0.6;
          float under = smoothstep(0.4, 2.4, r);
          totalEmissiveRadiance += vec3(1.0, 0.52, 0.22) * pool * on * under * (0.72 + 0.28 * vnoise(vW.xz * 2.2));
          totalEmissiveRadiance += vec3(0.95, 0.72, 0.42) * exp(-r * r / 60.0) * uStarPower * 0.05;
          // Tinh thể tuyết bắt sáng: thưa, chỉ thấy ở gần.
          vec2 cell = floor(vW.xz * 46.0);
          float g = step(0.9965, hash21(cell));
          float tw = 0.5 + 0.5 * sin(uTimeG * 1.2 + hash21(cell + 3.1) * 40.0 + vW.x * 3.0);
          totalEmissiveRadiance += vec3(1.0, 0.9, 0.75) * g * tw * tw * (0.1 + on * pool * 2.6) * smoothstep(34.0, 12.0, vViewPosition.z);
        }`);
  };
  const mesh = new Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}
