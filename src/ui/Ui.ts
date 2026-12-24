import { gsap } from 'gsap';
import { Vector3 } from 'three';
import { GIFTS, LETTER, LINES, type GiftId } from '../content';
import type { Rig } from '../core/Rig';
import type { Stage } from '../core/Stage';
import { clamp } from '../core/shared';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

interface Spot { button: HTMLButtonElement; at: () => Vector3; radius: number; min: number }

/** Lớp HTML phía trên canvas. Không giữ trạng thái câu chuyện, chỉ hiển thị và báo sự kiện. */
export class Ui {
  readonly story = el('story');
  readonly caption = el('caption');
  readonly verse = el('verse');
  readonly primary = el<HTMLButtonElement>('primary');
  readonly skip = el<HTMLButtonElement>('skip');
  readonly title = el('title');
  readonly again = el<HTMLButtonElement>('again');
  readonly tagWrap = el('tag-wrap');
  readonly tag = el('tag');
  readonly whisper = el('whisper');
  readonly letterText = el('letter-text');
  readonly controls = el('controls');
  readonly music = el<HTMLButtonElement>('music');
  readonly motion = el<HTMLButtonElement>('motion');
  readonly restart = el<HTMLButtonElement>('restart');
  private spots: Spot[] = [];
  private host = el('spots');
  private v = new Vector3();
  private edge = new Vector3();
  private onPrimary: (() => void) | null = null;
  private tagOrigin: HTMLElement | null = null;

  constructor(private stage: Stage, private rig: Rig) {
    for (const b of LETTER) {
      const p = document.createElement('p');
      p.textContent = b.text;
      this.letterText.append(p);
    }
    this.again.textContent = LINES.again;
    this.primary.addEventListener('click', () => this.onPrimary?.());
    el('tag-close').addEventListener('click', () => this.hideTag());
    addEventListener('keydown', (e) => { if (e.key === 'Escape') this.hideTag(); });
    stage.onUpdate(() => this.placeSpots());
  }

  // ---- Chữ ----
  show(node: HTMLElement, y = 14, dur = 1.1) {
    gsap.killTweensOf(node);
    node.hidden = false;
    return gsap.fromTo(node, { autoAlpha: 0, y }, { autoAlpha: 1, y: 0, duration: dur, ease: 'power2.out' });
  }

  hide(node: HTMLElement, dur = 0.5) {
    gsap.killTweensOf(node);
    return gsap.to(node, { autoAlpha: 0, duration: dur, ease: 'power1.in' });
  }

  say(text: string) { this.caption.textContent = text; this.show(this.caption); }

  setPrimary(label: string | null, fn: (() => void) | null = null) {
    this.onPrimary = fn;
    if (label === null) { this.primary.hidden = true; return; }
    this.primary.textContent = label;
    this.show(this.primary, 8, 0.8);
  }

  setSkip(fn: (() => void) | null) {
    this.skip.hidden = !fn;
    this.skip.onclick = fn;
  }

  sayVerse(lines: string[]) {
    this.verse.replaceChildren(...lines.map((t) => { const s = document.createElement('span'); s.textContent = t; return s; }));
    gsap.killTweensOf([this.verse, ...this.verse.children]);
    gsap.set(this.verse, { autoAlpha: 1 });
    gsap.fromTo(this.verse.children, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 1.4, stagger: 0.75, ease: 'power2.out' });
  }

  setTitle(title: string, text: string, again = false) {
    this.title.querySelector('h2')!.textContent = title;
    this.title.querySelector('p')!.textContent = text;
    this.again.hidden = !again;
    this.show(this.title, 20, 1.6);
  }

  // ---- Nhãn quà ----
  showTag(id: GiftId, opened: number, origin: HTMLElement | null) {
    const gift = GIFTS.find((g) => g.id === id)!;
    el('tag-name').textContent = gift.name;
    el('tag-wish').textContent = gift.wish;
    el('tag-count').textContent = `Hộp ${opened} trong ${GIFTS.length}`;
    this.tagOrigin = origin;
    gsap.killTweensOf(this.tagWrap);
    this.tagWrap.hidden = false;
    this.story.classList.add('tagged');
    const calm = this.rig.calm;
    gsap.fromTo(this.tagWrap,
      { opacity: 0, y: calm ? 0 : 46, rotation: calm ? 0 : -7 },
      { opacity: 1, y: 0, rotation: calm ? 0 : -1.4, duration: calm ? 0.3 : 1.05, ease: calm ? 'none' : 'back.out(1.3)' });
    this.tag.focus({ preventScroll: true });
  }

  get tagOpen() { return !this.tagWrap.hidden; }

  hideTag(instant = false) {
    if (this.tagWrap.hidden) return;
    this.story.classList.remove('tagged');
    const back = this.tagOrigin;
    this.tagOrigin = null;
    if (this.tagWrap.contains(document.activeElement)) back?.focus({ preventScroll: true });
    gsap.killTweensOf(this.tagWrap);
    gsap.to(this.tagWrap, { opacity: 0, y: 26, duration: instant ? 0 : 0.4, ease: 'power1.in', onComplete: () => { this.tagWrap.hidden = true; } });
    this.onTagHidden();
  }
  onTagHidden: () => void = () => {};

  // ---- Lời nhắn cạnh chuông ----
  whisperAt(text: string, at: Vector3) {
    const w = this.whisper;
    w.textContent = text;
    this.v.copy(at).project(this.stage.camera);
    const x = (this.v.x * 0.5 + 0.5) * this.stage.width;
    const y = (0.5 - this.v.y * 0.5) * this.stage.height;
    const half = w.offsetWidth / 2 + 14;
    gsap.killTweensOf(w);
    gsap.set(w, { x: clamp(x, half, this.stage.width - half), y, xPercent: -50, yPercent: -50, rotation: -3 });
    gsap.timeline()
      .fromTo(w, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, ease: 'power1.out' })
      .to(w, { y: y - 46, duration: 3.4, ease: 'power1.out' }, 0)
      .to(w, { autoAlpha: 0, duration: 0.9, ease: 'power1.in' }, 2.5);
  }

  // ---- Hotspot ----
  addSpot(label: string, at: () => Vector3, radius: number, min: number, onClick: (b: HTMLButtonElement) => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', label);
    const span = document.createElement('span');
    span.textContent = label;
    button.append(span);
    button.addEventListener('click', () => { if (!this.rig.dragged) onClick(button); });
    this.host.append(button);
    this.spots.push({ button, at, radius, min });
    return button;
  }

  label(button: HTMLButtonElement, text: string) {
    button.setAttribute('aria-label', text);
    button.firstElementChild!.textContent = text;
  }

  clearSpots() {
    this.spots.forEach((s) => s.button.remove());
    this.spots = [];
  }

  private placeSpots() {
    const { camera, width, height } = this.stage;
    for (const s of this.spots) {
      this.v.copy(s.at());
      const depth = this.edge.copy(this.v).sub(camera.position).length();
      const px = (s.radius * 2 * height) / (2 * Math.tan((camera.fov * Math.PI) / 360) * depth);
      const size = Math.max(s.min, px);
      this.v.project(camera);
      const x = (this.v.x * 0.5 + 0.5) * width - size / 2;
      const y = (0.5 - this.v.y * 0.5) * height - size / 2;
      s.button.style.width = s.button.style.height = `${size.toFixed(1)}px`;
      s.button.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  }

  reset() {
    this.clearSpots();
    this.hideTag(true);
    this.setPrimary(null);
    this.setSkip(null);
    this.letterText.hidden = true;
    for (const n of [this.caption, this.verse, this.whisper]) { gsap.killTweensOf(n); gsap.set(n, { autoAlpha: 0 }); }
    gsap.killTweensOf(this.title);
    this.title.hidden = true;
  }
}
