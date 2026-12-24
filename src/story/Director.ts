import { gsap } from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { CatmullRomCurve3, Vector2, Vector3 } from 'three';
import { BELL_WISHES, GIFTS, LINES } from '../content';
import type { Sound } from '../core/audio';
import type { Rig } from '../core/Rig';
import type { Stage } from '../core/Stage';
import { U, clamp, lerp, smoothstep } from '../core/shared';
import type { Ui } from '../ui/Ui';
import { ENV_H, ENV_W } from '../world/Envelope';
import type { Gift } from '../world/Gifts';
import { PAPER_W } from '../world/Letter';
import { STAR_SCALE, STAR_Y } from '../world/Tree';
import type { World } from '../world/World';

gsap.registerPlugin(CustomEase);
// Ngôn ngữ chuyển động: đáp xuống, thở, cất lên.
const SETTLE = CustomEase.create('settle', 'M0,0 C0.32,0.42 0.5,1 1,1');
const BREATHE = CustomEase.create('breathe', 'M0,0 C0.5,0 0.18,1 1,1');
const LIFT = CustomEase.create('lift', 'M0,0 C0.55,0 0.35,1 1,1');

export type Phase = 'idle' | 'arrival' | 'sealed' | 'opening' | 'reading' | 'folding' | 'flight' | 'wonderland' | 'rewind';

const HOME = new Vector3(0, 4.4, 30);
const FOG = { letter: 0.056, tree: 0.0135 };

/**
 * Đạo diễn: máy trạng thái tuyến tính, mỗi phase có đúng một timeline chính.
 * Mọi thao tác của người dùng đều kiểm tra phase, nên click dồn dập không làm lệch cảnh.
 */
const FIRST_TOUCH = ['pointerup', 'click', 'keydown'] as const;

export class Director {
  phase: Phase = 'idle';
  private tl: gsap.core.Timeline | null = null;
  /** Hiệu ứng phụ trong khu rừng (mở quà, thắp lại đèn...). Bị dọn sạch khi xem lại. */
  private side = new Set<gsap.core.Timeline>();
  private opened = 0;
  private finale = false;
  private starBusy = false;
  private bellCount = 0;
  private scroll = { target: 0, now: 0, max: 0, startY: 0, startT: 0, active: false };
  private shadowUntil = 0;
  private nudgeAt = 0;
  private envZ = 0;
  private lastEnv = new Vector2();
  /** Mặc định đủ chuyển động trên mọi máy; người xem giảm bằng nút trên trang. */
  calm = false;
  /** Nhạc bật sẵn, nhưng trình duyệt chỉ cho phát từ thao tác đầu tiên của người xem. */
  private musicOn = true;

  constructor(private stage: Stage, private rig: Rig, private world: World, private ui: Ui, private sound: Sound) {
    world.letter.compose(this.paperRoom, this.readingArea().height, stage.fullRatio);
    stage.onUpdate(this.update);
    stage.onResize(this.onResize);
    ui.music.addEventListener('click', () => {
      this.musicOn = !this.musicOn;
      this.applyMusic();
    });
    for (const type of FIRST_TOUCH) addEventListener(type, this.onFirstTouch, true);
    ui.motion.addEventListener('click', () => { this.calm = !this.calm; this.applyCalm(); });
    ui.restart.addEventListener('click', () => this.rewind());
    ui.again.addEventListener('click', () => this.rewind());
    ui.onTagHidden = () => this.frameTree(1.2);
    const app = document.getElementById('app')!;
    app.addEventListener('wheel', this.onWheel, { passive: true });
    app.addEventListener('pointerdown', this.onPointerDown);
    app.addEventListener('pointermove', this.onPointerMove);
    addEventListener('pointerup', this.onPointerUp);
    addEventListener('keydown', this.onKey);
    this.applyCalm();
  }

  private applyMusic() {
    this.stopWaiting();
    this.musicOn = this.sound.setMusic(this.musicOn);
    this.ui.music.setAttribute('aria-pressed', String(this.musicOn));
    this.ui.music.textContent = this.musicOn ? 'Tắt nhạc' : 'Bật nhạc';
  }

  private onFirstTouch = (e: Event) => {
    // Bấm thẳng vào nút nhạc nghĩa là muốn tắt: để nút tự xử lý.
    if (e.target instanceof Node && this.ui.music.contains(e.target)) return;
    // Có thao tác (như phím Escape) trình duyệt không tính là cho phép phát tiếng.
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    this.applyMusic();
  };

  private stopWaiting() {
    for (const type of FIRST_TOUCH) removeEventListener(type, this.onFirstTouch, true);
  }

  private applyCalm() {
    this.rig.calm = this.calm;
    this.ui.motion.setAttribute('aria-pressed', String(this.calm));
    this.ui.motion.textContent = this.calm ? 'Đủ chuyển động' : 'Giảm chuyển động';
  }

  private get portrait() { return this.stage.width / this.stage.height < 0.9; }

  /** Số đơn vị thế giới từ camera để một vật rộng `world` hiện ra đúng `px` pixel. */
  private distanceFor(world: number, px: number) {
    const t = Math.tan((this.stage.camera.fov * Math.PI) / 360);
    return (world * this.stage.height) / (2 * t * px);
  }

  private timeline(phase: Phase) {
    this.tl?.kill();
    this.phase = phase;
    document.getElementById('app')!.dataset.phase = phase;
    this.stage.crisp = phase === 'opening' || phase === 'reading';
    this.tl = gsap.timeline();
    return this.tl;
  }

  /** Theo dõi timeline phụ để dọn khi xem lại. Chỉ dùng cho timeline: hàm này chiếm onComplete. */
  private track(a: gsap.core.Timeline): gsap.core.Timeline {
    this.side.add(a);
    a.eventCallback('onComplete', () => { this.side.delete(a); });
    return a;
  }

  // ================= SCENE 01: lá thư bay đến =================

  begin() {
    const { world, rig, ui, stage } = this;
    this.side.forEach((a) => a.kill());
    this.side.clear();
    gsap.killTweensOf([rig.pos, rig.look, rig.shift, U.uLit, U.uWave, U.uForest, U.uFrost, U.uStarPower, U.uFogDensity, stage.final.uniforms.uVeil!, world.snow, world.snow.amount]);
    ui.reset();
    world.reset();
    this.opened = this.bellCount = 0;
    this.finale = this.starBusy = false;
    this.scroll.target = this.scroll.now = this.scroll.max = 0;
    U.uLit.value = U.uForest.value = U.uStarPower.value = 0;
    U.uWave.value = -1;
    U.uFrost.value = 0.35;
    U.uFogDensity.value = FOG.letter;
    stage.scene.environmentIntensity = 0.55;
    world.starLight.intensity = world.treeLight.intensity = 0;
    stage.final.uniforms.uVignette!.value = 0.62;
    rig.drag.limit = 0;
    rig.resetOrbit();
    rig.feel.parallax = 0.03;
    rig.feel.sway = 0.01;
    rig.pos.copy(HOME);
    rig.shift.x = rig.shift.y = 0;

    this.envZ = this.envelopeZ();
    rig.look.set(0, HOME.y, this.envZ);
    world.lightLetter(this.envZ, HOME.y, HOME.z);
    world.key.intensity = world.keyFor(this.envZ, HOME.y, 2.9);
    world.float.amount = 0;
    this.arrive();
  }

  private envelopeZ() {
    const { width: w, height: h } = this.stage;
    return HOME.z - this.distanceFor(ENV_W, Math.min(w * 0.82, h * (h < 520 ? 0.64 : 0.74), 640));
  }

  private arrive() {
    const { world, ui, stage } = this;
    const env = world.envelope;
    const y = HOME.y + 0.08;
    const tl = this.timeline('arrival');
    env.visible = true;
    world.letter.visible = false;

    if (this.calm) {
      env.position.set(0, y, this.envZ);
      env.rotation.set(0, 0, 0);
      tl.fromTo(stage.final.uniforms.uVeil!, { value: 0 }, { value: 1, duration: 1.2, ease: 'power1.out' });
      tl.add(() => this.sealed());
      return;
    }

    const path = new CatmullRomCurve3([
      new Vector3(15, 14.5, -34),
      new Vector3(-6.5, 11.2, -10),
      new Vector3(4.6, 6.6, 8),
      new Vector3(lerp(-1.9, -1.1, this.portrait ? 1 : 0), y - 0.35, this.envZ - 3.4),
      new Vector3(0, y, this.envZ),
    ], false, 'centripetal');
    const f = { u: 0 };
    const p = new Vector3(), ahead = new Vector3();
    const fly = () => {
      const u = f.u;
      path.getPoint(u, p);
      path.getPoint(Math.min(1, u + 0.03), ahead);
      env.position.copy(p);
      const loose = Math.pow(1 - u, 1.15);
      const bank = clamp((ahead.x - p.x) * -0.32, -0.7, 0.7);
      // Mặt địa chỉ quay về phía người xem khi tới gần; trước đó nó chao như một chiếc lá.
      env.rotation.set(
        Math.sin(u * 15) * 0.55 * loose + loose * 0.35,
        Math.PI + Math.sin(u * 9.5 + 0.5) * 1.15 * loose,
        bank * Math.min(1, loose * 1.8) + Math.sin(u * 12) * 0.2 * loose,
      );
    };
    fly();
    tl.fromTo(stage.final.uniforms.uVeil!, { value: 0 }, { value: 1, duration: 2.2, ease: 'power1.out' }, 0)
      .to(f, { u: 1, duration: 7.4, ease: SETTLE, onUpdate: fly }, 0.5)
      // Lơ lửng một nhịp để đọc địa chỉ, rồi xoay lưng lộ dấu sáp.
      .to(world.float, { amount: 1, duration: 1.4, ease: 'sine.inOut' }, 6.4)
      .to(env.rotation, { y: 0, duration: 2.3, ease: BREATHE }, 9.1)
      .to(env.position, { z: this.envZ + 0.35, duration: 1.15, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 9.1)
      .fromTo(env.rotation, { z: 0 }, { z: 0.045, duration: 1.15, ease: 'sine.inOut', yoyo: true, repeat: 1, immediateRender: false }, 9.1)
      .add(() => this.sealed(), 11.0);
    ui.setSkip(() => { if (this.phase === 'arrival') this.jump(); });
  }

  /** Tua phase hiện tại đến cuối; các callback chuyển phase vẫn chạy đúng thứ tự. */
  private jump() {
    const tl = this.tl;
    if (tl) tl.totalTime(tl.duration(), false);
  }

  private sealed() {
    if (this.phase !== 'arrival') return;
    const { world, ui } = this;
    const env = world.envelope;
    const tl = this.timeline('sealed');
    // Tua nhanh vẫn phải đưa phong bì về đúng tư thế.
    tl.to(env.position, { x: 0, y: HOME.y + 0.08, z: this.envZ, duration: 0.4, ease: 'sine.out' }, 0)
      .to(env.rotation, { x: 0, y: 0, z: 0, duration: 0.4, ease: 'sine.out' }, 0)
      .to(world.float, { amount: this.calm ? 0 : 1, duration: 1 }, 0);
    ui.setSkip(null);
    ui.say(LINES.surprise);
    ui.setPrimary(LINES.open, () => this.open());
    const b = ui.addSpot(LINES.open, () => env.getWorldPosition(new Vector3()), ENV_H * 0.62, 120, () => this.open());
    b.tabIndex = -1; // nút chữ bên dưới đã đủ cho bàn phím
    b.setAttribute('aria-hidden', 'true');
    b.firstElementChild!.remove();
  }

  // ================= SCENE 02: mở thư =================

  /** Bề ngang dành cho tờ thư. Điện thoại nằm ngang chừa hai bên cho nút bấm. */
  private get paperRoom() {
    const { width: w, height: h } = this.stage;
    return h < 520 && w > h ? Math.min(w - 290, 620) : w;
  }

  private readingArea() {
    const { height: h } = this.stage;
    const top = h < 520 ? 12 : this.portrait ? 58 : 34;
    const bottom = h < 520 ? 12 : 82;
    return { top, bottom, height: h - top - bottom };
  }

  /** Vị trí đọc: tờ giấy hiện đúng kích thước CSS đã dàn trang. */
  private readingPose() {
    const { sheet } = this.world.letter;
    const area = this.readingArea();
    const unit = PAPER_W / sheet.w; // đơn vị thế giới trên mỗi pixel
    const z = HOME.z - this.distanceFor(PAPER_W, sheet.w);
    this.scroll.max = Math.max(0, sheet.h - area.height);
    const centre = this.stage.height / 2;
    const y = this.scroll.max > 0
      ? HOME.y + (centre - (area.top + sheet.h / 2)) * unit
      : HOME.y + (centre - (area.top + area.height / 2)) * unit;
    return { y, z, unit };
  }

  open() {
    if (this.phase !== 'sealed') return;
    const { world, ui, rig, stage } = this;
    const env = world.envelope, letter = world.letter, fold = letter.fold;
    const tl = this.timeline('opening');
    ui.hide(ui.caption, 0.35);
    ui.setPrimary(null);
    ui.clearSpots();

    letter.compose(this.paperRoom, this.readingArea().height, stage.fullRatio);
    letter.reset();
    const quarter = letter.paperH / 4;
    const slot = HOME.y + 0.08 + ENV_H / 2 - quarter / 2 - 0.16;
    letter.position.set(0, slot, this.envZ - 0.006);
    letter.rotation.set(0, 0, 0);
    letter.scale.setScalar(1);
    letter.visible = true;
    const pose = this.readingPose();
    const k = this.calm ? 0.55 : 1;

    tl.to(world.float, { amount: 0, duration: 0.35 * k, ease: 'sine.out' }, 0)
      .to([env.rotation], { x: 0, y: 0, z: 0, duration: 0.35 * k }, 0)
      .to(env.position, { x: 0, y: HOME.y + 0.08, z: this.envZ, duration: 0.35 * k }, 0)
      // Ngón tay ấn lên dấu sáp, sáp bật ra, nắp lật theo.
      .to(env.seal.scale, { x: 0.95, y: 0.95, z: 0.72, duration: 0.16, ease: 'power2.in' }, 0.12 * k)
      .to(env.seal.scale, { x: 1, y: 1, z: 1, duration: 0.4, ease: 'back.out(3)' }, 0.3 * k)
      .to(env, { open: 1, duration: 1.75 * k, ease: 'power2.inOut' }, 0.34 * k)
      .to(env.rotation, { x: 0.1, duration: 0.8 * k, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 0.34 * k)
      .to(world.key, { intensity: world.keyFor(pose.z, pose.y, 3.05), duration: 2.4 * k }, 3 * k)
      // Tờ thư gấp tư trượt lên, mặt lưng ánh vàng.
      .to(letter.position, { y: HOME.y - 0.52 + ENV_H / 2 + quarter / 2 + 0.05, duration: 1.7 * k, ease: 'power2.inOut' }, 1.55 * k)
      .to(env.position, { y: HOME.y - 0.52, duration: 1.7 * k, ease: 'power2.inOut' }, 1.55 * k)
      .to(env.position, { y: HOME.y - 6, z: this.envZ - 1.2, duration: 1.7 * k, ease: 'power2.in' }, 3.1 * k)
      .to(env.rotation, { x: -0.55, z: 0.2, duration: 1.7 * k, ease: 'power2.in' }, 3.1 * k)
      .to(letter.position, { y: pose.y, z: pose.z, duration: 1.9 * k, ease: BREATHE }, 3.15 * k)
      .to(rig.look, { z: pose.z, duration: 1.9 * k, ease: BREATHE }, 3.15 * k)
      .to(letter.rotation, { x: -0.2, y: -0.16, duration: 0.9 * k, ease: 'sine.inOut' }, 3.15 * k)
      // Mở từng nếp.
      .to(fold, { b: 0, duration: 1.15 * k, ease: 'power2.inOut' }, 3.6 * k)
      .to(fold, { a: 0, duration: 1.35 * k, ease: 'power2.inOut' }, 4.6 * k)
      .to(letter.rotation, { x: 0, y: 0, duration: 1.3 * k, ease: 'sine.inOut' }, 4.85 * k)
      .to(stage.final.uniforms.uVignette!, { value: 0.8, duration: 2 }, 3.6 * k)
      .add(() => { env.visible = false; }, 4.85 * k)
      .add(() => this.read(), 6.1 * k);
    this.shadowUntil = Infinity;
  }

  private read() {
    if (this.phase !== 'opening') return;
    const { world, ui } = this;
    const { letter } = world;
    const tl = this.timeline('reading');
    this.shadowUntil = U.uTime.value + 0.3;
    world.showTree(true);
    ui.letterText.hidden = false;
    ui.letterText.focus({ preventScroll: true });
    const total = letter.sheet.duration;
    if (this.calm) letter.reveal.value = total + 2;
    else tl.fromTo(letter.reveal, { value: 0 }, { value: total + 1.4, duration: total + 1.4, ease: 'none' });
    tl.add(() => {
      ui.setSkip(null);
      ui.setPrimary(LINES.fold, () => this.foldLetter());
    }, this.calm ? 0.4 : total);
    if (!this.calm) {
      ui.setPrimary(LINES.finishWriting, () => {
        if (this.phase !== 'reading' || tl.time() >= total) return;
        ui.setPrimary(null);
        gsap.to(tl, { time: tl.duration(), duration: 0.9, ease: 'power1.inOut' });
      });
    }
  }

  // ================= SCENE 03: lá thư hoá ngôi sao =================

  private foldLetter() {
    if (this.phase !== 'reading') return;
    const { world, ui, rig, stage } = this;
    const { letter } = world;
    const fold = letter.fold;
    const tl = this.timeline('folding');
    ui.setPrimary(null);
    ui.letterText.hidden = true;
    letter.reveal.value = 999;
    this.shadowUntil = Infinity;
    const y = HOME.y;
    const zRoll = HOME.z - (this.portrait ? 4.6 : 3.7);
    const zStar = HOME.z - (this.portrait ? 3.1 : 2.25);
    const k = this.calm ? 0.6 : 1;

    tl.to(letter.position, { x: 0, y, duration: 1.5 * k, ease: BREATHE }, 0)
      .to(this.scroll, { now: 0, target: 0, duration: 1.2 * k, ease: BREATHE }, 0)
      .to(letter.rotation, { x: -0.42, y: 0.22, duration: 1.3 * k, ease: 'sine.inOut' }, 0)
      .to(stage.final.uniforms.uVignette!, { value: 0.62, duration: 2 }, 0)
      // Gấp đôi, gấp tư, gấp tám.
      .to(fold, { a: 1, duration: 1.35 * k, ease: 'power2.inOut' }, 0.35 * k)
      .to(fold, { b: 1, duration: 1.1 * k, ease: 'power2.inOut' }, 1.75 * k)
      .to(letter.position, { z: zRoll, duration: 2.6 * k, ease: 'sine.inOut' }, 1.75 * k)
      .to(rig.look, { y, z: zRoll, duration: 2.6 * k, ease: 'sine.inOut' }, 1.75 * k)
      .to(fold, { c: 1, duration: 0.95 * k, ease: 'power2.inOut' }, 2.9 * k)
      // Dải giấy cuộn hai vòng quanh chính nó.
      .to(letter.rotation, { x: 0.62, y: 0, duration: 1.5 * k, ease: 'sine.inOut' }, 3.55 * k)
      .to(fold, { roll: 1, duration: 1.95 * k, ease: 'power2.inOut' }, 3.95 * k)
      .to(letter.position, { z: zStar, duration: 2.1 * k, ease: 'sine.inOut' }, 4.7 * k)
      .to(rig.look, { z: zStar, duration: 2.1 * k, ease: 'sine.inOut' }, 4.7 * k)
      // Mép khép lại, năm cánh phồng lên, giấy bắt đầu giữ ánh sáng.
      .to(letter.rotation, { x: Math.PI / 2, duration: 1.7 * k, ease: BREATHE }, 5.55 * k)
      .to(fold, { star: 1, duration: 1.35 * k, ease: 'power3.inOut' }, 5.85 * k)
      .to(letter.glow, { emissiveIntensity: 0.8, duration: 1.4 * k, ease: 'power2.in' }, 6.1 * k)
      .to(world.key, { intensity: world.keyFor(zStar, y, 1.6), duration: 1.6 * k }, 6 * k)
      .to(world.starLight, { intensity: 1.2, duration: 1.4 * k }, 6.2 * k)
      .add(() => this.becomeStar(), 7.22 * k)
      .add(() => this.fly(), 7.75 * k);
  }

  /** Tờ giấy đã khép kín và có cùng hình khối với ngôi sao, nên đổi vật thể mà mắt không nhận ra. */
  private becomeStar() {
    const { letter, tree } = this.world;
    tree.star.position.copy(letter.position);
    tree.star.rotation.set(0, 0, 0);
    tree.star.scale.setScalar(1);
    tree.star.material.emissiveIntensity = letter.glow.emissiveIntensity;
    tree.star.visible = true;
    letter.visible = false;
  }

  private fly() {
    if (this.phase !== 'folding') return;
    const { world, ui, rig, stage } = this;
    const { star } = world.tree;
    const tl = this.timeline('flight');
    this.becomeStar();
    world.lightTree();
    world.key.intensity = 0;
    this.shadowUntil = U.uTime.value + 0.2;
    U.uStarPos.value.copy(star.position);

    const shot = this.treeShot();
    const topY = STAR_Y;

    if (this.calm) {
      const veil = stage.final.uniforms.uVeil!;
      tl.to(star.material, { emissiveIntensity: 1.1, duration: 0.8 })
        .add(() => ui.sayVerse(LINES.flight), 0.2)
        .to(veil, { value: 0, duration: 0.7, ease: 'power1.in' }, 3.4)
        .add(() => {
          ui.hide(ui.verse, 0.3);
          star.position.set(0, topY, 0);
          star.scale.setScalar(STAR_SCALE);
          rig.pos.copy(shot.pos);
          rig.look.copy(shot.look);
          Object.assign(rig.shift, shot.shift);
          U.uFogDensity.value = FOG.tree;
          this.tuneTree(1);
        }, 4.1)
        .to(veil, { value: 1, duration: 0.9, ease: 'power1.out' }, 4.3)
        .to(U.uLit, { value: 1, duration: 2.4, ease: 'none' }, 5)
        .add(() => this.arriveWonderland(), 7.4);
      return;
    }

    const from = star.position.clone();
    const starPath = new CatmullRomCurve3([
      from, new Vector3(0.5, 5.1, from.z - 3.4), new Vector3(3, 8.6, 17), new Vector3(1.2, 12.4, 7),
      new Vector3(-1, 10.9, 1), new Vector3(0, topY + 0.85, 0), new Vector3(0, topY, 0),
    ], false, 'centripetal');
    const camPath = new CatmullRomCurve3([
      HOME.clone(), new Vector3(-0.6, 4.9, 26.5), new Vector3(-2.6, 7.4, 20), new Vector3(-1.9, 10, 11.5), new Vector3(0.5, 9.15, this.portrait ? 6.4 : 5),
    ], false, 'centripetal');
    const s = { star: 0, cam: 0, size: 0, spin: 0 };
    const lookFrom = rig.look.clone();
    const move = () => {
      starPath.getPoint(s.star, star.position);
      star.scale.setScalar(lerp(1, STAR_SCALE, s.size));
      star.rotation.y = s.spin;
      star.rotation.z = Math.sin(s.star * Math.PI) * 0.35;
      camPath.getPoint(s.cam, rig.pos);
      rig.look.lerpVectors(lookFrom, star.position, smoothstep(0, 0.12, s.star));
    };
    tl.to(star.material, { emissiveIntensity: 1.35, duration: 1.4, ease: 'sine.inOut' }, 0)
      .to(world.starLight, { intensity: 6, duration: 3, ease: 'sine.in' }, 0.2)
      .to(U.uStarPower, { value: 0.7, duration: 3 }, 0.6)
      // Lấy đà xuống một chút rồi cất cánh.
      .to(s, { star: 1, duration: 8.2, ease: LIFT, onUpdate: move }, 0.55)
      .to(s, { cam: 1, duration: 8.1, ease: LIFT }, 0.85)
      .to(s, { spin: Math.PI * 6, duration: 8.2, ease: 'power2.inOut' }, 0.55)
      .to(s, { size: 1, duration: 5, ease: 'sine.inOut' }, 2.6)
      .to(stage.final.uniforms.uRadial!, { value: 0.02, duration: 1.8, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 2.2)
      .to(U.uFogDensity, { value: 0.026, duration: 6 }, 1.6)
      .add(() => ui.sayVerse(LINES.flight), 1.5)
      .add(() => ui.hide(ui.verse, 1.1), 6.3)
      // Sao chạm ngọn cây: một nhịp lặng trước khi có ánh sáng.
      .to(U.uStarPower, { value: 1.6, duration: 0.5, ease: 'power2.out' }, 8.5)
      .to(star.material, { emissiveIntensity: 2.2, duration: 0.45, ease: 'power2.out' }, 8.5)
      .to(star.material, { emissiveIntensity: 1.35, duration: 1.4, ease: 'sine.inOut' }, 9)
      .to(U.uStarPower, { value: 0.9, duration: 1.6, ease: 'sine.inOut' }, 9)
      // Đèn chảy từ ngọn xuống, camera lùi ra theo.
      .to(U.uLit, { value: 1, duration: 4.6, ease: 'sine.inOut' }, 9.9)
      .to(rig.pos, { x: shot.pos.x, y: shot.pos.y, z: shot.pos.z, duration: 6, ease: BREATHE }, 9.7)
      .to(rig.look, { x: shot.look.x, y: shot.look.y, z: shot.look.z, duration: 6, ease: BREATHE }, 9.7)
      .to(rig.shift, { ...shot.shift, duration: 5.4, ease: BREATHE }, 10.3)
      .to(U.uFogDensity, { value: FOG.tree, duration: 5 }, 9.9)
      .add(() => this.arriveWonderland(), 14.3);
    const env = { k: 0 };
    tl.to(env, { k: 1, duration: 4.6, ease: 'sine.inOut', onUpdate: () => this.tuneTree(env.k) }, 9.9);
    ui.setSkip(() => { if (this.phase === 'flight') { ui.hide(ui.verse, 0.2); this.jump(); } });
  }

  /** Mức sáng chung của cảnh cây, 0 tối đèn, 1 đã lên đèn. */
  private tuneTree(k: number) {
    const { world, stage } = this;
    stage.scene.environmentIntensity = lerp(0.4, 0.95, k);
    world.treeLight.intensity = 20 * k;
    world.key.intensity = 330 * k;
    world.starLight.intensity = lerp(6, 5, k);
    stage.final.uniforms.uVignette!.value = lerp(0.62, 0.52, k);
  }

  // ================= SCENE 04 và 05: khu rừng =================

  /** Khuôn hình cho cảnh cây, dàn riêng cho màn dọc và ngang. */
  private treeShot() {
    const a = this.stage.width / this.stage.height;
    const t = 2 * Math.tan((this.stage.camera.fov * Math.PI) / 360);
    if (this.portrait) {
      // Chiều ngang quyết định: cây cùng quà phải lọt trọn, mặt tuyết chừa chỗ cho nhãn quà.
      const d = Math.max(8 / (t * a), 16.6 / t);
      return { pos: new Vector3(0, 4.3, d), look: new Vector3(0, 4.15, 0), shift: { x: 0, y: -0.045 } };
    }
    const d = Math.max((this.stage.height < 520 ? 11.6 : 10.7) / t, 8.4 / (t * a * 0.56));
    return { pos: new Vector3(0, 3.5, d), look: new Vector3(0, 4.25, 0), shift: { x: clamp(0.1 + (a - 1) * 0.085, 0.1, 0.17), y: 0 } };
  }

  /** Đưa khung hình về chuẩn, hoặc nhích lên khi nhãn quà đang chiếm phần dưới màn dọc. */
  private frameTree(dur: number, tag = false) {
    if (this.phase !== 'wonderland') return;
    const shot = this.treeShot();
    const back = this.finale ? (this.portrait ? 1.12 : 1.07) : 1;
    const { rig } = this;
    const lift = tag && this.portrait ? 0.105 : 0;
    gsap.to(rig.pos, { x: shot.pos.x, y: shot.pos.y + (this.finale ? 0.5 : 0), z: shot.pos.z * back, duration: dur, ease: BREATHE, overwrite: 'auto' });
    gsap.to(rig.look, { x: shot.look.x, y: shot.look.y, z: shot.look.z, duration: dur, ease: BREATHE, overwrite: 'auto' });
    gsap.to(rig.shift, { x: shot.shift.x, y: shot.shift.y + lift, duration: dur, ease: BREATHE, overwrite: 'auto' });
  }

  private arriveWonderland() {
    if (this.phase !== 'flight') return;
    const { world, ui, rig } = this;
    this.timeline('wonderland');
    // Chốt trạng thái cuối, kể cả khi người dùng bấm bỏ qua.
    this.stage.final.uniforms.uRadial!.value = 0;
    this.stage.final.uniforms.uVeil!.value = 1;
    const { star } = world.tree;
    star.position.set(0, STAR_Y, 0);
    star.rotation.set(0, 0, 0);
    star.scale.setScalar(STAR_SCALE);
    U.uLit.value = 1;
    U.uStarPower.value = 0.9;
    star.material.emissiveIntensity = 1.35;
    this.tuneTree(1);
    gsap.to(U.uFogDensity, { value: FOG.tree, duration: 1.5 });
    this.frameTree(1.6);
    ui.setSkip(null);
    gsap.set(ui.verse, { autoAlpha: 0 });

    rig.drag.limit = 0.62;
    rig.feel.parallax = 0.055;
    rig.feel.sway = 0.02;
    this.shadowUntil = U.uTime.value + 0.5;
    this.nudgeAt = U.uTime.value + 7;
    ui.setTitle(LINES.title, LINES.hint);

    const min = 48;
    ui.addSpot('Ngôi sao', () => star.position, 0.62, 56, () => this.touchStar());
    ui.addSpot('Chuông', () => world.bellAt.clone().add(new Vector3(0, -0.28, 0)), 0.36, 52, () => this.ring());
    for (const gift of world.gifts) {
      const info = GIFTS.find((g) => g.id === gift.kind)!;
      const n = GIFTS.indexOf(info) + 1;
      ui.addSpot(`Hộp quà ${n}`, () => gift.top, 0.62, min, (b) => this.openGift(gift, b));
    }
  }

  private openGift(gift: Gift, button: HTMLButtonElement) {
    if (this.phase !== 'wonderland') return;
    const { ui, sound } = this;
    const info = GIFTS.find((g) => g.id === gift.kind)!;
    this.nudgeAt = U.uTime.value + 12;
    if (gift.opened) {
      sound.chime(GIFTS.indexOf(info));
      ui.showTag(gift.kind, this.opened, button);
      this.frameTree(1.2, true);
      return;
    }
    gift.opened = true;
    this.opened++;
    ui.label(button, info.name);
    sound.chime(GIFTS.indexOf(info));
    gsap.killTweensOf([gift.scale, gift.rotation]);
    gift.rotation.z = 0;
    const k = this.calm ? 0.5 : 1;
    this.track(gsap.timeline())
      .to(gift.scale, { y: 0.9, x: 1.04, z: 1.04, duration: 0.2 * k, ease: 'power2.in' }, 0)
      .to(gift.scale, { y: 1, x: 1, z: 1, duration: 0.7 * k, ease: 'elastic.out(1, 0.5)' }, 0.2 * k)
      .to(gift.state, { open: 1, duration: 1.25 * k, ease: 'back.out(1.25)' }, 0.22 * k)
      .to(gift.state, { glow: 1, duration: 0.6 * k, ease: 'power2.out' }, 0.3 * k)
      .to(gift.state, { glow: 0.16, duration: 2.6, ease: 'sine.inOut' }, 1.3 * k);
    this.shadowUntil = U.uTime.value + 1.8;
    ui.showTag(gift.kind, this.opened, button);
    this.frameTree(1.4, true);
    this.grant(gift);
    if (this.opened === GIFTS.length) this.track(gsap.timeline().add(() => this.finish(), 4.2));
  }

  /** Mỗi món quà thêm vào cảnh một điều, và điều đó ở lại. */
  private grant(gift: Gift) {
    const { world, calm } = this;
    const tl = this.track(gsap.timeline({ delay: 0.7 }));
    switch (gift.kind) {
      case 'home':
        tl.to(world.cabin.state, { lamp: 1, duration: 2.2, ease: 'power2.inOut' });
        break;
      case 'calm':
        tl.to(world.snow.amount, { value: 1, duration: 4, ease: 'sine.inOut' }, 0)
          .to(world.snow, { speed: 0.62, duration: 3 }, 0)
          .to(U.uFrost, { value: 0.95, duration: 9, ease: 'sine.inOut' }, 0.6);
        break;
      case 'joy':
        tl.to(world.train.state, { lay: 1, duration: calm ? 0.6 : 2.6, ease: 'power1.inOut' }, 0)
          .to(world.train.state, { size: 1.18, duration: 0.8, ease: 'back.out(1.6)' }, calm ? 0.5 : 1.5)
          .to(world.train.state, { run: calm ? 0.35 : 1, duration: 2.4, ease: 'power2.in' }, 1.9);
        break;
      case 'love':
        world.tree.paperFrom.copy(gift.top);
        tl.to(world.tree.paper, { t: 1, duration: calm ? 0.8 : 5, ease: 'none' }, 0);
        break;
      case 'hope':
        tl.add(() => { if (calm) world.meteors.active = true; else world.meteors.shower(); });
        break;
    }
  }

  /** Đoạn kết: cả khu rừng lên đèn. */
  private finish() {
    if (this.phase !== 'wonderland' || this.finale) return;
    this.finale = true;
    const { ui } = this;
    this.track(gsap.timeline())
      .to(U.uForest, { value: 1, duration: this.calm ? 1.5 : 6, ease: 'sine.inOut' }, 0.4)
      .add(() => ui.hide(ui.title, 0.9), 0)
      .add(() => this.frameTree(5, ui.tagOpen), 0.4)
      .add(() => ui.setTitle(LINES.finaleTitle, LINES.finale, true), 2.4);
  }

  /** Chạm vào ngôi sao: đèn tắt từ dưới lên, sao bừng sáng, rồi thắp lại cả cây. */
  private touchStar() {
    if (this.phase !== 'wonderland' || this.starBusy) return;
    this.starBusy = true;
    this.nudgeAt = U.uTime.value + 12;
    const { star } = this.world.tree;
    this.sound.chime(3);
    const m = star.material;
    if (this.calm) {
      this.track(gsap.timeline()).to(m, { emissiveIntensity: 2.4, duration: 0.6 }).to(m, { emissiveIntensity: 1.35, duration: 1.2 })
        .add(() => { this.starBusy = false; });
      return;
    }
    this.track(gsap.timeline())
      .to(star.rotation, { y: Math.PI * 2, duration: 3, ease: 'power2.inOut' }, 0)
      .to(U.uLit, { value: 0, duration: 1, ease: 'power2.in' }, 0)
      .to(this.world.treeLight, { intensity: 3, duration: 1 }, 0)
      .to(m, { emissiveIntensity: 3, duration: 0.9, ease: 'power2.in' }, 0.3)
      .to(U.uStarPower, { value: 2.6, duration: 0.9, ease: 'power2.in' }, 0.3)
      .set(U.uWave, { value: 1.1 }, 1.55)
      .to(U.uWave, { value: -0.3, duration: 2.3, ease: 'sine.in' }, 1.55)
      .to(U.uLit, { value: 1, duration: 2.3, ease: 'sine.in' }, 1.6)
      .to(this.world.treeLight, { intensity: 20, duration: 1.8 }, 2.2)
      .to(m, { emissiveIntensity: 1.35, duration: 2 }, 1.7)
      .to(U.uStarPower, { value: 0.9, duration: 2 }, 1.7)
      .set(U.uWave, { value: -1 })
      .set(star.rotation, { y: 0 })
      .add(() => { this.starBusy = false; });
  }

  private ring() {
    if (this.phase !== 'wonderland') return;
    const { world, ui, sound } = this;
    this.nudgeAt = U.uTime.value + 12;
    world.bell.strike();
    sound.bell();
    if (!this.calm) world.tree.swing = Math.min(3.2, world.tree.swing + 1.5);
    ui.whisperAt(BELL_WISHES[this.bellCount++ % BELL_WISHES.length]!, world.bellAt.clone().add(new Vector3(0, 0.62, 0)));
  }

  // ================= Xem lại từ đầu =================

  rewind() {
    if (this.phase === 'rewind' || this.phase === 'idle') return;
    const { ui, rig, stage, world } = this;
    const deep = this.phase === 'wonderland';
    this.side.forEach((a) => a.kill());
    this.side.clear();
    gsap.killTweensOf([rig.pos, rig.look, rig.shift]);
    const tl = this.timeline('rewind');
    ui.reset();
    rig.drag.limit = 0;
    rig.resetOrbit();
    if (deep && !this.calm) {
      // Tắt đèn từ dưới lên, lùi về nơi lá thư từng bay đến.
      tl.to(U.uForest, { value: 0, duration: 1.2 }, 0)
        .to(U.uLit, { value: 0, duration: 1.7, ease: 'power1.inOut' }, 0)
        .to(world.treeLight, { intensity: 0, duration: 1.6 }, 0)
        .to(world.key, { intensity: 0, duration: 1.6 }, 0)
        .to(U.uFogDensity, { value: FOG.letter, duration: 2.6 }, 0.4)
        .to(rig.shift, { x: 0, y: 0, duration: 2.6, ease: BREATHE }, 0.3)
        .to(rig.pos, { x: HOME.x, y: HOME.y, z: HOME.z, duration: 3, ease: BREATHE }, 0.3);
    }
    tl.to(stage.final.uniforms.uVeil!, { value: 0, duration: 0.8, ease: 'power1.in' }, deep && !this.calm ? 2.4 : 0)
      .add(() => this.begin(), '+=0.1');
  }

  // ================= Vòng lặp và nhập liệu =================

  private update = (dt: number, t: number) => {
    const { world, stage } = this;
    const star = world.tree.star;
    if (star.visible) {
      U.uStarPos.value.copy(star.position);
      world.starLight.position.copy(star.position);
      if (this.phase === 'wonderland' && !this.calm && !this.starBusy) star.rotation.y = Math.sin(t * 0.5) * 0.35;
      world.starLight.position.z += 0.7;
    } else {
      world.starLight.position.copy(world.letter.position);
      world.starLight.position.z += 0.5;
    }
    if (t < this.shadowUntil) {
      // Trên thiết bị nhẹ, bóng của cảnh cây chỉ vẽ lại ở nhịp thưa.
      if (this.phase !== 'wonderland' || !stage.lite || Math.floor(t * 8) !== Math.floor((t - dt) * 8)) stage.refreshShadows();
    }

    if (this.phase === 'reading') {
      const s = this.scroll;
      s.now += (s.target - s.now) * (1 - Math.exp(-dt * 9));
      world.letter.position.y = this.readingPose().y + (s.now * PAPER_W) / world.letter.sheet.w;
    }

    // Motion blur có hướng: chỉ khi phong bì lướt nhanh qua khung hình.
    const blur = stage.final.uniforms.uBlur!.value as Vector2;
    if (this.phase === 'arrival' && !this.calm) {
      const p = world.envelope.position.clone().project(stage.camera);
      const x = p.x * 0.5 + 0.5, y = p.y * 0.5 + 0.5;
      if (dt > 0) {
        const near = smoothstep(26, 7, HOME.z - world.envelope.position.z);
        blur.set(clamp(((x - this.lastEnv.x) / dt) * 0.035, -0.03, 0.03) * near, clamp(((y - this.lastEnv.y) / dt) * 0.035, -0.03, 0.03) * near);
      }
      this.lastEnv.set(x, y);
      (stage.final.uniforms.uFocus!.value as Vector2).set(x, y);
    } else if (blur.x || blur.y) {
      blur.set(0, 0);
    }
    if (this.phase === 'flight') (stage.final.uniforms.uFocus!.value as Vector2).set(0.5, 0.5);

    // Một hộp quà chưa mở khẽ nhúc nhích khi người xem ngập ngừng.
    if (this.phase === 'wonderland' && t > this.nudgeAt && !this.calm) {
      this.nudgeAt = t + 6.5;
      const rest = world.gifts.filter((g) => !g.opened);
      const g = rest[Math.floor(t) % Math.max(1, rest.length)];
      if (g) {
        this.track(gsap.timeline())
          .to(g.rotation, { z: 0.055, duration: 0.11, ease: 'sine.out' })
          .to(g.rotation, { z: -0.045, duration: 0.14, ease: 'sine.inOut' })
          .to(g.rotation, { z: 0.02, duration: 0.13, ease: 'sine.inOut' })
          .to(g.rotation, { z: 0, duration: 0.2, ease: 'sine.out' });
      }
    }
  };

  private onResize = () => {
    const { world, rig, stage } = this;
    const oldZ = this.envZ;
    this.envZ = this.envelopeZ();
    switch (this.phase) {
      case 'sealed':
        this.tl?.progress(1);
        world.envelope.position.z = this.envZ;
        rig.look.z = this.envZ;
        world.lightLetter(this.envZ, HOME.y, HOME.z);
        break;
      case 'reading': {
        world.letter.compose(this.paperRoom, this.readingArea().height, stage.fullRatio);
        const pose = this.readingPose();
        world.letter.position.z = rig.look.z = pose.z;
        this.scroll.target = clamp(this.scroll.target, 0, this.scroll.max);
        this.shadowUntil = U.uTime.value + 0.3;
        break;
      }
      case 'arrival':
      case 'opening':
        // Timeline đang chạy theo khung cũ: đưa về đích rồi canh lại.
        if (Math.abs(oldZ - this.envZ) > 0.05) { this.jump(); this.onResize(); }
        break;
      case 'wonderland':
        this.frameTree(0.6, this.ui.tagOpen);
        break;
      default:
        break;
    }
  };

  private scrollBy(px: number) {
    this.scroll.target = clamp(this.scroll.target + px, 0, this.scroll.max);
  }
  private onWheel = (e: WheelEvent) => { if (this.phase === 'reading') this.scrollBy(e.deltaY * (e.deltaMode === 1 ? 18 : 1)); };
  private onPointerDown = (e: PointerEvent) => {
    if (this.phase === 'reading') { this.scroll.active = true; this.scroll.startY = e.clientY; this.scroll.startT = this.scroll.target; }
    if (this.phase === 'wonderland' && this.ui.tagOpen && e.target === this.stage.canvas) this.ui.hideTag();
  };
  private onPointerMove = (e: PointerEvent) => {
    if (this.phase === 'reading' && this.scroll.active) this.scroll.target = clamp(this.scroll.startT - (e.clientY - this.scroll.startY) * 1.15, 0, this.scroll.max);
  };
  private onPointerUp = () => { this.scroll.active = false; };
  private onKey = (e: KeyboardEvent) => {
    if (this.phase !== 'reading') return;
    if (e.key === 'ArrowDown') this.scrollBy(60);
    if (e.key === 'ArrowUp') this.scrollBy(-60);
  };

  dispose() {
    this.stopWaiting();
    this.tl?.kill();
    this.side.forEach((a) => a.kill());
    this.side.clear();
    this.phase = 'idle';
    this.ui.reset();
  }
}
