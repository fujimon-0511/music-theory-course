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

function loadGame07Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '07-progressions.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/07-progressions.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/07-progressions.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame07Logic, 'function');
  return sandbox.createGame07Logic(MT);
}

const logic = loadGame07Logic();

test('game-07 includes all 6 standard progressions from MT.theory.PROGRESSIONS', () => {
  assert.equal(logic.LESSON_NN, '07');
  assert.equal(logic.ALL_PROGS.length, 6);
  const expectedIds = ['oudou', 'canon', 'marusa', 'komuro', '1625', '251'];
  assert.deepEqual([...logic.ALL_PROG_IDS], expectedIds);

  const keyC = Object.fromEntries(
    logic.ALL_PROG_IDS.map((id) => [
      id,
      logic.expandProgression(id, 'C').map((c) => c.chord)
    ])
  );
  assert.deepEqual([...keyC.oudou],  ['Fmaj7', 'G7', 'Em7', 'Am']);
  assert.deepEqual([...keyC.canon],  ['C', 'G', 'Am', 'Em', 'F', 'C', 'F', 'G']);
  assert.deepEqual([...keyC.marusa], ['Fmaj7', 'E7', 'Am7', 'Gm7', 'C7']);
  assert.deepEqual([...keyC.komuro], ['Am', 'F', 'G', 'C']);
  assert.deepEqual([...keyC['1625']], ['C', 'Am', 'Dm', 'G']);
  assert.deepEqual([...keyC['251']],  ['Dm7', 'G7', 'C']);
});

test('game-07 every generated round expands valid chords and has exactly one correct answer', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let seed = 1; seed <= 10; seed++) {
      const rng = MT.theory.makeRng(seed * 73 + diff.length);
      const deck = logic.makeDeck(diff, logic.TOTAL_ROUNDS, rng);
      assert.equal(deck.length, logic.TOTAL_ROUNDS);

      for (let i = 0; i < deck.length; i++) {
        const round = logic.makeRound(i, rng, diff, deck[i]);
        assert.ok(round.prompt.length > 0);
        assert.ok(round.hint.length > 0);
        assert.ok(round.explain.length > 0);
        assert.ok(round.chords.length >= 3);

        for (const c of round.chords) {
          assert.ok(Array.isArray(c.notes) && c.notes.length >= 3, `invalid notes for ${c.chord}`);
          assert.equal(typeof c.bassMidi, 'number');
        }

        if (round.kind === 'quiz') {
          const expectedCount = diff === 'easy' ? 4 : 6;
          assert.equal(round.options.length, expectedCount);
          const uniqValues = new Set(round.options.map((o) => o.value));
          assert.equal(uniqValues.size, expectedCount, '選択肢の重複なし');

          const matches = round.options.filter((o) => logic.judgeAnswer(round, o.value).ok);
          assert.equal(matches.length, 1, `diff=${diff} seed=${seed} round=${i}`);
          assert.equal(matches[0].value, round.progId);
        } else {
          assert.equal(round.kind, 'order');
          assert.ok(diff !== 'easy', 'easy では並べ替えを出題しない');
          const expectedPoolLen = round.targetDegrees.length + (diff === 'hard' ? 2 : 0);
          assert.equal(round.cardPool.length, expectedPoolLen);

          // カードプール内のカード ID が一意で、すべてのカードに構成音がある
          const cardIds = new Set(round.cardPool.map((c) => c.cardId));
          assert.equal(cardIds.size, round.cardPool.length);
          for (const card of round.cardPool) {
            assert.ok(Array.isArray(card.notes) && card.notes.length >= 3);
          }

          // 正解列がちょうど一致し、ダミーを混ぜた列・順不同の列は不正解になる
          assert.equal(logic.judgeAnswer(round, [...round.targetDegrees]).ok, true);
          const wrongOrder = [...round.targetDegrees];
          for (let s = 1; s < wrongOrder.length; s++) {
            if (wrongOrder[s] !== wrongOrder[0]) {
              const tmp = wrongOrder[0];
              wrongOrder[0] = wrongOrder[s];
              wrongOrder[s] = tmp;
              break;
            }
          }
          assert.equal(logic.judgeAnswer(round, wrongOrder).ok, false);
          assert.equal(logic.judgeAnswer(round, []).ok, false);

          // 初期シャッフル状態がすでに正解と完全一致していない
          const headDegrees = round.cardPool.slice(0, round.targetDegrees.length).map((c) => c.degree);
          assert.notDeepEqual([...headDegrees], [...round.targetDegrees]);
        }
      }
    }
  }
});

test('game-07 makeDeck covers required progressions and modes per difficulty', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const rngE = MT.theory.makeRng(seed * 19);
    const easyDeck = logic.makeDeck('easy', logic.TOTAL_ROUNDS, rngE);
    assert.ok(easyDeck.every((d) => d.kind === 'quiz' && d.keyRoot === 'C'));
    assert.equal(new Set(easyDeck.map((d) => d.progId)).size, 6, 'easy は6進行すべてを含む');
    for (let i = 1; i < easyDeck.length; i++) {
      assert.notEqual(easyDeck[i].progId, easyDeck[i - 1].progId);
    }

    const rngN = MT.theory.makeRng(seed * 31);
    const normalDeck = logic.makeDeck('normal', logic.TOTAL_ROUNDS, rngN);
    const nQuiz = normalDeck.filter((d) => d.kind === 'quiz');
    const nOrder = normalDeck.filter((d) => d.kind === 'order');
    assert.equal(nQuiz.length, 6);
    assert.equal(nOrder.length, 4);
    assert.equal(new Set(nQuiz.map((d) => d.progId)).size, 6, 'normal quiz は6進行すべてを含む');
    assert.ok(nOrder.every((d) => d.keyRoot === 'C' && d.progId !== 'canon'));

    const rngH = MT.theory.makeRng(seed * 53);
    const hardDeck = logic.makeDeck('hard', logic.TOTAL_ROUNDS, rngH);
    const hQuiz = hardDeck.filter((d) => d.kind === 'quiz');
    const hOrder = hardDeck.filter((d) => d.kind === 'order');
    assert.equal(hQuiz.length, 5);
    assert.equal(hOrder.length, 5);
    assert.ok(hOrder.some((d) => d.progId === 'canon'), 'hard order はカノン進行を含む');
    assert.equal(new Set(hOrder.map((d) => d.progId)).size, 5);
  }
});

test('game-07 canon order accepts swapped duplicate I / IV degrees and rejects invalid sequences', () => {
  const rng = MT.theory.makeRng(99);
  const round = logic.makeRound(0, rng, 'hard', { kind: 'order', progId: 'canon', keyRoot: 'G' });
  assert.equal(round.targetDegrees.length, 8);
  assert.equal(round.cardPool.length, 10);

  // ダミーカードが正解度数と重複しない
  const targetSet = new Set(round.targetDegrees);
  const distractors = round.cardPool.filter((c) => c.isDistractor);
  assert.equal(distractors.length, 2);
  for (const d of distractors) {
    assert.equal(targetSet.has(d.degree), false, `ダミー ${d.degree} が正解度数と重複`);
  }

  assert.equal(
    logic.judgeAnswer(round, ['I', 'V', 'VIm', 'IIIm', 'IV', 'I', 'IV', 'V']).ok,
    true
  );
  assert.equal(
    logic.judgeAnswer(round, ['I', 'V', 'VIm', 'IIIm', 'IV', 'I', 'V', 'IV']).ok,
    false
  );
  assert.equal(
    logic.judgeAnswer(round, ['I', 'V', 'VIm', 'IIIm', 'IV', 'I', 'IV']).ok,
    false
  );
});

test('game-07 transposes correctly to key F and key G and works standalone', () => {
  const oudouF = logic.expandProgression('oudou', 'F').map((c) => c.chordPretty);
  const marusaG = logic.expandProgression('marusa', 'G').map((c) => c.chordPretty);
  assert.deepEqual([...oudouF], ['B♭maj7', 'C7', 'Am7', 'Dm']);
  assert.deepEqual([...marusaG], ['Cmaj7', 'B7', 'Em7', 'Dm7', 'G7']);

  const rng = MT.theory.makeRng(123);
  for (const diff of ['easy', 'normal', 'hard']) {
    const r = logic.makeRound(0, rng, diff);
    if (r.kind === 'quiz') {
      assert.equal(logic.judgeAnswer(r, r.progId).ok, true);
      assert.equal(logic.judgeAnswer(r, 'nonexistent').ok, false);
    } else {
      assert.equal(logic.judgeAnswer(r, [...r.targetDegrees]).ok, true);
    }
  }
});
