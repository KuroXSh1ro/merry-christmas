/**
 * Hộp nhạc và chuông, tổng hợp trực tiếp bằng Web Audio, không dùng file âm thanh.
 * Giai điệu: "Stille Nacht" (Franz Xaver Gruber, 1818), thuộc phạm vi công cộng.
 */
type Note = [semitone: number | null, beats: number];

// Nhịp 6/8, tính theo móc đơn; 0 = đô trung.
const MELODY: Note[] = [
  [7, 3], [9, 1], [7, 2], [4, 6], [7, 3], [9, 1], [7, 2], [4, 6],
  [14, 4], [14, 2], [11, 6], [12, 4], [12, 2], [7, 6],
  [9, 4], [9, 2], [12, 3], [11, 1], [9, 2], [7, 3], [9, 1], [7, 2], [4, 6],
  [9, 4], [9, 2], [12, 3], [11, 1], [9, 2], [7, 3], [9, 1], [7, 2], [4, 6],
  [14, 4], [14, 2], [17, 3], [14, 1], [11, 2], [12, 6], [16, 6],
  [12, 2], [7, 2], [4, 2], [7, 3], [5, 1], [2, 2], [0, 10], [null, 2],
];
/** Hợp âm rải cho từng ô nhịp (6 móc đơn). */
const C = [0, 7, 12], G = [-5, 2, 11], F = [-7, 0, 9];
const CHORDS = [C, C, C, C, G, G, C, C, F, F, C, C, F, F, C, C, G, G, C, C, C, G, C, C];
const EIGHTH = 0.36;

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private wet!: GainNode;
  private timer = 0;
  private index = 0;
  private when = 0;
  private bar = 0;
  private barWhen = 0;
  playing = false;

  /** Chỉ gọi sau một thao tác của người dùng. */
  private ensure(): AudioContext | null {
    if (this.ctx) { void this.ctx.resume(); return this.ctx; }
    if (typeof AudioContext === 'undefined') return null;
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = 0.6;
    this.master.connect(ctx.destination);
    // Tiếng vang của khoảng rừng trống.
    const len = Math.floor(ctx.sampleRate * 3.2);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        lp += ((Math.random() * 2 - 1) - lp) * 0.32;
        d[i] = lp * Math.pow(1 - i / len, 3.2);
      }
    }
    const rev = ctx.createConvolver();
    rev.buffer = ir;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.55;
    this.wet.connect(rev).connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0;
    this.music.connect(this.master);
    this.music.connect(this.wet);
    return ctx;
  }

  private tine(freq: number, at: number, vol: number, out: AudioNode) {
    const ctx = this.ctx!;
    // Lưỡi thép của hộp nhạc: âm cơ bản và hai bội âm lệch, tắt nhanh dần.
    for (const [ratio, gain, decay] of [[1, 1, 2.1], [2.001, 0.2, 1.0], [5.42, 0.07, 0.28]] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq * ratio;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vol * gain, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + decay + 0.05);
    }
  }

  private schedule = () => {
    const ctx = this.ctx!;
    const until = ctx.currentTime + 0.6;
    const hz = (st: number) => 523.25 * Math.pow(2, st / 12);
    while (this.when < until) {
      const [st, beats] = MELODY[this.index]!;
      if (st !== null) this.tine(hz(st), this.when + Math.random() * 0.012, 0.17, this.music);
      this.when += beats * EIGHTH;
      this.index = (this.index + 1) % MELODY.length;
    }
    while (this.barWhen < until) {
      const chord = CHORDS[this.bar % CHORDS.length]!;
      [0, 1, 2, 1].forEach((k, i) => {
        const beat = [0, 2, 3, 5][i]!;
        this.tine(hz(chord[k]! - 12), this.barWhen + beat * EIGHTH + Math.random() * 0.014, 0.045, this.music);
      });
      this.barWhen += 6 * EIGHTH;
      this.bar++;
    }
  };

  /** Trả về trạng thái thật sau khi đổi: false nếu trình duyệt không có Web Audio. */
  setMusic(on: boolean): boolean {
    if (on === this.playing) return on;
    const ctx = this.ensure();
    if (!ctx) return false;
    this.playing = on;
    const now = ctx.currentTime;
    this.music.gain.cancelScheduledValues(now);
    this.music.gain.setTargetAtTime(this.playing ? 1 : 0, now, this.playing ? 0.5 : 0.25);
    clearInterval(this.timer);
    if (this.playing) {
      this.index = this.bar = 0;
      this.when = this.barWhen = now + 0.25;
      this.schedule();
      this.timer = window.setInterval(this.schedule, 200);
    }
    return this.playing;
  }

  /** Chuông đồng: các bội âm không điều hoà của chuông thật. */
  bell() {
    const ctx = this.ensure();
    if (!ctx) return;
    const at = ctx.currentTime + 0.01;
    for (const [r, g, d] of [[0.5, 0.35, 4.2], [1, 1, 3.4], [1.19, 0.5, 2.6], [1.5, 0.32, 2.1], [2, 0.42, 1.7], [2.74, 0.22, 1.0], [3.76, 0.12, 0.6]] as const) {
      const o = ctx.createOscillator();
      const v = ctx.createGain();
      o.frequency.value = 784 * r * (1 + (Math.random() - 0.5) * 0.002);
      v.gain.setValueAtTime(0, at);
      v.gain.linearRampToValueAtTime(0.11 * g, at + 0.003);
      v.gain.exponentialRampToValueAtTime(0.0001, at + d);
      o.connect(v);
      v.connect(this.master);
      v.connect(this.wet);
      o.start(at);
      o.stop(at + d + 0.05);
    }
  }

  /** Ba nốt nhỏ khi mở quà, mỗi hộp một quãng khác nhau. */
  chime(step: number) {
    const ctx = this.ensure();
    if (!ctx) return;
    const root = [0, 2, 4, 7, 9][step % 5]!;
    [0, 7, 12].forEach((st, i) => {
      const out = ctx.createGain();
      out.gain.value = 0.6;
      out.connect(this.master);
      out.connect(this.wet);
      this.tine(523.25 * Math.pow(2, (root + st) / 12), ctx.currentTime + 0.35 + i * 0.13, 0.13, out);
    });
  }

  suspend(hidden: boolean) {
    if (!this.ctx) return;
    if (hidden) void this.ctx.suspend(); else void this.ctx.resume();
  }
}
