// All built-in sound is synthesised here, so the site ships no audio files.
import { pref } from './store.js';

let ctx;
let master;
export const sound = {
  on: true,
  init(defaultOn) { this.on = pref.get('sound', defaultOn); },
  toggle() {
    this.on = !this.on;
    pref.set('sound', this.on);
    if (master) master.gain.value = this.on ? 1 : 0;
    dispatchEvent(new CustomEvent('soundchange'));
    return this.on;
  },
};

export function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = sound.on ? 1 : 0;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return { ctx, master };
}

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function tone(out, { type = 'sine', note, at, len, gain = 0.1, attack = 0.01, cutoff }) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = hz(note);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  let tail = o;
  if (cutoff) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    o.connect(f);
    tail = f;
  }
  tail.connect(g).connect(out);
  o.start(at);
  o.stop(at + len + 0.02);
}

const SFX = {
  start: [[62, 0, 1.6], [69, 0.12, 1.5], [74, 0.26, 1.6], [78, 0.42, 2]],
  stop: [[78, 0, 0.8], [74, 0.16, 0.8], [66, 0.34, 1.3]],
  open: [[76, 0, 0.09]],
  ding: [[79, 0, 0.35], [84, 0.08, 0.5]],
  error: [[58, 0, 0.3], [52, 0.09, 0.4]],
  win: [[72, 0, 0.2], [76, 0.1, 0.2], [79, 0.2, 0.2], [84, 0.3, 0.7]],
};

export function sfx(name) {
  if (!sound.on || !navigator.userActivation?.hasBeenActive) return;
  try {
    audio();
    const t = ctx.currentTime + 0.02;
    for (const [note, delay, len] of SFX[name] || []) {
      tone(master, { note, at: t + delay, len, gain: name === 'open' ? 0.025 : 0.07, type: 'triangle' });
    }
  } catch { /* audio is optional */ }
}

// Each tune is a chord loop plus a pattern; one step is a sixteenth note.
export const TUNES = [
  { title: 'Midnight Compile', bpm: 84, wave: 'triangle', chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]], arp: [0, 2, 1, 3, 2, 1, 3, 2], drums: 'soft' },
  { title: 'Green Hills', bpm: 112, wave: 'square', chords: [[60, 64, 67, 71], [57, 60, 64, 67], [65, 69, 72, 76], [55, 59, 62, 67]], arp: [0, 1, 2, 3, 2, 3, 1, 2], drums: 'beat' },
  { title: 'Gradient Descent', bpm: 98, wave: 'sawtooth', chords: [[62, 65, 69, 72], [58, 62, 65, 69], [55, 58, 62, 65], [57, 61, 64, 67]], arp: [3, 2, 1, 0, 3, 1, 2, 0], drums: 'beat' },
  { title: 'Low Battery', bpm: 70, wave: 'sine', chords: [[52, 55, 59, 62], [48, 52, 55, 59], [55, 59, 62, 66], [50, 54, 57, 61]], arp: [0, 3, 2, 3, 1, 3, 2, 1], drums: 'none' },
];

const BARS = 32;

/** Plays the built-in tunes and any uploaded files through one interface. */
export class Player {
  constructor(tracks) {
    this.tracks = tracks;
    this.index = 0;
    this.playing = false;
    this.step = 0;
    this.volume = 0.7;
    this.onEnd = () => {};
  }

  get track() { return this.tracks[this.index]; }
  get duration() { return this.track.src ? this.el?.duration || 0 : (BARS * 240) / this.track.bpm; }
  get time() { return this.track.src ? this.el?.currentTime || 0 : (this.step * 15) / this.track.bpm; }

  #setup() {
    audio();
    if (this.out) return;
    this.out = ctx.createGain();
    this.out.gain.value = this.volume;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.out.connect(this.analyser).connect(master);
    const len = ctx.sampleRate * 0.2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setVolume(v) { this.volume = v; if (this.out) this.out.gain.value = v; }

  select(i) {
    const was = this.playing;
    this.pause();
    this.index = (i + this.tracks.length) % this.tracks.length;
    this.step = 0;
    if (this.el) { this.el.src = ''; this.el = null; }
    if (was) this.play();
  }

  play() {
    this.#setup();
    if (this.playing) return;
    this.playing = true;
    if (this.track.src) {
      if (!this.el) {
        this.el = new Audio(this.track.src);
        this.el.onended = () => this.onEnd();
        this.el.onerror = () => { this.playing = false; };
        ctx.createMediaElementSource(this.el).connect(this.out);
      }
      this.el.play().catch(() => { this.playing = false; });
      return;
    }
    this.bus = ctx.createGain();
    this.bus.connect(this.out);
    this.nextAt = ctx.currentTime + 0.06;
    this.timer = setInterval(() => this.#schedule(), 60);
    this.#schedule();
  }

  pause() {
    this.playing = false;
    clearInterval(this.timer);
    this.bus?.disconnect();
    this.bus = null;
    this.el?.pause();
  }

  seek(ratio) {
    if (this.track.src) { if (this.el?.duration) this.el.currentTime = ratio * this.el.duration; } else this.step = Math.floor(ratio * BARS * 16);
  }

  #schedule() {
    const t = this.track;
    const len = 15 / t.bpm;
    // Background tabs slow timers down; skip ahead instead of rushing to catch up.
    if (this.nextAt < ctx.currentTime - 0.1) this.nextAt = ctx.currentTime + 0.05;
    const ahead = document.hidden ? 1.6 : 0.25;
    while (this.playing && this.nextAt < ctx.currentTime + ahead) {
      if (this.step >= BARS * 16) { this.pause(); this.step = 0; this.onEnd(); return; }
      this.#note(t, this.step++, this.nextAt, len);
      this.nextAt += len;
    }
  }

  #note(t, step, at, len) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const chord = t.chords[bar % 4];
    const part = Math.floor(bar / 8);
    if (s === 0) for (const n of chord) tone(this.bus, { type: 'triangle', note: n, at, len: len * 15, gain: 0.035, attack: 0.25, cutoff: 1100 });
    if (s % 8 === 0 || (s === 6 && part % 2)) tone(this.bus, { type: 'triangle', note: chord[0] - 12 - (chord[0] > 59 ? 12 : 0), at, len: len * 5, gain: 0.16, cutoff: 500 });
    if (part > 0 && s % 2 === 0) {
      const n = chord[t.arp[(s / 2 + bar * (part === 2 ? 3 : 0)) % 8]] + (part === 3 && s % 4 === 0 ? 24 : 12);
      tone(this.bus, { type: t.wave, note: n, at, len: len * 3, gain: t.wave === 'sine' ? 0.09 : 0.04, cutoff: 2200 });
    }
    if (t.drums === 'none' || bar < 4) return;
    if (s === 0 || (t.drums === 'beat' && s === 10)) this.#kick(at);
    if (s === 4 || s === 12) this.#hit(at, 0.09, 1800, 0.11);
    if (s % (t.drums === 'beat' ? 2 : 4) === 0) this.#hit(at, 0.025, 7500, 0.04);
  }

  #kick(at) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(130, at);
    o.frequency.exponentialRampToValueAtTime(42, at + 0.12);
    g.gain.setValueAtTime(0.3, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.2);
    o.connect(g).connect(this.bus);
    o.start(at);
    o.stop(at + 0.22);
  }

  #hit(at, gain, freq, len) {
    const n = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    n.buffer = this.noise;
    f.type = 'highpass';
    f.frequency.value = freq;
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + len);
    n.connect(f).connect(g).connect(this.bus);
    n.start(at);
    n.stop(at + len + 0.02);
  }

  destroy() {
    this.pause();
    if (this.el) { this.el.src = ''; this.el = null; }
    this.out?.disconnect();
    this.analyser?.disconnect();
  }
}
