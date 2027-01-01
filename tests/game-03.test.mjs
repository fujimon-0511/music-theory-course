import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MT = require(path.join(ROOT, 'assets', 'mt-core.js'));

function loadGame03Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '03-intervals.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/03-intervals.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/03-intervals.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame03Logic, 'function');
  return sandbox.createGame03Logic(MT);
}

const logic = loadGame03Logic();

test('game-03 difficulty pools match SPEC 5 intervals', () => {
  assert.equal(logic.LESSON_NN, '03');
  assert.equal(logic.TOTAL_ROUNDS, 10);

  const easy = logic.getDifficultyConfig('easy');
  const normal = logic.getDifficultyConfig('normal');
  const hard = logic.getDifficultyConfig('hard');

  assert.deepEqual([...easy.pool], [4, 7, 12]);
  assert.equal(easy.optionCount, 3);
  assert.deepEqual([...easy.baseMidis], [60]);

  assert.deepEqual([...normal.pool], [3, 4, 5, 7, 8, 9]);
  assert.equal(normal.optionCount, 6);

  assert.deepEqual([...hard.pool], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(hard.optionCount, 4);
});

test('game-03 every generated round has exactly one correct option and fits keyboard range', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const cfg = logic.getDifficultyConfig(diff);
    for (let seed = 1; seed <= 12; seed++) {
      const rng = MT.theory.makeRng(seed * 101 + diff.length);
      const deck = logic.makeDeck(diff, logic.TOTAL_ROUNDS, rng);
      assert.equal(deck.length, logic.TOTAL_ROUNDS);

      for (let i = 0; i < deck.length; i++) {
        const round = logic.makeRound(i, rng, diff, deck[i]);
        assert.equal(round.highMidi - round.lowMidi, round.semitones);
        assert.ok(round.lowMidi >= round.keyFrom && round.highMidi <= round.keyTo);
        assert.equal(round.options.length, cfg.optionCount);
        assert.ok(round.prompt.length > 0);
        assert.ok(round.hint.length > 0);
        assert.ok(round.explain.length > 0);
        assert.ok(cfg.pool.includes(round.semitones));

        // 選択肢の重複がないこと
        const optVals = round.options.map((o) => o.value);
        assert.equal(new Set(optVals).size, optVals.length, '選択肢に重複がありません');

        // 正解がちょうど1つであること
        const matches = round.options.filter((o) => logic.judgeAnswer(round, o.value).ok);
        assert.deepEqual(
          [...matches.map((m) => m.value)],
          [round.answer],
          `diff=${diff} seed=${seed} round=${i}`
        );
        assert.equal(round.options[round.answerIndex].value, round.answer);

        // 基準音・相手音と再生方向の整合
        if (round.direction === 'down') {
          assert.equal(round.firstMidi, round.highMidi);
          assert.equal(round.secondMidi, round.lowMidi);
          assert.equal(round.anchorMidi, round.highMidi);
        } else {
          assert.equal(round.firstMidi, round.lowMidi);
          assert.equal(round.secondMidi, round.highMidi);
          assert.equal(round.anchorMidi, round.lowMidi);
        }
      }
    }
  }
});

test('game-03 makeDeck avoids consecutive duplicate intervals and covers expected pools', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let seed = 1; seed <= 15; seed++) {
      const rng = MT.theory.makeRng(seed * 173);
      const deck = logic.makeDeck(diff, logic.TOTAL_ROUNDS, rng);
      assert.equal(deck.length, logic.TOTAL_ROUNDS);

      for (let i = 1; i < deck.length; i++) {
        assert.notEqual(
          deck[i].semitones,
          deck[i - 1].semitones,
          `連続重複を検出: diff=${diff} seed=${seed} index=${i}`
        );
      }

      const uniq = new Set(deck.map((d) => d.semitones));
      if (diff === 'easy') {
        assert.equal(uniq.size, 3, 'easy は3種すべて含む');
      } else if (diff === 'normal') {
        assert.equal(uniq.size, 6, 'normal は6種すべて含む');
        const dirs = new Set(deck.map((d) => d.direction));
        assert.ok(dirs.has('up') && dirs.has('harmonic'), 'normal は順番・同時を含む');
      } else {
        assert.equal(uniq.size, logic.TOTAL_ROUNDS, 'hard は10問すべて異なる音程');
        const dirs = new Set(deck.map((d) => d.direction));
        assert.ok(dirs.has('up') && dirs.has('down') && dirs.has('harmonic'), 'hard は上行・下行・同時を含む');
      }
    }
  }
});

test('game-03 makeRound works standalone and judgeAnswer reports semitone difference', () => {
  const rng = MT.theory.makeRng(77);
  for (const diff of ['easy', 'normal', 'hard']) {
    const r = logic.makeRound(0, rng, diff);
    assert.ok(logic.judgeAnswer(r, r.answer).ok);
  }

  const cToEb = logic.makeRound(0, rng, 'normal', { semitones: 3, baseMidi: 60, direction: 'up' });
  assert.equal(cToEb.lowName, 'C4');
  assert.equal(cToEb.highName, 'E♭4');
  assert.equal(cToEb.interval.short, 'm3');
  assert.equal(logic.judgeAnswer(cToEb, 3).ok, true);
  assert.equal(logic.judgeAnswer(cToEb, 4).ok, false);
  assert.equal(logic.judgeAnswer(cToEb, 4).semitoneDiff, 1);
  assert.equal(logic.judgeAnswer(cToEb, 99).ok, false);

  const cToFs = logic.makeRound(1, rng, 'hard', { semitones: 6, baseMidi: 60, direction: 'harmonic' });
  assert.equal(cToFs.lowName, 'C4');
  assert.equal(cToFs.highName, 'F♯4');
  assert.equal(cToFs.interval.short, 'TT');
  assert.equal(logic.judgeAnswer(cToFs, 6).ok, true);

  const fToBb = logic.makeRound(2, rng, 'normal', { semitones: 5, baseMidi: 65, direction: 'up' });
  assert.equal(fToBb.lowName, 'F4');
  assert.equal(fToBb.highName, 'B♭4');

  const gDownC = logic.makeRound(3, rng, 'hard', { semitones: 7, baseMidi: 60, direction: 'down' });
  assert.equal(gDownC.anchorName, 'G4');
  assert.equal(gDownC.targetName, 'C4');
  assert.equal(gDownC.firstMidi, 67);
  assert.equal(gDownC.secondMidi, 60);
});

test('game-03 calcTimeBonus bounds and correctness', () => {
  assert.equal(logic.calcTimeBonus(0, 12, true), 50);
  assert.equal(logic.calcTimeBonus(6000, 12, true), 25);
  assert.equal(logic.calcTimeBonus(12000, 12, true), 0);
  assert.equal(logic.calcTimeBonus(20000, 12, true), 0);
  assert.equal(logic.calcTimeBonus(1000, 12, false), 0);
  assert.equal(logic.calcTimeBonus(-500, 12, true), 50);
});
