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

function loadGame06Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '06-diatonic.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/06-diatonic.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/06-diatonic.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame06Logic, 'function');
  return sandbox.createGame06Logic(MT);
}

const logic = loadGame06Logic();

test('game-06 constants and basic metadata match SPEC', () => {
  assert.equal(logic.LESSON_NN, '06');
  assert.equal(logic.TOTAL_ROUNDS, 10);
  assert.deepEqual([...logic.EASY_KEYS], ['C', 'G', 'F']);
  assert.deepEqual([...logic.HARD_DEGREES], ['I', 'IV', 'V', 'VIm']);
  assert.equal(logic.DIFFICULTIES.length, 3);
});

test('game-06 every generated round has 4 unique options and exactly one correct answer', () => {
  const diffs = ['easy', 'normal', 'hard'];
  for (const diff of diffs) {
    for (let seed = 1; seed <= 12; seed++) {
      const rng = MT.theory.makeRng(seed * 97 + diff.length * 13);
      const deck = logic.makeDeck(diff, logic.TOTAL_ROUNDS, rng);
      assert.equal(deck.length, logic.TOTAL_ROUNDS);

      for (let i = 0; i < deck.length; i++) {
        const round = logic.makeRound(i, rng, diff, deck[i]);
        assert.equal(round.options.length, 4, `diff=${diff} seed=${seed} round=${i}`);
        assert.ok(round.prompt.length > 0);
        assert.ok(round.hint.length > 0);
        assert.ok(round.explain.length > 0);
        assert.equal(round.strip.length, 7);
        assert.equal(round.strip.filter((c) => c.isTarget).length, 1);

        const values = round.options.map((o) => o.value);
        const labels = round.options.map((o) => o.label);
        assert.equal(new Set(values).size, 4, `選択肢 value の重複: ${values.join(',')}`);
        assert.equal(new Set(labels).size, 4, `選択肢 label の重複: ${labels.join(',')}`);

        const matches = round.options.filter((o) => logic.judgeAnswer(round, o.value).ok);
        assert.equal(matches.length, 1, `正解数が1でない: diff=${diff} seed=${seed} round=${i}`);
        assert.equal(matches[0].value, round.answerValue);

        // MT.theory との整合チェック
        const diatonic = MT.theory.diatonicChords(round.key, round.scale, { seventh: round.seventh });
        assert.equal(diatonic[round.degIdx].name, round.chordName);
        assert.equal(MT.theory.chordToDegree(round.key, round.chordName), round.degree);

        if (diff === 'easy') {
          assert.ok(logic.EASY_KEYS.includes(round.key));
          assert.equal(round.scale, 'major');
          assert.equal(round.seventh, false);
        }

        if (diff === 'hard') {
          assert.equal(round.mode, 'ear');
          assert.equal(round.scale, 'major');
          assert.equal(round.seventh, false);
          assert.ok(logic.HARD_DEGREES.includes(round.degree));
          assert.deepEqual([...values], ['I', 'IV', 'V', 'VIm']);
          assert.equal(round.earProgression.length, 4);
          assert.ok(round.tonicNotes.length >= 3);
          assert.ok(round.targetNotes.length >= 3);
        }
      }
    }
  }
});

test('game-06 makeDeck balances modes/degrees and avoids consecutive conflicts', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const rng = MT.theory.makeRng(seed * 149);

    const easyDeck = logic.makeDeck('easy', logic.TOTAL_ROUNDS, rng);
    assert.ok(easyDeck.some((d) => d.mode === 'degToChord'));
    assert.ok(easyDeck.some((d) => d.mode === 'chordToDeg'));
    for (let i = 1; i < easyDeck.length; i++) {
      const a = easyDeck[i - 1];
      const b = easyDeck[i];
      assert.ok(!(a.key === b.key && a.scale === b.scale && a.degree === b.degree && a.seventh === b.seventh));
    }

    const normalDeck = logic.makeDeck('normal', logic.TOTAL_ROUNDS, rng);
    assert.ok(normalDeck.some((d) => d.scale === 'major'));
    assert.ok(normalDeck.some((d) => d.scale === 'minor'));
    assert.ok(normalDeck.some((d) => d.seventh === true));
    assert.ok(normalDeck.some((d) => d.seventh === false));

    const hardDeck = logic.makeDeck('hard', logic.TOTAL_ROUNDS, rng);
    for (let i = 1; i < hardDeck.length; i++) {
      assert.notEqual(hardDeck[i].degree, hardDeck[i - 1].degree, `hard で連続重複: seed=${seed} idx=${i}`);
    }
    const hardUniq = new Set(hardDeck.map((d) => d.degree));
    assert.equal(hardUniq.size, 4, 'hard は I・IV・V・VIm をすべて含む');
  }
});

test('game-06 makeRound works standalone without deckItem and voicedChordNotes stay ascending above tonic', () => {
  const rng = MT.theory.makeRng(777);
  for (const diff of ['easy', 'normal', 'hard']) {
    const r = logic.makeRound(0, rng, diff);
    assert.equal(r.options.length, 4);
    assert.ok(logic.judgeAnswer(r, r.answerValue).ok);
    assert.equal(logic.judgeAnswer(r, '__invalid__').ok, false);
  }

  for (const key of logic.HARD_KEYS) {
    const tonicMidi = logic.getTonicMidi(key);
    const list = MT.theory.diatonicChords(key, 'major', { seventh: false });
    for (const item of list) {
      const voiced = logic.voicedChordNotes(key, item.name);
      assert.ok(voiced.length === 3);
      assert.ok(voiced[0] >= tonicMidi && voiced[0] < tonicMidi + 12, `key=${key} chord=${item.name} root=${voiced[0]} tonic=${tonicMidi}`);
    }
  }
});

test('game-06 exact degree and chord checks for representative keys', () => {
  assert.equal(logic.formatChordName('F#dim'), 'F♯dim');
  assert.equal(logic.formatChordName('Bm7b5'), 'Bm7(♭5)');
  assert.deepEqual([...logic.getChordSpellings('Bm', 'G', 'major', false)], ['B', 'D', 'F♯']);
  assert.deepEqual([...logic.getChordSpellings('Bb', 'F', 'major', false)], ['B♭', 'D', 'F']);
  assert.deepEqual([...logic.getChordSpellings('Bm7b5', 'C', 'major', true)], ['B', 'D', 'F', 'A']);

  const gIV = logic.makeRound(0, MT.theory.makeRng(1), 'easy', {
    key: 'G', scale: 'major', seventh: false, mode: 'degToChord', degIdx: 3, degree: 'IV', chordName: 'C'
  });
  assert.equal(gIV.answerValue, 'C');
  assert.equal(gIV.answerLabel, 'C');
  assert.equal(gIV.fnInfo.id, 'SD');

  const cAm = logic.makeRound(1, MT.theory.makeRng(2), 'easy', {
    key: 'C', scale: 'major', seventh: false, mode: 'chordToDeg', degIdx: 5, degree: 'VIm', chordName: 'Am'
  });
  assert.equal(cAm.answerValue, 'VIm');
  assert.equal(cAm.answerLabel, 'VIm');
  assert.equal(cAm.fnInfo.id, 'T');

  const aMinF = logic.makeRound(2, MT.theory.makeRng(3), 'normal', {
    key: 'A', scale: 'minor', seventh: false, mode: 'chordToDeg', degIdx: 5, degree: '♭VI', chordName: 'F'
  });
  assert.equal(aMinF.answerValue, '♭VI');
  assert.equal(aMinF.fnInfo, null);
});
