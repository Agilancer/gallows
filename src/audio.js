// Ballpark sound. Samples are CC0 (see CREDITS.md); small taps and stomps are synthesized.
const FILES = ['bat1', 'bat2', 'bat3', 'homer', 'cheer1', 'cheer2', 'clap', 'ambience', 'boo1', 'boo2', 'glove1', 'glove2', 'dice1', 'dice2', 'dice3', 'punch1', 'punch2', 'punch3', 'blood1', 'blood2', 'crunch', 'bell', 'boxbell', 'organ', 'charge', 'whoosh', 'gasp1', 'gasp2'];
const GROUP = { bat: ['bat1', 'bat2', 'bat3'], cheer: ['cheer1', 'cheer2'], boo: ['boo1', 'boo2'], glove: ['glove1', 'glove2'], dice: ['dice1', 'dice2', 'dice3'], punch: ['punch1', 'punch2', 'punch3'], blood: ['blood1', 'blood2'], gasp: ['gasp1', 'gasp2'] };

import { store } from './store.js';

class AudioDeck {
  constructor() {
    this.buf = {}; this.ready = false; this.live = new Set();
    this.vol = { sfx: +(store.gdSfx ?? 0.9), crowd: +(store.gdCrowd ?? 0.7) };
  }
  async init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return; // no audio support: play on in silence
    const c = this.ctx = new Ctx();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(c.destination);
    this.sfx = c.createGain(); this.crowd = c.createGain(); this.sfx.connect(comp); this.crowd.connect(comp); this.setVol();
    this.loaded = Promise.all(FILES.map(async (f) => { try { const r = await fetch(`assets/audio/${f}.mp3`); this.buf[f] = await c.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('audio', f, e.message); } }));
    await this.loaded; this.ready = true; this.startAmbience();
  }
  /** Resolves true once the samples are in, or false if that takes longer than ms. */
  whenReady(ms = 1500) { if (this.ready) return Promise.resolve(true); return Promise.race([(this.loaded || Promise.resolve()).then(() => new Promise((r) => setTimeout(() => r(this.ready), 0))), new Promise((r) => setTimeout(() => r(false), ms))]); }
  setVol(k, v) { if (k) { this.vol[k] = v; store[k === 'sfx' ? 'gdSfx' : 'gdCrowd'] = v; } if (this.sfx) { this.sfx.gain.value = this.vol.sfx; this.crowd.gain.value = this.vol.crowd; } }
  startAmbience() {
    const b = this.buf.ambience; if (!b || this.amb) return; const c = this.ctx;
    // two overlapping copies hide the loop point
    const g = this.amb = c.createGain(); g.gain.value = 0.55; g.connect(this.crowd); const len = b.duration, fade = 3;
    const run = (t) => { const s = c.createBufferSource(), e = c.createGain(); s.buffer = b; s.connect(e); e.connect(g); e.gain.setValueAtTime(0.001, t); e.gain.linearRampToValueAtTime(1, t + fade); e.gain.setValueAtTime(1, t + len - fade); e.gain.linearRampToValueAtTime(0.001, t + len); s.start(t); setTimeout(() => run(t + len - fade), Math.max(10, (t + len - fade - c.currentTime - 1) * 1000)); };
    run(c.currentTime + 0.05);
  }
  play(name, { vol = 1, rate = 1, delay = 0, pan = 0, at = 0 } = {}) {
    if (!this.ready) return; const pickName = GROUP[name] ? GROUP[name][Math.random() * GROUP[name].length | 0] : name, b = this.buf[pickName]; if (!b) return;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), isCrowd = /cheer|boo|clap|homer|gasp|organ|charge/.test(pickName);
    s.buffer = b; s.playbackRate.value = rate * (isCrowd ? 1 : 0.94 + Math.random() * 0.12); g.gain.value = vol; s.connect(g);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p); p.connect(isCrowd ? this.crowd : this.sfx); } else g.connect(isCrowd ? this.crowd : this.sfx);
    // only one big crowd bed at a time, so reactions never pile into noise
    if (isCrowd && b.duration > 3) { for (const o of this.live) { o.g.gain.cancelScheduledValues(c.currentTime); o.g.gain.setTargetAtTime(0, c.currentTime, 0.35); } this.live.clear(); const o = { g }; this.live.add(o); s.onended = () => this.live.delete(o); }
    s.start(c.currentTime + delay, at);
  }
  /** Wooden base tapping the board. */
  tap(vol = 0.35) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(230 + Math.random() * 90, t); o.frequency.exponentialRampToValueAtTime(75, t + 0.06);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.09);
  }
  click() { if (!this.ready) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = 900; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.035); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.04); }
  /** Stomp-stomp-clap when runners threaten. */
  stomp() {
    if (!this.ready) return; const c = this.ctx, noise = this._n ||= (() => { const b = c.createBuffer(1, c.sampleRate * 0.25, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / d.length * 7); return b; })();
    [0, 0.32, 0.64, 1.3, 1.62, 1.94].forEach((t, i) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), clap = i % 3 === 2; s.buffer = noise; f.type = clap ? 'bandpass' : 'lowpass'; f.frequency.value = clap ? 1700 : 130; g.gain.value = clap ? 0.5 : 1.5; s.connect(f); f.connect(g); g.connect(this.crowd); s.start(c.currentTime + t); });
  }
}
export const audio = new AudioDeck();
