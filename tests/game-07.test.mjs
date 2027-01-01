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
  const html = fs.readFileSync(path.join(ROOT, 'games', '07-progressions.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'mt-game-logic script exists');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox);
  assert.equal(typeof sandbox.createGame07Logic, 'function');
  return sandbox.createGame07Logic(MT);
}

const logic = loadLogic();

test('defines six stages with HP gauge mode and boss quiz at the end', () => {
  assert.equal(logic.LESSON_NN, '07');
  assert.equal(logic.STAGES.length, 6);
  assert.deepEqual(
    [...logic.STAGES.map((s) => s.id)],
    ['basic', 'pop', 'canon', 'marusa', 'key-mix', 'boss']
  );
  assert.equal(logic.STAGES.at(-1).boss, true);
  assert.equal(logic.STAGES.at(-1).mode, 'boss-quiz');
  assert.ok(logic.STAGES.every((s) => s.goal && s.goal.length > 0));
  assert.ok(logic.STAGES.every((s) => s.hp && s.hp.maxHp === 100));
});

test('expands all six canonical progressions with accurate chords, degrees, notes, and intervals', () => {
  const expectedC = {
    oudou: ['Fmaj7', 'G7', 'Em7', 'Am'],
    canon: ['C', 'G', 'Am', 'Em', 'F', 'C', 'F', 'G'],
    marusa: ['Fmaj7', 'E7', 'Am7', 'Gm7', 'C7'],
    komuro: ['Am', 'F', 'G', 'C'],
    'one-six-two-five': ['C', 'Am', 'Dm', 'G'],
    'two-five': ['Dm7', 'G7', 'C']
  };

  for (const [id, expectedChords] of Object.entries(expectedC)) {
    const bars = logic.expandProgression(id, 'C');
    assert.deepEqual([...bars.map((b) => b.chord)], expectedChords, id);
    for (const bar of bars) {
      assert.ok(bar.degreeNum >= 1 && bar.degreeNum <= 7);
      const parsed = MT.theory.parseChord(bar.chord);
      assert.ok(parsed, bar.chord);
      assert.deepEqual([...bar.intervals], [...parsed.intervals]);
      assert.deepEqual([...bar.notes], [...MT.theory.chordNotes(bar.chord, { octave: 4 })]);
      assert.equal(MT.theory.pc(bar.rootMidi), parsed.rootPc);
      assert.equal(bar.bassMidi, bar.rootMidi - 12);
    }
  }

  // 度数番号の検証（丸サ進行のキー外コードも含む）
  assert.deepEqual([...logic.expandProgression('marusa', 'C').map((b) => b.degreeNum)], [4, 3, 6, 5, 1]);
  assert.deepEqual([...logic.expandProgression('oudou', 'C').map((b) => b.degreeNum)], [4, 5, 3, 6]);

  // 移調の正確さ（キー F・G）
  assert.deepEqual(
    [...logic.expandProgression('oudou', 'F').map((b) => b.chord)],
    ['Bbmaj7', 'C7', 'Am7', 'Dm']
  );
  assert.deepEqual(
    [...logic.expandProgression('marusa', 'G').map((b) => b.chord)],
    ['Cmaj7', 'B7', 'Em7', 'Dm7', 'G7']
  );
});

test('buildKeyGuide matches MT.theory diatonic chords for C and F', () => {
  const guideC = logic.buildKeyGuide('C');
  assert.equal(guideC.length, 7);
  assert.deepEqual([...guideC.map((g) => g.chord)], ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);

  const guideF = logic.buildKeyGuide('F');
  assert.deepEqual([...guideF.map((g) => g.chord)], ['F', 'Gm', 'Am', 'Bb', 'C', 'Dm', 'Edim']);
});

test('buildRhythmPlan and buildBossPlan respect quick mode and produce valid plans', () => {
  const quickMarusa = logic.buildRhythmPlan('marusa', true, MT.theory.makeRng(7));
  assert.ok(quickMarusa.bars.length >= 4 && quickMarusa.bars.length <= 6);
  assert.ok(quickMarusa.durationSec <= 11);
  assert.equal(quickMarusa.maxScore, logic.calcMaxScore(quickMarusa.bars.length));

  const fullCanon = logic.buildRhythmPlan('canon', false, MT.theory.makeRng(3));
  assert.equal(fullCanon.bars.length, 16);
  assert.ok(fullCanon.durationSec >= 25);

  const bossQuick = logic.buildBossPlan(true, MT.theory.makeRng(11));
  assert.equal(bossQuick.questions.length, 4);
  assert.ok(bossQuick.questions.every((q) => q.bars.length >= 3));

  const bossFull = logic.buildBossPlan(false, MT.theory.makeRng(11));
  assert.equal(bossFull.questions.length, 6);
  assert.equal(new Set(bossFull.questions.map((q) => q.progressionId)).size, 6);
});

test('judgeRhythmInput and judgeBossAnswer evaluate correctness and timing accurately', () => {
  const p = logic.judgeRhythmInput(4, 4, 0.04, MTG.judgeTiming);
  assert.equal(p.ok, true);
  assert.equal(p.kind, 'perfect');

  const g = logic.judgeRhythmInput(4, 4, -0.2, MTG.judgeTiming);
  assert.equal(g.ok, true);
  assert.equal(g.kind, 'good');

  const wrongDeg = logic.judgeRhythmInput(4, 5, 0.0, MTG.judgeTiming);
  assert.equal(wrongDeg.ok, false);
  assert.equal(wrongDeg.reason, 'wrong-degree');

  const late = logic.judgeRhythmInput(4, 4, 0.4, MTG.judgeTiming);
  assert.equal(late.ok, false);
  assert.equal(late.reason, 'late');

  const q = logic.buildBossPlan(false, MT.theory.makeRng(1)).questions[0];
  const fast = logic.judgeBossAnswer(q, q.progressionId, 1.5, false);
  assert.equal(fast.ok, true);
  assert.equal(fast.kind, 'perfect');
  assert.ok(fast.bonus > 0);

  const wrongBoss = logic.judgeBossAnswer(q, 'invalid-id', 1.0, false);
  assert.equal(wrongBoss.ok, false);
  assert.equal(wrongBoss.kind, 'miss');
});
