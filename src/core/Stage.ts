import { gsap } from 'gsap';
import {
  FogExp2, HalfFloatType, PCFShadowMap, PerspectiveCamera, Scene, type Object3D, ShaderMaterial,
  Vector2, WebGLRenderer, WebGLRenderTarget, NoToneMapping,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { U } from './shared';

/** Pass cuối: motion blur có hướng, tone mapping giữ đúng màu giấy, vignette, hạt phim. */
const FINAL_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: U.uTime,
    uBlur: { value: new Vector2() },
    uFocus: { value: new Vector2(0.5, 0.5) },
    uRadial: { value: 0 },
    uVignette: { value: 0.5 },
    uVeil: { value: 1 },
    uAspect: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uRadial, uVignette, uVeil, uAspect;
    uniform vec2 uBlur, uFocus;
    varying vec2 vUv;

    float hash(vec2 p) {
      p = fract(p * vec2(443.897, 441.423));
      p += dot(p, p.yx + 19.19);
      return fract((p.x + p.y) * p.x);
    }
    // Dựa trên Khronos PBR Neutral: giữ nguyên màu gốc, chỉ nén vùng cháy sáng.
    // Bỏ bước trừ nền của bản gốc vì nó làm vùng tối của cảnh đêm gắt màu.
    vec3 neutral(vec3 c) {
      float peak = max(c.r, max(c.g, c.b));
      if (peak < 0.76) return c;
      float d = 0.24;
      float np = 1.0 - d * d / (peak + d - 0.76);
      c *= np / peak;
      float g = 1.0 - 1.0 / (0.15 * (peak - np) + 1.0);
      return mix(c, vec3(np), g);
    }
    void main() {
      vec2 q = (vUv - uFocus) * vec2(uAspect, 1.0);
      vec2 dir = uBlur * exp(-dot(q, q) * 9.0) + (vUv - uFocus) * uRadial;
      vec3 col;
      if (dot(dir, dir) > 1e-7) {
        float j = hash(vUv * 917.0) - 0.5;
        col = vec3(0.0);
        for (int i = 0; i < 9; i++) {
          col += texture2D(tDiffuse, vUv + dir * ((float(i) + j) / 8.0 - 0.5)).rgb;
        }
        col /= 9.0;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }
      vec2 v = vUv - 0.5;
      col *= 1.0 - uVignette * smoothstep(0.12, 0.85, dot(v, v) * 1.9);
      col = neutral(max(col, 0.0)) * uVeil;
      col = mix(col * 12.92, 1.055 * pow(max(col, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
      // Đường cong chữ S nhẹ: vùng tối sâu hơn, vùng sáng giữ nguyên.
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.42);
      col = max(mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, 1.1), 0.0);
      col += (hash(vUv * 611.0 + fract(uTime) * 7.0) - 0.5) * 0.022;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/** Mỗi nấc hạ độ phân giải, và mức thấp nhất còn đủ nét. */
const STEP = 0.85;
const MIN_SCALE = 0.7;

export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(32, 1, 0.1, 260);
  readonly renderer: WebGLRenderer;
  readonly final: ShaderMaterial;
  /** Thiết bị cảm ứng nhỏ: dùng ít hình khối và hạt hơn. */
  readonly lite: boolean;
  width = 1;
  height = 1;

  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private updaters = new Set<(dt: number, t: number) => void>();
  private resizers = new Set<() => void>();
  private scale = 1;
  private applied = 1;
  private keepSharp = false;
  private samples: number[] = [];
  private sampled = 0;
  private before = 0;
  private hold = 0;
  private smooth = 0;
  private running = false;
  private tick = (_t: number, deltaMs: number) => this.frame(deltaMs);

  constructor(readonly canvas: HTMLCanvasElement) {
    this.lite = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 560;
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setClearColor(0x06120f, 1);

    this.scene.fog = new FogExp2(U.uFogColor.value, U.uFogDensity.value);

    const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new Vector2(4, 4), 0.42, 0.55, 1.0);
    this.composer.addPass(this.bloom);
    const pass = new ShaderPass(FINAL_SHADER);
    this.final = pass.material;
    // ShaderPass clone uniforms, nên cần nối lại uniform thời gian dùng chung.
    this.final.uniforms.uTime = U.uTime;
    this.composer.addPass(pass);

    this.resize();
    addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  onUpdate(fn: (dt: number, t: number) => void) { this.updaters.add(fn); return () => this.updaters.delete(fn); }
  onResize(fn: () => void) { this.resizers.add(fn); return () => this.resizers.delete(fn); }

  /** Yêu cầu vẽ lại shadow map ở khung hình kế tiếp. */
  refreshShadows() { this.renderer.shadowMap.needsUpdate = true; }

  /** Vẽ một khung với mọi vật thể đang ẩn, để shader và texture sẵn sàng trước khi hạ màn. */
  warmUp() {
    const hidden: Object3D[] = [];
    this.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    this.refreshShadows();
    this.composer.render(0);
    hidden.forEach((o) => { o.visible = false; });
  }

  start() {
    if (this.running) return;
    this.running = true;
    gsap.ticker.add(this.tick);
  }

  stop() {
    this.running = false;
    gsap.ticker.remove(this.tick);
  }

  private onVisibility = () => {
    if (document.hidden) this.stop();
    else { this.restartMeter(); this.start(); }
  };

  resize = () => {
    this.width = Math.max(1, innerWidth);
    this.height = Math.max(1, innerHeight);
    this.applySize();
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.final.uniforms.uAspect!.value = this.camera.aspect;
    this.resizers.forEach((fn) => fn());
  };

  private applySize() {
    // Giới hạn tổng số pixel phải tô: máy cảm ứng ~2.2 triệu, máy bàn ~4 triệu.
    const budget = this.lite ? 2.2e6 : 4e6;
    const fit = Math.sqrt(budget / (this.width * this.height));
    this.applied = this.keepSharp ? 1 : this.scale;
    const dpr = Math.min(devicePixelRatio || 1, 2, Math.max(1, fit)) * this.applied;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(this.width, this.height);
    // Bloom là hiệu ứng mờ, tính ở nửa độ phân giải là đủ.
    this.bloom.setSize(this.width * dpr * 0.5, this.height * dpr * 0.5);
  }

  get pixelRatio() { return this.renderer.getPixelRatio(); }

  /** Độ nét đầy đủ của màn hình này, không tính phần tự hạ. Dùng để vẽ chữ. */
  get fullRatio() { return this.pixelRatio / this.applied; }

  /** Lúc đọc thư luôn vẽ đủ nét: chữ phải rõ, và cảnh khi đó đứng yên. */
  set crisp(on: boolean) {
    if (on === this.keepSharp) return;
    this.keepSharp = on;
    this.restartMeter();
    if (this.scale < 1) this.applySize();
  }

  private restartMeter() { this.samples.length = 0; this.sampled = 0; }

  private setScale(scale: number) {
    this.scale = scale;
    this.applySize();
    this.restartMeter();
  }

  /**
   * Tự chỉnh độ phân giải theo nhịp khung hình, đo từng giây một.
   * Hạ mà không mượt hơn nghĩa là trình duyệt đang tự giới hạn (tiết kiệm pin, tab nền): trả lại độ nét.
   * Máy mượt trở lại thì tăng dần lên.
   */
  private adapt(deltaMs: number) {
    if (this.keepSharp || deltaMs > 250) return;
    this.samples.push(deltaMs);
    this.sampled += deltaMs;
    if (this.sampled < 1000) return;
    const median = this.samples.sort((a, b) => a - b)[this.samples.length >> 1]!;
    this.restartMeter();
    if (this.hold > 0) this.hold--;

    if (this.before > 0) {
      const helped = median < this.before * 0.9;
      this.before = 0;
      if (!helped) {
        this.hold = 20;
        this.setScale(Math.min(1, this.scale / STEP));
        return;
      }
    }
    if (median > 26) {
      this.smooth = 0;
      if (this.hold > 0 || this.scale * STEP < MIN_SCALE) return;
      this.before = median;
      this.setScale(this.scale * STEP);
    } else if (this.scale < 1 && median < 14 && ++this.smooth >= 4) {
      this.smooth = 0;
      this.setScale(Math.min(1, this.scale / STEP));
    }
  }

  private frame(deltaMs: number) {
    const dt = Math.min(deltaMs / 1000, 0.05);
    U.uTime.value += dt;
    this.adapt(deltaMs);
    this.updaters.forEach((fn) => fn(dt, U.uTime.value));
    (this.scene.fog as FogExp2).density = U.uFogDensity.value;
    U.uPx.value = (this.height * this.pixelRatio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.composer.render(dt);
  }
}
