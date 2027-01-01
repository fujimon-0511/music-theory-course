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

function loadGame01Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '01-notes.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/01-notes.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/01-notes.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame01Logic, 'function');
  return sandbox.createGame01Logic(MT);
}

const logic = loadGame01Logic();

test('game-01 key range covers C4 (60) to C5 (72) with 8 white and 5 black keys', () => {
  assert.equal(logic.LESSON_NN, '01');
  assert.equal(logic.KEY_FROM, 60);
  assert.equal(logic.KEY_TO, 72);
  assert.equal(logic.ALL_MIDIS.length, 13);
  assert.equal(logic.WHITE_MIDIS.length, 8);
  assert.equal(logic.BLACK_MIDIS.length, 5);
  assert.deepEqual([...logic.WHITE_MIDIS], [60, 62, 64, 65, 67, 69, 71, 72]);
  assert.deepEqual([...logic.BLACK_MIDIS], [61, 63, 66, 68, 70]);
});

test('game-01 every generated round has exactly one valid answer on the keyboard', () => {
  const diffs = ['easy', 'normal', 'hard'];
  for (const diff of diffs) {
    for (let seed = 1; seed <= 10; seed++) {
      const rng = MT.theory.makeRng(seed * 97 + diff.length);
      const deck = logic.makeDeck(diff, logic.TOTAL_ROUNDS, rng);
      assert.equal(deck.length, logic.TOTAL_ROUNDS);

      for (let i = 0; i < deck.length; i++) {
        const round = logic.makeRound(i, rng, diff, deck[i]);
        assert.ok(round.answerMidi >= logic.KEY_FROM && round.answerMidi <= logic.KEY_TO);
        assert.ok(round.prompt.length > 0);
        assert.ok(round.hint.length > 0);
        assert.ok(round.explain.length > 0);

        const matches = logic.ALL_MIDIS.filter((m) => logic.judgeAnswer(round, m).ok);
        assert.deepEqual([...matches], [round.answerMidi], `diff=${diff} seed=${seed} round=${i}`);

        if (diff === 'easy') {
          assert.equal(logic.isBlackMidi(round.answerMidi), false);
        }
      }
    }
  }
});

test('game-01 makeDeck avoids consecutive duplicate notes and covers expected pools', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let seed = 1; seed <= 15; seed++) {
      const rng = MT.theory.makeRng(seed * 131);
      const deck = logic.makeDeck(diff, logic.TOTAL_ROUNDS, rng);
      assert.equal(deck.length, logic.TOTAL_ROUNDS);

      for (let i = 1; i < deck.length; i++) {
        assert.notEqual(
          deck[i].midi,
          deck[i - 1].midi,
          `連続重複を検出: diff=${diff} seed=${seed} index=${i}`
        );
      }

      if (diff === 'easy') {
        const uniq = new Set(deck.map((d) => d.midi));
        assert.equal(uniq.size, logic.WHITE_MIDIS.length, 'easy は白鍵8種をすべて含む');
      }

      if (diff === 'normal') {
        const blacks = deck.filter((d) => logic.isBlackMidi(d.midi));
        const uniqBlacks = new Set(blacks.map((d) => d.midi));
        assert.equal(uniqBlacks.size, logic.BLACK_MIDIS.length, 'normal は黒鍵5種をすべて含む');
        assert.ok(blacks.some((d) => d.useFlat === false), 'normal は ♯ 表記を含む');
        assert.ok(blacks.some((d) => d.useFlat === true), 'normal は ♭ 表記を含む');
      }

      if (diff === 'hard') {
        const uniq = new Set(deck.map((d) => d.midi));
        assert.equal(uniq.size, logic.TOTAL_ROUNDS, 'hard は10問すべて異なる音');
      }
    }
  }
});

test('game-01 makeRound works standalone without deckItem and handles enharmonics', () => {
  const rng = MT.theory.makeRng(42);
  for (const diff of ['easy', 'normal', 'hard']) {
    const r = logic.makeRound(0, rng, diff);
    assert.ok(logic.judgeAnswer(r, r.answerMidi).ok);
  }

  const sharpRound = logic.makeRound(0, rng, 'normal', { midi: 61, useFlat: false });
  const flatRound = logic.makeRound(1, rng, 'normal', { midi: 61, useFlat: true });
  assert.equal(sharpRound.targetMain, 'C♯4');
  assert.equal(flatRound.targetMain, 'D♭4');
  assert.equal(sharpRound.answerMidi, 61);
  assert.equal(flatRound.answerMidi, 61);
  assert.equal(logic.judgeAnswer(sharpRound, 61).ok, true);
  assert.equal(logic.judgeAnswer(flatRound, 61).ok, true);
  assert.equal(logic.judgeAnswer(flatRound, 60).ok, false);
  assert.equal(logic.judgeAnswer(flatRound, 60).semitoneDiff, -1);
  assert.equal(logic.judgeAnswer(flatRound, 62).semitoneDiff, 1);
});

test('game-01 calcTimeBonus bounds and correctness', () => {
  assert.equal(logic.calcTimeBonus(0, 10, true), 50);
  assert.equal(logic.calcTimeBonus(5000, 10, true), 25);
  assert.equal(logic.calcTimeBonus(10000, 10, true), 0);
  assert.equal(logic.calcTimeBonus(15000, 10, true), 0);
  assert.equal(logic.calcTimeBonus(1000, 10, false), 0);
  assert.equal(logic.calcTimeBonus(-500, 10, true), 50);
});
