import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MT = require(path.join(ROOT, 'assets', 'mt-core.js'));
const MTG = require(path.join(ROOT, 'assets', 'mt-game.js'));

function loadLogic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '08-borrowed.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'mt-game-logic script exists');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/08-borrowed.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame08Logic, 'function');
  return sandbox.createGame08Logic(MT);
}

const logic = loadLogic();

test('five stages cover borrowed, secondary dominants, mixed, rush, and modulation boss with HP gauge', () => {
  assert.equal(logic.LESSON_NN, '08');
  assert.deepEqual(
    [...logic.STAGES.map((s) => s.id)],
    ['borrowed', 'secondary', 'mixed', 'rush', 'boss-modulation']
  );
  assert.equal(logic.STAGES[logic.STAGES.length - 1].boss, true);
  for (const stage of logic.STAGES) {
    assert.ok(stage.goal.length > 0);
    assert.ok(stage.count >= 6 && stage.count <= 10);
    assert.ok(stage.quickCount >= 2 && stage.quickCount <= 4);
    assert.ok(stage.hp && stage.hp.maxHp === 100, `${stage.id} uses HP mode`);
    const sc = MTG.createScore({ hp: stage.hp });
    assert.equal(sc.state().hp, 100);
  }
});

test('isDiatonicChord matches MT.theory diatonicChords across all twelve major keys', () => {
  const keys = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  for (const key of keys) {
    const triads = MT.theory.diatonicChords(key, 'major', { seventh: false });
    const sevenths = MT.theory.diatonicChords(key, 'major', { seventh: true });
    for (const chord of [...triads, ...sevenths]) {
      assert.equal(logic.isDiatonicChord(key, chord.name), true, `${key} major ${chord.name}`);
    }
    for (const degree of ['IVm', '♭VI', '♭VII', '♭III', 'II7', 'III7', 'I7', 'VI7']) {
      const chord = MT.theory.degreeToChord(key, degree);
      assert.ok(chord, `${key} ${degree} should resolve`);
      assert.equal(logic.isDiatonicChord(key, chord), false, `${key} ${degree} ${chord}`);
    }
  }
});

test('borrowed chords match parallel natural minor degrees, roots, qualities, and intervals', () => {
  for (const key of logic.KEYS) {
    const rootPc = MT.theory.parseChord(key).rootPc;
    const minor = MT.theory.diatonicChords(key, 'minor', { seventh: false });
    const cases = [
      { degree: 'IVm', semitones: 5, type: 'm', intervals: [0, 3, 7], minorIdx: 3 },
      { degree: '♭VI', semitones: 8, type: '', intervals: [0, 4, 7], minorIdx: 5 },
      { degree: '♭VII', semitones: 10, type: '', intervals: [0, 4, 7], minorIdx: 6 },
      { degree: '♭III', semitones: 3, type: '', intervals: [0, 4, 7], minorIdx: 2 }
    ];
    for (const item of cases) {
      const chord = MT.theory.degreeToChord(key, item.degree);
      const parsed = MT.theory.parseChord(chord);
      assert.equal(MT.theory.pc(parsed.rootPc - rootPc), item.semitones, `${key} ${item.degree} root`);
      assert.equal(parsed.type, item.type);
      assert.deepEqual([...parsed.intervals], item.intervals);
      const minorDeg = MT.theory.parseChord(minor[item.minorIdx].name);
      assert.equal(parsed.rootPc, minorDeg.rootPc);
      assert.equal(parsed.type, minorDeg.type);
    }
    // IV と IVm は第3音が半音差（長6度→短6度）
    const majorIV = MT.theory.parseChord(MT.theory.degreeToChord(key, 'IV'));
    const minorIV = MT.theory.parseChord(MT.theory.degreeToChord(key, 'IVm'));
    assert.equal(MT.theory.pc(majorIV.rootPc + majorIV.intervals[1] - rootPc), 9);
    assert.equal(MT.theory.pc(minorIV.rootPc + minorIV.intervals[1] - rootPc), 8);
  }
});

test('all four secondary dominants are dominant sevenths resolving down a perfect fifth', () => {
  const secCases = [
    ['V/V', 'II7', 'V'],
    ['V/VIm', 'III7', 'VIm'],
    ['V/IV', 'I7', 'IV'],
    ['V/IIm', 'VI7', 'IIm']
  ];
  for (const key of logic.KEYS) {
    for (const [roleId, degree, destination] of secCases) {
      const domName = MT.theory.degreeToChord(key, degree);
      const destName = MT.theory.degreeToChord(key, destination);
      const dominant = MT.theory.parseChord(domName);
      const target = MT.theory.parseChord(destName);

      assert.equal(dominant.type, '7', `${key} ${roleId} is dominant 7th`);
      assert.deepEqual([...dominant.intervals], [0, 4, 7, 10]);
      assert.equal(MT.theory.pc(dominant.rootPc - target.rootPc), 7, `${key} ${roleId} resolves down P5`);
      assert.equal(MT.theory.intervalName(dominant.intervals[3] - dominant.intervals[1]).short, 'TT');

      for (let p = 0; p < 2; p++) {
        const round = logic.makeRound('secondary', p, MT.theory.makeRng(10 + p), {
          key,
          roleId,
          patternIndex: p
        });
        assert.equal(round.progression[round.targetIndex], domName);
        assert.equal(round.progression[round.targetIndex + 1], destName);
        assert.equal(logic.judgeRole(round, round.correctNum).ok, true);
      }
    }
  }
});

test('identify rounds hide the answer before catch, have one non-diatonic chord, and valid 4 options', () => {
  const identifyStages = logic.STAGES.filter((s) => s.kind === 'identify');
  for (const stage of identifyStages) {
    for (const roleId of stage.roles) {
      const round = logic.makeRound(stage.id, 0, MT.theory.makeRng(42), { key: 'C', roleId });
      const outsiders = round.progression.filter((chord) => !logic.isDiatonicChord(round.key, chord));
      assert.deepEqual([...outsiders], [round.chord]);
      assert.equal(round.progression[round.targetIndex], round.chord);
      assert.ok(round.targetIndex >= 1 && round.targetIndex <= 2);

      // キャッチ前の問題文に答えのコード名を先に出さないこと
      assert.equal(round.catchPrompt.includes(round.chord), false, 'catchPrompt must not leak chord');
      assert.equal(
        round.catchPrompt.includes(MT.theory.pretty(round.chord)),
        false,
        'catchPrompt must not leak pretty chord'
      );
      // キャッチ後の問題文にはキャッチしたコード名が入ること
      assert.equal(round.answerPrompt.includes(MT.theory.pretty(round.chord)), true);

      assert.equal(round.options.length, 4);
      assert.deepEqual(
        [...round.options.map((o) => o.code)],
        ['Digit1', 'Digit2', 'Digit3', 'Digit4']
      );
      assert.equal(round.options[round.correctNum - 1].roleId, roleId);
      assert.equal(logic.judgeRole(round, round.correctNum).ok, true);
      assert.equal(logic.judgeRole(round, 9).ok, false);
      for (const chord of round.progression) {
        assert.ok(MT.theory.parseChord(chord), `valid chord ${chord}`);
      }
    }
  }
});

test('modulation boss targets the new tonic and timing/score thresholds clear with stars', () => {
  for (const fromKey of logic.KEYS) {
    for (const mod of logic.MODULATIONS) {
      const round = logic.makeRound('boss-modulation', 0, MT.theory.makeRng(7), {
        fromKey,
        shift: mod.shift
      });
      const fromPc = MT.theory.parseChord(fromKey).rootPc;
      const toPc = MT.theory.parseChord(round.toKey).rootPc;
      assert.equal(MT.theory.pc(toPc - fromPc), mod.shift);
      assert.equal(MT.theory.pc(round.targetMidi), toPc);
      assert.ok(round.targetMidi >= 60 && round.targetMidi <= 71);
      assert.equal(logic.judgeBoss(round, round.targetMidi).ok, true);
      assert.equal(logic.judgeBoss(round, round.targetMidi + 12).ok, true);
      assert.equal(logic.judgeBoss(round, round.targetMidi + 1).ok, false);
      assert.equal(round.before.length, 4);
      assert.equal(round.after.length, 4);
      for (const c of round.before) {
        assert.equal(logic.isDiatonicChord(fromKey, c), true, `before ${c} in ${fromKey}`);
      }
      for (const c of round.after) {
        assert.equal(logic.isDiatonicChord(round.toKey, c), true, `after ${c} in ${round.toKey}`);
      }
    }
  }

  assert.equal(logic.judgeCatch(0.05), 'perfect');
  assert.equal(logic.judgeCatch(0.18), 'good');
  assert.equal(logic.judgeCatch(0.35), 'miss');
  assert.equal(MTG.judgeTiming(0.05, logic.CATCH_TIMING_WIN), 'perfect');
  assert.equal(MTG.judgeTiming(0.18, logic.CATCH_TIMING_WIN), 'good');
  assert.equal(MTG.judgeTiming(0.35, logic.CATCH_TIMING_WIN), 'miss');

  const score = MTG.createScore(logic.STAGES[0].hp);
  score.hit('perfect');
  score.hit('ok');
  assert.ok(MTG.stars(score.state().score, logic.maxScore('borrowed', 1), score.state().over) >= 1);
});
