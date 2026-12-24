import { Vector3 } from 'three';
import { clamp } from './shared';
import type { Stage } from './Stage';

/**
 * Camera rig. Director tween `pos`, `look`, `shift`; rig cộng thêm nhịp thở rất nhẹ,
 * parallax theo con trỏ và góc xoay do người dùng kéo. Mọi thứ đi qua một bộ làm mượt.
 */
export class Rig {
  readonly pos = new Vector3(0, 4.4, 30);
  readonly look = new Vector3(0, 4.4, 24);
  /** Dời khung hình theo tỉ lệ màn hình, để chừa chỗ cho chữ. */
  readonly shift = { x: 0, y: 0 };
  /** Biên độ parallax (radian) và biên độ thở. */
  readonly feel = { parallax: 0.03, sway: 0.01 };
  /** Giới hạn góc kéo xoay; 0 là khoá. */
  readonly drag = { limit: 0 };
  calm = false;

  private pointer = { x: 0, y: 0 };
  private smooth = { x: 0, y: 0 };
  private orbit = { az: 0, el: 0, tAz: 0, tEl: 0 };
  private rel = new Vector3();
  private down: { x: number; y: number; az: number; el: number } | null = null;
  /** True khi cử chỉ hiện tại là kéo, để hotspot bỏ qua cú click kết thúc kéo. */
  dragged = false;

  constructor(private stage: Stage, surface: HTMLElement) {
    surface.addEventListener('pointermove', this.onMove);
    surface.addEventListener('pointerdown', this.onDown);
    addEventListener('pointerup', this.onUp);
    addEventListener('pointercancel', this.onUp);
    stage.onUpdate(this.update);
  }

  private onMove = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') {
      this.pointer.x = (e.clientX / innerWidth) * 2 - 1;
      this.pointer.y = (e.clientY / innerHeight) * 2 - 1;
    }
    if (!this.down || !this.drag.limit) return;
    const dx = e.clientX - this.down.x;
    const dy = e.clientY - this.down.y;
    if (Math.hypot(dx, dy) > 9) this.dragged = true;
    this.orbit.tAz = clamp(this.down.az - (dx / innerWidth) * 1.6, -this.drag.limit, this.drag.limit);
    this.orbit.tEl = clamp(this.down.el + (dy / innerHeight) * 0.5, -0.07, 0.24);
  };

  private onDown = (e: PointerEvent) => {
    this.dragged = false;
    this.down = { x: e.clientX, y: e.clientY, az: this.orbit.tAz, el: this.orbit.tEl };
  };

  private onUp = () => { this.down = null; };

  resetOrbit() { this.orbit.tAz = 0; this.orbit.tEl = 0; }

  private update = (dt: number, t: number) => {
    const k = 1 - Math.exp(-dt * 2.6);
    this.smooth.x += (this.pointer.x - this.smooth.x) * k;
    this.smooth.y += (this.pointer.y - this.smooth.y) * k;
    const o = this.orbit;
    const ko = 1 - Math.exp(-dt * 5);
    o.az += (o.tAz - o.az) * ko;
    o.el += (o.tEl - o.el) * ko;

    const amt = this.calm ? 0 : 1;
    const az = o.az + amt * (this.smooth.x * this.feel.parallax + Math.sin(t * 0.17) * this.feel.sway);
    const el = o.el + amt * (this.smooth.y * this.feel.parallax * 0.45 + Math.sin(t * 0.13 + 1) * this.feel.sway * 0.35);

    const { camera } = this.stage;
    this.rel.subVectors(this.pos, this.look);
    const flat = Math.hypot(this.rel.x, this.rel.z);
    const r = this.rel.length();
    const az0 = Math.atan2(this.rel.x, this.rel.z) + az;
    const el0 = Math.atan2(this.rel.y, flat) + el;
    camera.position.set(
      this.look.x + Math.sin(az0) * Math.cos(el0) * r,
      Math.max(0.6, this.look.y + Math.sin(el0) * r),
      this.look.z + Math.cos(az0) * Math.cos(el0) * r,
    );
    camera.lookAt(this.look);
    const { width: w, height: h } = this.stage;
    camera.setViewOffset(w, h, -this.shift.x * w, this.shift.y * h, w, h);
  };
}
