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

function loadGame05Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '05-chords.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/05-chords.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/05-chords.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame05Logic, 'function');
  return sandbox.createGame05Logic(MT);
}

const logic = loadGame05Logic();

test('game-05 constants and chord pools are valid with unique pitch-class sets', () => {
  assert.equal(logic.LESSON_NN, '05');
  assert.equal(logic.KEY_FROM, 60);
  assert.equal(logic.KEY_TO, 71);
  assert.equal(logic.TOTAL_ROUNDS, 10);
  assert.equal(logic.EAR_TYPES.length, 7);
  assert.deepEqual(
    [...logic.EAR_TYPES].map((t) => t.id),
    ['M', 'm', '7', 'M7', 'm7', 'dim', 'sus4']
  );

  for (const [label, pool] of [['easy', logic.EASY_POOL], ['normal', logic.NORMAL_POOL]]) {
    const seenPcKeys = new Map();
    for (const name of pool) {
      const parsed = MT.theory.parseChord(name);
      assert.ok(parsed, `${label} pool に不正なコード: ${name}`);
      const spec = logic.getChordSpec(name);
      assert.ok(spec, `${label} pool の getChordSpec が null: ${name}`);
      assert.equal(spec.noteCount, spec.intervals.length);
      assert.ok(
        !seenPcKeys.has(spec.pcKey),
        `${label} pool で同じ構成音集合が重複: ${name} と ${seenPcKeys.get(spec.pcKey)}`
      );
      seenPcKeys.set(spec.pcKey, name);

      // MT.theory.chordNotes のピッチクラス集合と完全一致
      const theoryPcs = logic.normalizePcs(MT.theory.chordNotes(name, { octave: 4 }));
      assert.deepEqual([...spec.sortedPcs], [...theoryPcs], `構成音不一致: ${name}`);
    }
  }
});

test('game-05 getChordSpec spells notes accurately for sharp and flat chords', () => {
  const cases = [
    ['C',      ['C', 'E', 'G']],
    ['Cm',     ['C', 'E♭', 'G']],
    ['Cdim',   ['C', 'E♭', 'G♭']],
    ['Caug',   ['C', 'E', 'G♯']],
    ['Csus4',  ['C', 'F', 'G']],
    ['F#',     ['F♯', 'A♯', 'C♯']],
    ['F#m7',   ['F♯', 'A', 'C♯', 'E']],
    ['F#m7b5', ['F♯', 'A', 'C', 'E']],
    ['Bbmaj7', ['B♭', 'D', 'F', 'A']],
    ['Bb7',    ['B♭', 'D', 'F', 'A♭']],
    ['Ebmaj7', ['E♭', 'G', 'B♭', 'D']],
    ['Ebsus4', ['E♭', 'A♭', 'B♭']],
    ['Bm7b5',  ['B', 'D', 'F', 'A']],
    ['Faug',   ['F', 'A', 'C♯']]
  ];

  for (const [chord, expected] of cases) {
    const spec = logic.getChordSpec(chord);
    assert.ok(spec, `spec missing for ${chord}`);
    assert.deepEqual([...spec.prettyNames], expected, `綴り不一致: ${chord}`);
  }
});

test('game-05 every generated round has exactly one valid answer across all difficulties', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let seed = 1; seed <= 10; seed++) {
      const rng = MT.theory.makeRng(seed * 97 + diff.length);
      const deck = logic.makeDeck(diff, logic.TOTAL_ROUNDS, rng);
      assert.equal(deck.length, logic.TOTAL_ROUNDS);

      for (let i = 0; i < deck.length; i++) {
        const round = logic.makeRound(i, rng, diff, deck[i]);
        assert.ok(round.prompt.length > 0);
        assert.ok(round.hint.length > 0);
        assert.ok(round.explain.length > 0);

        if (diff === 'hard') {
          assert.equal(round.mode, 'ear');
          const matches = [...round.options].filter((o) => logic.judgeEarAnswer(round, o.value).ok);
          assert.deepEqual(matches.map((m) => m.value), [round.answerType]);
          assert.equal(round.options.length, 7);
        } else {
          assert.equal(round.mode, 'build');
          // 正解の鍵盤セット（順番を逆にしても OK）
          const reversed = [...round.answerKeyMidis].reverse();
          const okRes = logic.judgeBuildAnswer(round, reversed);
          assert.equal(okRes.ok, true, `diff=${diff} seed=${seed} round=${i} chord=${round.chordName}`);
          assert.equal(okRes.missingPcs.length, 0);
          assert.equal(okRes.wrongPcs.length, 0);

          // 1音欠け → 不正解
          const missingOne = round.answerKeyMidis.slice(0, -1);
          assert.equal(logic.judgeBuildAnswer(round, missingOne).ok, false);

          // 1音余分 → 不正解
          const extraMidi = [...Array(12).keys()]
            .map((p) => logic.KEY_FROM + p)
            .find((m) => !round.answerPcs.includes(MT.theory.pc(m)));
          assert.equal(logic.judgeBuildAnswer(round, [...round.answerKeyMidis, extraMidi]).ok, false);

          // 1音差し替え → どれを選んでも不正解
          for (let p = 0; p < 12; p++) {
            if (round.answerPcs.includes(p)) continue;
            const swapped = [...round.answerKeyMidis.slice(0, -1), logic.KEY_FROM + p];
            const res = logic.judgeBuildAnswer(round, swapped);
            assert.equal(res.ok, false, `置換で正解になってはいけない: ${round.chordName}`);
            assert.equal(res.wrongPcs.length, 1);
            assert.equal(res.missingPcs.length, 1);
          }
        }
      }
    }
  }
});

test('game-05 makeDeck avoids consecutive duplicates and covers expected types', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const rng = MT.theory.makeRng(seed * 131);

    const easyDeck = logic.makeDeck('easy', logic.TOTAL_ROUNDS, rng);
    assert.equal(easyDeck.length, logic.TOTAL_ROUNDS);
    for (let i = 1; i < easyDeck.length; i++) {
      assert.notEqual(easyDeck[i].chordName, easyDeck[i - 1].chordName);
    }

    const normalDeck = logic.makeDeck('normal', logic.TOTAL_ROUNDS, rng);
    assert.equal(normalDeck.length, logic.TOTAL_ROUNDS);
    for (let i = 1; i < normalDeck.length; i++) {
      assert.notEqual(normalDeck[i].chordName, normalDeck[i - 1].chordName);
    }
    const seventhCount = [...normalDeck].filter((d) => MT.theory.parseChord(d.chordName).intervals.length === 4).length;
    assert.ok(seventhCount >= 4, `normal はセブンスを4問以上含む: got ${seventhCount}`);

    const hardDeck = logic.makeDeck('hard', logic.TOTAL_ROUNDS, rng);
    assert.equal(hardDeck.length, logic.TOTAL_ROUNDS);
    for (let i = 1; i < hardDeck.length; i++) {
      assert.notEqual(hardDeck[i].typeId, hardDeck[i - 1].typeId);
    }
    const uniqTypes = new Set([...hardDeck].map((d) => d.typeId));
    assert.equal(uniqTypes.size, 7, 'hard は7つのコードタイプすべてを1回以上含む');
  }
});

test('game-05 makeRound works standalone without deckItem', () => {
  const rng = MT.theory.makeRng(42);
  for (const diff of ['easy', 'normal', 'hard']) {
    const r = logic.makeRound(0, rng, diff);
    if (diff === 'hard') {
      assert.equal(logic.judgeEarAnswer(r, r.answerType).ok, true);
    } else {
      assert.equal(logic.judgeBuildAnswer(r, r.answerKeyMidis).ok, true);
    }
  }
});

test('game-05 judgeBuildAnswer handles invalid inputs gracefully', () => {
  const round = logic.makeRound(0, MT.theory.makeRng(7), 'easy', { chordName: 'C' });
  assert.equal(logic.judgeBuildAnswer(round, []).ok, false);
  assert.equal(logic.judgeBuildAnswer(round, null).ok, false);
  assert.equal(logic.judgeBuildAnswer(round, [60, 64, 67]).ok, true);
  assert.equal(logic.judgeBuildAnswer(round, [48, 52, 55]).ok, true);
  assert.equal(logic.judgeBuildAnswer(round, [60, 63, 67]).ok, false);
});
