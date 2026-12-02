const test = require('node:test');
const assert = require('node:assert');
const { score } = require('../src/shared/chiptune.js');
const C = require('../src/shared/choir.js');
const { SONGS } = require('../src/shared/songs.js');

test('the chiptune plays the whole tune, its chords and a beat, no longer than the song', () => {
  const song = SONGS.find((s) => s.id === 'ooga-booga');
  assert.ok(song, 'the Easter egg song is there');
  const notes = score(song), beats = C.parseNotes(song.notes).reduce((a, n) => a + n.dur, 0);
  for (const ch of ['lead', 'harm', 'arp', 'bass', 'kick', 'snare', 'hat']) assert.ok(notes.some((n) => n.ch === ch), ch);
  assert.equal(notes.filter((n) => n.ch === 'lead').length, C.parseNotes(song.notes).length);
  assert.ok(notes.every((n) => n.t >= 0 && n.dur > 0 && n.t + n.dur <= beats + 1e-6));
  assert.ok(notes.filter((n) => n.midi != null).every((n) => Number.isFinite(n.midi) && n.midi > 30 && n.midi < 96));
});

test('the build stacks: each voice rings on until the build ends', () => {
  const song = SONGS.find((s) => s.id === 'ooga-booga');
  const [, end] = song.chip.stack;
  const held = score(song).filter((n) => n.ch === 'harm');
  assert.ok(held.length >= 4);
  assert.ok(held.every((n) => Math.abs(n.t + n.dur + 0.06 - end) < 1e-6));
});

test('the song brings its own bass line and drums, the same length as the tune', () => {
  const song = SONGS.find((s) => s.id === 'ooga-booga');
  const beats = C.parseNotes(song.notes).reduce((a, n) => a + n.dur, 0);
  assert.equal(C.parseNotes(song.bass).reduce((a, n) => a + n.dur, 0), beats);
  const notes = score(song);
  assert.equal(notes.filter((n) => n.ch === 'snare').length, beats / 4 * song.drums.snare.length);
});
