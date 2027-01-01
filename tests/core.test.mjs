import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const MT = require('../assets/mt-core.js');
const T = MT.theory;
const P = MT.progress;

test('MT.LESSONS has 14 lessons with expected slugs', () => {
  assert.equal(MT.LESSONS.length, 14);
  assert.equal(MT.LESSONS[0].nn, '01');
  assert.equal(MT.LESSONS[0].slug, 'notes');
  assert.equal(MT.LESSONS[13].nn, '14');
  assert.equal(MT.LESSONS[13].slug, 'final');
});

test('noteToMidi converts note names accurately', () => {
  assert.equal(T.noteToMidi('C4'), 60);
  assert.equal(T.noteToMidi('C#4'), 61);
  assert.equal(T.noteToMidi('Db4'), 61);
  assert.equal(T.noteToMidi('C♯4'), 61);
  assert.equal(T.noteToMidi('D♭4'), 61);
  assert.equal(T.noteToMidi('B3'), 59);
  assert.equal(T.noteToMidi('A4'), 69);
  assert.equal(T.noteToMidi('invalid'), null);
  assert.equal(T.noteToMidi(''), null);
});

test('midiToName converts MIDI numbers accurately', () => {
  assert.equal(T.midiToName(60), 'C4');
  assert.equal(T.midiToName(61, { flat: false, octave: true }), 'C#4');
  assert.equal(T.midiToName(61, { flat: true, octave: true }), 'Db4');
  assert.equal(T.midiToName(61, { flat: false, octave: false }), 'C#');
  assert.equal(T.midiToName(59), 'B3');
});

test('scaleNoteNames uses proper key-signature spellings', () => {
  assert.deepEqual(T.scaleNoteNames('C', 'major'),  ['C', 'D', 'E', 'F', 'G', 'A', 'B']);
  assert.deepEqual(T.scaleNoteNames('G', 'major'),  ['G', 'A', 'B', 'C', 'D', 'E', 'F#']);
  assert.deepEqual(T.scaleNoteNames('D', 'major'),  ['D', 'E', 'F#', 'G', 'A', 'B', 'C#']);
  assert.deepEqual(T.scaleNoteNames('F', 'major'),  ['F', 'G', 'A', 'Bb', 'C', 'D', 'E']);
  assert.deepEqual(T.scaleNoteNames('Bb', 'major'), ['Bb', 'C', 'D', 'Eb', 'F', 'G', 'A']);
  assert.deepEqual(T.scaleNoteNames('Eb', 'major'), ['Eb', 'F', 'G', 'Ab', 'Bb', 'C', 'D']);

  assert.deepEqual(T.scaleNoteNames('A', 'minor'), ['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  assert.deepEqual(T.scaleNoteNames('E', 'minor'), ['E', 'F#', 'G', 'A', 'B', 'C', 'D']);
  assert.deepEqual(T.scaleNoteNames('D', 'minor'), ['D', 'E', 'F', 'G', 'A', 'Bb', 'C']);
  assert.deepEqual(T.scaleNoteNames('C', 'minor'), ['C', 'D', 'Eb', 'F', 'G', 'Ab', 'Bb']);
});

test('chordNotes handles triads, sevenths, inversions, and slash chords', () => {
  assert.deepEqual(T.chordNotes('Cmaj7', { octave: 4, inversion: 0 }), [60, 64, 67, 71]);
  assert.deepEqual(T.chordNotes('C', { octave: 4, inversion: 1 }), [64, 67, 72]);
  assert.deepEqual(T.chordNotes('C/E', { octave: 4 }), [52, 60, 64, 67]);
});

test('parseChord parses chords and aliases', () => {
  assert.deepEqual(T.parseChord('F#m7/C#'), {
    root: 'F#',
    type: 'm7',
    bass: 'C#',
    rootPc: 6,
    bassPc: 1,
    intervals: [0, 3, 7, 10]
  });
  assert.equal(T.parseChord('CM7').type, 'maj7');
  assert.equal(T.parseChord('Cmin').type, 'm');
  assert.equal(T.parseChord('Cm7(♭5)').type, 'm7b5');
  assert.equal(T.parseChord('bad-chord'), null);
});

test('identifyChord prioritizes lowest note as root', () => {
  assert.equal(T.identifyChord([60, 64, 67]), 'C');
  assert.equal(T.identifyChord([60, 63, 67]), 'Cm');
  assert.equal(T.identifyChord([60, 64, 67, 71]), 'Cmaj7');
  assert.equal(T.identifyChord([57, 60, 64, 67]), 'Am7');
  assert.equal(T.identifyChord([60, 64, 67, 69]), 'C6');
});

test('diatonicChords returns expected C major and A minor chords', () => {
  const cMaj3 = T.diatonicChords('C', 'major', { seventh: false });
  assert.deepEqual(cMaj3.map((c) => c.degree), ['I', 'IIm', 'IIIm', 'IV', 'V', 'VIm', 'VIIm(♭5)']);
  assert.deepEqual(cMaj3.map((c) => c.name), ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);

  const cMaj7 = T.diatonicChords('C', 'major', { seventh: true });
  assert.deepEqual(cMaj7.map((c) => c.degree), ['IM7', 'IIm7', 'IIIm7', 'IVM7', 'V7', 'VIm7', 'VIIm7(♭5)']);
  assert.deepEqual(cMaj7.map((c) => c.name), ['Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7b5']);

  const aMin3 = T.diatonicChords('A', 'minor', { seventh: false });
  assert.deepEqual(aMin3.map((c) => c.degree), ['Im', 'IIm(♭5)', '♭III', 'IVm', 'Vm', '♭VI', '♭VII']);
  assert.deepEqual(aMin3.map((c) => c.name), ['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G']);

  const aMin7 = T.diatonicChords('A', 'minor', { seventh: true });
  assert.deepEqual(aMin7.map((c) => c.degree), ['Im7', 'IIm7(♭5)', '♭IIIM7', 'IVm7', 'Vm7', '♭VIM7', '♭VII7']);
  assert.deepEqual(aMin7.map((c) => c.name), ['Am7', 'Bm7b5', 'Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7']);
});

test('degreeToChord and chordToDegree convert cleanly', () => {
  assert.equal(T.degreeToChord('C', 'IVM7'), 'Fmaj7');
  assert.equal(T.degreeToChord('C', 'III7'), 'E7');
  assert.equal(T.degreeToChord('C', '♭VII'), 'Bb');
  assert.equal(T.degreeToChord('C', 'VIm7'), 'Am7');
  assert.equal(T.degreeToChord('C', 'IIm7(♭5)'), 'Dm7b5');

  assert.equal(T.chordToDegree('C', 'Am7'), 'VIm7');
  assert.equal(T.chordToDegree('C', 'Fmaj7'), 'IVM7');
  assert.equal(T.chordToDegree('C', 'G7'), 'V7');
  assert.equal(T.chordToDegree('C', 'Bb'), '♭VII');
});

test('PROGRESSIONS expand correctly in key C', () => {
  const byId = Object.fromEntries(
    T.PROGRESSIONS.map((prog) => [prog.id, prog.degrees.map((d) => T.degreeToChord('C', d))])
  );
  assert.deepEqual(byId.oudou,  ['Fmaj7', 'G7', 'Em7', 'Am']);
  assert.deepEqual(byId.canon,  ['C', 'G', 'Am', 'Em', 'F', 'C', 'F', 'G']);
  assert.deepEqual(byId.marusa, ['Fmaj7', 'E7', 'Am7', 'Gm7', 'C7']);
  assert.deepEqual(byId.komuro, ['Am', 'F', 'G', 'C']);
  assert.deepEqual(byId['1625'], ['C', 'Am', 'Dm', 'G']);
  assert.deepEqual(byId['251'],  ['Dm7', 'G7', 'C']);
});

test('moraCount and splitMora count Japanese morae accurately', () => {
  assert.equal(T.moraCount('きゃっと'), 3);
  assert.equal(T.moraCount('しんかんせん'), 6);
  assert.equal(T.moraCount('らーめん'), 4);
  assert.equal(T.moraCount('ちょっと'), 3);
  assert.deepEqual(T.splitMora('しゃしん'), ['しゃ', 'し', 'ん']);
});

test('progress enforces XP caps, levels, and works in memory without localStorage', () => {
  P.reset();
  assert.equal(P.get().xp, 0);

  // read bonus only once
  const r1 = P.markRead('01');
  const r2 = P.markRead('01');
  assert.equal(r1.gainedXp, 20);
  assert.equal(r2.gainedXp, 0);

  // per-play cap = 100
  const g1 = P.recordGame('01', 12, 12);
  assert.equal(g1.gainedXp, 100);
  assert.equal(g1.cleared, true);
  assert.equal(g1.newBest, true);
  assert.ok(g1.newBadges.some((b) => b.id === 'first-step'));
  assert.ok(g1.newBadges.some((b) => b.id === 'perfect'));

  // per-lesson cumulative cap = 500
  P.recordGame('01', 10, 10);
  P.recordGame('01', 10, 10);
  P.recordGame('01', 10, 10);
  const g5 = P.recordGame('01', 10, 10);
  const g6 = P.recordGame('01', 10, 10);
  assert.equal(g5.gainedXp, 100);
  assert.equal(g6.gainedXp, 0);
  assert.equal(P.get().lessons['01'].xp, 500);
  assert.equal(P.get().xp, 520);

  // level calculation: 1 + floor(sqrt(xp / 50))
  assert.equal(P.level(0), 1);
  assert.equal(P.level(49), 1);
  assert.equal(P.level(50), 2);
  assert.equal(P.level(200), 3);
  assert.equal(P.level(450), 4);
  assert.equal(P.level(800), 5);
  assert.equal(P.level(3200), 9);

  P.reset();
});

test('blues scale spells the blue note as ♭5', () => {
  assert.deepEqual(T.scaleNoteNames('A', 'blues'), ['A', 'C', 'D', 'Eb', 'E', 'G']);
  assert.deepEqual(T.scaleNoteNames('E', 'blues'), ['E', 'G', 'A', 'Bb', 'B', 'D']);
});
