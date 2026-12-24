import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Points, Quaternion, ShaderMaterial, Shape, ExtrudeGeometry, TorusGeometry, Vector3,
} from 'three';
import { U, clamp, seeded } from '../core/shared';
import type { Stage } from '../core/Stage';
import { groundHeight } from './Terrain';

const TRACK_R = 4.95;

/** Đoàn tàu gỗ và đường ray. `lay` 0 → 1 trải ray, `run` là tốc độ. */
export class Train extends Group {
  readonly state = { lay: 0, size: 0, run: 0 };
  private angle = 2.2;

  constructor(stage: Stage) {
    super();
    this.position.y = 0.05;
    const wood = new MeshStandardMaterial({ color: '#5b3b26', roughness: 0.85 });
    const brass = new MeshStandardMaterial({ color: '#d9ab5e', metalness: 0.85, roughness: 0.3, envMapIntensity: 1.3 });
    const wine = new MeshStandardMaterial({ color: '#7a1829', roughness: 0.42, envMapIntensity: 0.9 });
    const green = new MeshStandardMaterial({ color: '#1f5241', roughness: 0.42, envMapIntensity: 0.9 });
    const dark = new MeshStandardMaterial({ color: '#22201d', roughness: 0.5, metalness: 0.4 });

    const n = 88;
    const ties = new InstancedMesh(new BoxGeometry(0.46, 0.035, 0.1), wood, n);
    ties.frustumCulled = false;
    const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), s = new Vector3();
    const rails = [TRACK_R - 0.14, TRACK_R + 0.14].map((r) => {
      const g = new TorusGeometry(r, 0.014, 6, 200);
      g.rotateX(Math.PI / 2);
      const mesh = new Mesh(g, brass);
      mesh.position.y = 0.035;
      this.add(mesh);
      return mesh;
    });
    this.add(ties);

    const box = (w: number, h: number, d: number, mat: MeshStandardMaterial, x: number, y: number, z: number, g: Group) => {
      const mesh = new Mesh(new BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      g.add(mesh);
      return mesh;
    };
    const wheel = new CylinderGeometry(0.075, 0.075, 0.04, 18);
    wheel.rotateX(Math.PI / 2);
    const wheels = (g: Group, xs: number[]) => {
      for (const x of xs) for (const z of [-0.15, 0.15]) {
        const w = new Mesh(wheel, dark);
        w.position.set(x, 0.075, z);
        g.add(w);
      }
    };
    // Trục x là hướng chạy.
    const loco = new Group();
    box(0.62, 0.07, 0.27, dark, 0, 0.13, 0, loco);
    const boiler = new Mesh(new CylinderGeometry(0.115, 0.115, 0.4, 22), wine);
    boiler.rotation.z = Math.PI / 2;
    boiler.position.set(0.09, 0.285, 0);
    const nose = new Mesh(new CylinderGeometry(0.12, 0.12, 0.03, 22), brass);
    nose.rotation.z = Math.PI / 2;
    nose.position.set(0.3, 0.285, 0);
    const stack = new Mesh(new CylinderGeometry(0.06, 0.035, 0.17, 16), brass);
    stack.position.set(0.2, 0.47, 0);
    const dome = new Mesh(new CylinderGeometry(0.035, 0.045, 0.07, 14), brass);
    dome.position.set(0.05, 0.42, 0);
    loco.add(boiler, nose, stack, dome);
    box(0.22, 0.28, 0.27, wine, -0.2, 0.31, 0, loco);
    box(0.28, 0.03, 0.33, brass, -0.2, 0.465, 0, loco);
    const lamp = new Mesh(new CylinderGeometry(0.035, 0.035, 0.02, 14), new MeshBasicMaterial({ color: new Color(3.2, 2.1, 1.1) }));
    lamp.rotation.z = Math.PI / 2;
    lamp.position.set(0.322, 0.285, 0);
    loco.add(lamp);
    wheels(loco, [-0.2, 0, 0.2]);

    const car = (mat: MeshStandardMaterial, load: (g: Group) => void) => {
      const g = new Group();
      box(0.5, 0.05, 0.26, dark, 0, 0.13, 0, g);
      box(0.46, 0.15, 0.25, mat, 0, 0.23, 0, g);
      box(0.49, 0.025, 0.28, brass, 0, 0.31, 0, g);
      load(g);
      wheels(g, [-0.14, 0.14]);
      return g;
    };
    const cars = [
      loco,
      car(green, (g) => {
        // Một cây thông con đang được chở về nhà.
        for (let i = 0; i < 3; i++) {
          const c = new Mesh(new ConeGeometry(0.11 - i * 0.025, 0.16, 12), green);
          c.position.set(0, 0.38 + i * 0.09, 0);
          g.add(c);
        }
      }),
      car(wine, (g) => {
        box(0.13, 0.12, 0.13, brass, -0.1, 0.36, 0, g);
        box(0.12, 0.17, 0.14, green, 0.06, 0.385, 0.02, g);
      }),
    ];
    cars.forEach((c) => { c.traverse((o) => { if (o instanceof Mesh) o.castShadow = false; }); this.add(c); });

    let laid = -1;
    stage.onUpdate((dt) => {
      const { lay, size, run } = this.state;
      this.visible = lay > 0.001;
      if (!this.visible) return;
      if (laid !== lay) {
        laid = lay;
        rails.forEach((r) => r.geometry.setDrawRange(0, Math.floor((r.geometry.index!.count * lay) / 36) * 36));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          // Torus sau khi xoay chạy theo chiều (cos, sin) trên mặt phẳng xz.
          const k = clamp((lay * 1.05 - i / n) * 14, 0.0001, 1);
          m.compose(new Vector3(Math.cos(a) * TRACK_R, 0.012, Math.sin(a) * TRACK_R), q.setFromAxisAngle(up, -a), s.setScalar(k));
          ties.setMatrixAt(i, m);
        }
        ties.instanceMatrix.needsUpdate = true;
      }
      this.angle -= dt * run * 0.2;
      cars.forEach((c, i) => {
        const a = this.angle + i * 0.128;
        c.position.set(Math.cos(a) * TRACK_R, 0.045, Math.sin(a) * TRACK_R);
        c.rotation.y = -a + Math.PI / 2;
        c.scale.setScalar(Math.max(0.0001, size));
        c.position.y += Math.sin(U.uTime.value * 17 + i * 2) * 0.0028 * run;
      });
    });
  }

  reset() { Object.assign(this.state, { lay: 0, size: 0, run: 0 }); this.angle = 2.2; }
}

/** Căn nhà trên đồi. `lamp` 0 → 1: đèn trong nhà bật sáng, khói bếp bay lên. */
export class Cabin extends Group {
  readonly state = { lamp: 0 };

  constructor(stage: Stage) {
    super();
    const wall = new MeshStandardMaterial({ color: '#2c1d16', roughness: 0.95 });
    const snow = new MeshStandardMaterial({ color: '#a9c1ba', roughness: 0.95 });
    const stone = new MeshStandardMaterial({ color: '#2a2f2c', roughness: 1 });
    const pane = new MeshBasicMaterial({ color: '#0b0d0c' });
    const gable = new Shape();
    gable.moveTo(-1.5, 0); gable.lineTo(1.5, 0); gable.lineTo(1.5, 1.35); gable.lineTo(0, 2.7); gable.lineTo(-1.5, 1.35); gable.closePath();
    const body = new Mesh(new ExtrudeGeometry(gable, { depth: 3.2, bevelEnabled: false }), wall);
    body.position.z = -3.2;
    this.add(body);
    const slope = Math.atan2(1.35, 1.5);
    for (const sgn of [-1, 1]) {
      const roof = new Mesh(new BoxGeometry(2.42, 0.2, 3.8), snow);
      roof.position.set(sgn * 0.88, 2.06, -1.55);
      roof.rotation.z = -sgn * slope;
      this.add(roof);
    }
    const chimney = new Mesh(new BoxGeometry(0.42, 1.3, 0.42), stone);
    chimney.position.set(0.8, 2.75, -1.9);
    const cap = new Mesh(new BoxGeometry(0.5, 0.1, 0.5), snow);
    cap.position.set(0.8, 3.43, -1.9);
    this.add(chimney, cap);
    const win = (x: number, y: number, w: number, h: number) => {
      const p = new Mesh(new PlaneGeometry(w, h), pane);
      p.position.set(x, y, 0.02);
      this.add(p);
      for (const [bw, bh] of [[0.05, h], [w, 0.05]] as const) {
        const b = new Mesh(new BoxGeometry(bw, bh, 0.03), wall);
        b.position.set(x, y, 0.035);
        this.add(b);
      }
    };
    win(-0.78, 0.86, 0.68, 0.74);
    win(0.8, 0.86, 0.68, 0.74);
    win(0, 1.86, 0.5, 0.5);
    const door = new Mesh(new PlaneGeometry(0.5, 1.05), new MeshStandardMaterial({ color: '#5c1422', roughness: 0.8 }));
    door.position.set(0, 0.52, 0.02);
    this.add(door);

    // Khói bếp và quầng sáng trên tuyết trước nhà.
    const puffs = 16;
    const pg = new BufferGeometry();
    pg.setAttribute('position', new BufferAttribute(new Float32Array(puffs * 3), 3));
    pg.setAttribute('aI', new BufferAttribute(Float32Array.from({ length: puffs }, (_, i) => i / puffs), 1));
    const smoke = new Points(pg, new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: U.uTime, uPx: U.uPx, uOn: { value: 0 } },
      vertexShader: `attribute float aI; uniform float uTime, uPx, uOn; varying float vA;
        void main(){ float t = fract(aI + uTime * 0.045); vec3 p = vec3(0.8 + sin(t * 5.0 + 1.0) * 0.3 * t + t * 1.5, 3.5 + t * 4.4, -1.9);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = (0.7 + t * 2.4) * uPx / -mv.z; vA = smoothstep(0.0, 0.12, t) * pow(1.0 - t, 1.6) * uOn; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.36, 0.46, 0.43), vA * 0.2 * smoothstep(1.0, 0.0, d)); }`,
    }));
    smoke.frustumCulled = false;
    const spill = new Mesh(new PlaneGeometry(6.4, 4.6), new ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
      uniforms: { uOn: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uOn; varying vec2 vUv; void main(){ vec2 p = (vUv - 0.5) * 2.0; float d = length(p); gl_FragColor = vec4(vec3(1.0, 0.55, 0.22) * pow(max(0.0, 1.0 - d), 2.2) * uOn * 0.4, 1.0); }',
    }));
    spill.position.set(0, 0.9, 0.4);
    spill.renderOrder = 4;
    this.add(smoke, spill);

    const place = () => {
      // Màn dọc hẹp hơn: đưa nhà lại gần trục giữa, cao trên sườn đồi.
      const portrait = stage.width / stage.height < 0.9;
      const x = portrait ? -6.4 : -9.4, z = -27;
      this.position.set(x, groundHeight(x, z) - 0.12, z);
      this.rotation.y = portrait ? 0.14 : 0.3;
      this.scale.setScalar(portrait ? 0.92 : 1.12);
    };
    place();
    stage.onResize(place);
    stage.onUpdate((_dt, t) => {
      const k = this.state.lamp * (0.94 + 0.06 * Math.sin(t * 2.3) * Math.sin(t * 5.1));
      pane.color.setRGB(0.035 + k * 3, 0.04 + k * 1.6, 0.036 + k * 0.62);
      smoke.material.uniforms.uOn!.value = this.state.lamp;
      spill.material.uniforms.uOn!.value = k;
      smoke.visible = spill.visible = k > 0.002;
    });
  }

  reset() { this.state.lamp = 0; }
}

/** Sao băng: vài vệt mảnh, sau đó thỉnh thoảng lại có một vệt. */
export class Meteors extends Group {
  active = false;
  private pool: { mesh: Mesh<PlaneGeometry, ShaderMaterial>; t: number; dur: number; from: Vector3; dir: Vector3 }[] = [];
  private next = 0;
  private burst = 0;
  private rnd = seeded(808);

  constructor(private stage: Stage) {
    super();
    for (let i = 0; i < 4; i++) {
      const mesh = new Mesh(new PlaneGeometry(1, 1).translate(-0.5, 0, 0), new ShaderMaterial({
        transparent: true, depthWrite: false, blending: AdditiveBlending,
        uniforms: { uA: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform float uA; varying vec2 vUv; void main(){ float y = abs(vUv.y - 0.5) * 2.0; float head = pow(vUv.x, 3.0); float a = head * smoothstep(1.0 , 0.0, y / max(0.08, vUv.x)) * uA; gl_FragColor = vec4(mix(vec3(0.6, 0.85, 0.78), vec3(1.0, 0.92, 0.78), head) * a * 2.4, 1.0); }',
      }));
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.add(mesh);
      this.pool.push({ mesh, t: 2, dur: 1, from: new Vector3(), dir: new Vector3() });
    }
    stage.onUpdate(this.update);
  }

  shower() { this.active = true; this.burst = 6; this.next = 0; }
  reset() { this.active = false; this.burst = 0; this.pool.forEach((p) => { p.t = 2; p.mesh.visible = false; }); }

  private spawn() {
    const slot = this.pool.find((p) => p.t >= 1);
    if (!slot) return;
    const cam = this.stage.camera;
    const aspect = cam.aspect;
    const r = this.rnd;
    // Đặt theo khung nhìn hiện tại. Màn dọc có tiêu đề ở trên cùng, nên sao băng bay thấp hơn.
    const ndc = new Vector3(aspect < 1 ? 0.25 + r() * 0.75 : 0.05 + r() * 0.9, aspect < 1 ? 0.24 + r() * 0.2 : 0.62 + r() * 0.34, 0.5).unproject(cam);
    slot.from.copy(ndc.sub(cam.position).normalize().multiplyScalar(120)).add(cam.position);
    const right = new Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    const up = new Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    const a = Math.PI + 0.42 + r() * 0.2;
    slot.dir.copy(right).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
    slot.t = 0;
    slot.dur = 1.1 + r() * 0.6;
    slot.mesh.visible = true;
    slot.mesh.quaternion.copy(cam.quaternion);
    slot.mesh.rotateZ(a);
    slot.mesh.scale.set(15 + r() * 9, 0.34, 1);
  }

  private update = (dt: number) => {
    if (this.active) {
      this.next -= dt;
      if (this.next <= 0) {
        this.spawn();
        this.next = this.burst-- > 0 ? 0.35 + this.rnd() * 0.75 : 11 + this.rnd() * 9;
      }
    }
    for (const p of this.pool) {
      if (p.t >= 1) continue;
      p.t += dt / p.dur;
      if (p.t >= 1) { p.mesh.visible = false; continue; }
      const u = p.t * (2 - p.t);
      p.mesh.position.copy(p.from).addScaledVector(p.dir, u * 34);
      p.mesh.material.uniforms.uA!.value = Math.sin(Math.min(1, p.t * 1.15) * Math.PI);
    }
  };
}
