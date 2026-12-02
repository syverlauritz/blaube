const test = require('node:test');
const assert = require('node:assert');
const { score } = require('../src/shared/chiptune.js');
const C = require('../src/shared/choir.js');
const { SONGS } = require('../src/shared/songs.js');

test('the chiptune plays the whole tune, its chords and a beat, no longer than the song', () => {
  const song = SONGS.find((s) => s.id === 'ooga-booga');
  assert.ok(song, 'the Easter egg song is there');
  const notes = score(song), beats = C.parseNotes(song.notes).reduce((a, n) => a + n.dur, 0);
  for (const ch of ['lead', 'harm', 'arp', 'bass', 'kick', 'hat']) assert.ok(notes.some((n) => n.ch === ch), ch);
  assert.equal(notes.filter((n) => n.ch === 'lead').length, C.parseNotes(song.notes).length);
  assert.ok(notes.every((n) => n.t >= 0 && n.dur > 0 && n.t + n.dur <= beats + 1e-6));
  assert.ok(notes.filter((n) => n.midi != null).every((n) => Number.isFinite(n.midi) && n.midi > 30 && n.midi < 96));
});

test('the backing voices are a third over the tune, only where the song says', () => {
  const song = SONGS.find((s) => s.id === 'ooga-booga');
  const notes = score(song), lead = notes.filter((n) => n.ch === 'lead');
  for (const h of notes.filter((n) => n.ch === 'harm')) {
    assert.ok(song.harmony.at.some(([a, b]) => h.t >= a - 1e-6 && h.t < b));
    const l = lead.find((n) => Math.abs(n.t - h.t) < 1e-6);
    assert.ok([3, 4].includes(h.midi - l.midi), `a third at beat ${h.t}`);
  }
});
