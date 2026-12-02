// A song from songs.js played like an old game console: the tune on a thin
// pulse wave (and, where a song has backing voices, a third over it on a
// square), the chords as a fast arpeggio on a second pulse, a triangle bass
// limping up each chord, and a noise hi-hat and kick, swung. score() works
// out the notes (and is tested); play() plays them through Web Audio.
(function (root) {
  'use strict';

  const C = typeof module !== 'undefined' && module.exports ? require('./choir.js') : root.BlaubeChoir;
  const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);

  // Every note of every channel, in beats: { ch, t, dur, midi }.
  // ch: lead, harm, arp, bass, kick, hat.
  function score(song) {
    const out = [];
    const mel = C.parseNotes(song.notes), chords = C.parseChords(song.chords);
    // Lead: the tune an octave up (chip leads sit high), a hair short of
    // each next note so repeated notes still tick.
    for (const n of mel) out.push({ ch: 'lead', t: n.t, dur: Math.max(0.1, n.dur - 0.06), midi: n.midi + 12 });
    // Backing voices: where the song says, a second voice a third over the
    // tune (the next-but-one note of the key's major scale).
    if (song.harmony) {
      const key = C.midi(song.harmony.key + '4') % 12;
      const scale = [0, 2, 4, 5, 7, 9, 11].map((i) => (key + i) % 12);
      for (const n of mel) {
        if (!song.harmony.at.some(([a, b]) => n.t >= a - 1e-6 && n.t < b - 1e-6)) continue;
        const m = n.midi + 12, deg = scale.indexOf(m % 12);
        let up;
        if (deg < 0) up = m + 3; // (off the scale: a minor third)
        else { up = m + 1; while ((up % 12) !== scale[(deg + 2) % 7]) up++; }
        out.push({ ch: 'harm', t: n.t, dur: Math.max(0.1, n.dur - 0.06), midi: up });
      }
    }
    for (const c of chords) {
      // The chord's notes stacked from its root around C5, in sixteenths.
      const base = 60 + c.root;
      const tones = c.pcs.map((pc) => base + ((pc - c.root + 12) % 12));
      for (let t = 0, i = 0; t < c.dur - 1e-6; t += 0.25, i++) out.push({ ch: 'arp', t: c.t + t, dur: 0.22, midi: tones[i % tones.length] });
      // Bass: the limping arpeggio, every two beats "one, two-and": the
      // root, then the third, then the fifth on the swung "and".
      const low = 36 + c.root, third = low + ((c.pcs[1] - c.root + 12) % 12), fifth = low + 7;
      for (let t = 0; t < c.dur - 1e-6; t += 2) {
        out.push({ ch: 'bass', t: c.t + t, dur: 0.9, midi: low });
        if (t + 1 < c.dur - 1e-6) {
          out.push({ ch: 'bass', t: c.t + t + 1, dur: 0.6, midi: third });
          out.push({ ch: 'bass', t: c.t + t + 5 / 3, dur: 0.3, midi: fifth });
        }
      }
    }
    const beats = mel.reduce((s, n) => s + n.dur, 0);
    for (let b = 0; b < beats - 1e-6; b++) {
      if (b % 2 === 0) out.push({ ch: 'kick', t: b, dur: 0.15 });
      out.push({ ch: 'hat', t: b + 2 / 3, dur: 0.06 }); // (on the swung "and")
    }
    return out.sort((a, b) => a.t - b.t);
  }

  // A pulse wave of the given duty (0.125, 0.25, 0.5), as the old chips had.
  const waves = new WeakMap();
  function pulse(ctx, duty) {
    let m = waves.get(ctx);
    if (!m) waves.set(ctx, (m = {}));
    if (!m[duty]) {
      const N = 32, re = new Float32Array(N), im = new Float32Array(N);
      for (let k = 1; k < N; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
      m[duty] = ctx.createPeriodicWave(re, im);
    }
    return m[duty];
  }
  let noiseBuf = null;
  function noise(ctx) {
    if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  const LEVEL = { lead: 0.2, harm: 0.12, arp: 0.07, bass: 0.26, kick: 0.4, hat: 0.08 };

  // Plays the song from `at` (seconds on ctx's clock) into `out`. Returns
  // { length (seconds), stop() }.
  function play(ctx, song, opts = {}) {
    const at = opts.at != null ? opts.at : ctx.currentTime + 0.05;
    const beat = 60 / song.bpm;
    const bus = ctx.createGain();
    bus.gain.value = opts.volume != null ? opts.volume : 1;
    bus.connect(opts.out || ctx.destination);
    const sources = [];
    for (const n of score(song)) {
      const t0 = at + n.t * beat, t1 = t0 + n.dur * beat;
      const g = ctx.createGain();
      g.connect(bus);
      if (n.ch === 'kick') {
        // A kick: a quick falling triangle thump, the old chips' way.
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(160, t0);
        o.frequency.exponentialRampToValueAtTime(45, t1);
        g.gain.setValueAtTime(LEVEL.kick, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t1);
        o.connect(g); o.start(t0); o.stop(t1 + 0.02); sources.push(o);
        continue;
      }
      if (n.ch === 'hat') {
        const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter();
        s.buffer = noise(ctx);
        hp.type = 'highpass'; hp.frequency.value = 7000;
        g.gain.setValueAtTime(LEVEL.hat, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t1);
        s.connect(hp).connect(g); s.start(t0); s.stop(t1 + 0.02); sources.push(s);
        continue;
      }
      const o = ctx.createOscillator();
      if (n.ch === 'bass') o.type = 'triangle';
      else o.setPeriodicWave(pulse(ctx, n.ch === 'lead' ? 0.25 : n.ch === 'harm' ? 0.5 : 0.125));
      o.frequency.value = hz(n.midi);
      if ((n.ch === 'lead' || n.ch === 'harm') && n.dur > 0.6) {
        // Long lead notes get the chip's delayed vibrato.
        const v = ctx.createOscillator(), vg = ctx.createGain();
        v.frequency.value = 6;
        vg.gain.setValueAtTime(0, t0);
        vg.gain.linearRampToValueAtTime(hz(n.midi) * 0.012, t0 + Math.min(0.4, (t1 - t0) / 2));
        v.connect(vg).connect(o.frequency); v.start(t0); v.stop(t1 + 0.02); sources.push(v);
      }
      const lvl = LEVEL[n.ch];
      g.gain.setValueAtTime(lvl, t0);
      g.gain.setValueAtTime(lvl, Math.max(t0, t1 - 0.02));
      g.gain.linearRampToValueAtTime(0, t1);
      o.connect(g); o.start(t0); o.stop(t1 + 0.02); sources.push(o);
    }
    const length = C.length(song);
    return {
      length,
      stop() {
        const now = ctx.currentTime;
        bus.gain.cancelScheduledValues(now);
        bus.gain.setValueAtTime(bus.gain.value, now);
        bus.gain.linearRampToValueAtTime(0, now + 0.05);
        for (const s of sources) { try { s.stop(now + 0.06); } catch (e) { /* already stopped */ } }
      },
    };
  }

  const api = { score, play };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BlaubeChiptune = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
