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

function loadGame04Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '04-scales.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/04-scales.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/04-scales.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame04Logic, 'function');
  return sandbox.createGame04Logic(MT);
}

const logic = loadGame04Logic();

test('game-04 metadata and keyboard range map 1-to-1 to 12 pitch classes', () => {
  assert.equal(logic.LESSON_NN, '04');
  assert.equal(logic.KEY_FROM, 60);
  assert.equal(logic.KEY_TO, 71);
  assert.equal(logic.KEY_TO - logic.KEY_FROM + 1, 12);
  assert.equal(logic.BUILD_ROUNDS, 8);
  assert.equal(logic.EAR_ROUNDS, 10);
});

test('game-04 key pools have valid spellings (each letter A-G once, no double accidentals)', () => {
  const diffs = ['easy', 'normal', 'hard'];
  for (const diff of diffs) {
    for (const item of logic.KEY_POOLS[diff]) {
      const spec = logic.getScaleSpec(item.root, item.scale);
      assert.equal(spec.names.length, 7);
      assert.equal(spec.pitchClasses.length, 7);
      assert.equal(new Set(spec.pitchClasses).size, 7);

      const letters = spec.names.map((n) => n[0]);
      assert.equal(new Set(letters).size, 7, `${item.root} ${item.scale}: ${spec.names.join(',')}`);

      for (const n of spec.names) {
        assert.ok(!n.includes('##') && !n.includes('bb'), `ダブル変化記号なし: ${item.root} ${item.scale} -> ${n}`);
      }
    }
  }
});

test('game-04 key signatures and relative keys match music theory', () => {
  assert.deepEqual([...logic.getKeySignatureInfo('C', 'major').accidentals], []);
  assert.deepEqual([...logic.getKeySignatureInfo('A', 'minor').accidentals], []);
  assert.deepEqual([...logic.getKeySignatureInfo('G', 'major').accidentals], ['F#']);
  assert.deepEqual([...logic.getKeySignatureInfo('D', 'major').accidentals], ['F#', 'C#']);
  assert.deepEqual([...logic.getKeySignatureInfo('F', 'major').accidentals], ['Bb']);
  assert.deepEqual([...logic.getKeySignatureInfo('Bb', 'major').accidentals], ['Bb', 'Eb']);
  assert.deepEqual([...logic.getKeySignatureInfo('C', 'minor').accidentals], ['Bb', 'Eb', 'Ab']);
  assert.deepEqual([...logic.getKeySignatureInfo('E', 'minor').accidentals], ['F#']);

  assert.equal(logic.getRelativeKey('C', 'major').root, 'A');
  assert.equal(logic.getRelativeKey('C', 'major').scale, 'minor');
  assert.equal(logic.getRelativeKey('F', 'major').root, 'D');
  assert.equal(logic.getRelativeKey('Eb', 'major').root, 'C');
  assert.equal(logic.getRelativeKey('A', 'minor').root, 'C');
  assert.equal(logic.getRelativeKey('E', 'minor').root, 'G');
  assert.equal(logic.getRelativeKey('Bb', 'minor').root, 'Db');
});

test('game-04 every build round has exactly one valid key per step', () => {
  const keys = [];
  for (let m = logic.KEY_FROM; m <= logic.KEY_TO; m++) keys.push(m);

  for (const diff of ['easy', 'normal', 'hard']) {
    for (let seed = 1; seed <= 8; seed++) {
      const rng = MT.theory.makeRng(seed * 73 + diff.length);
      const deck = logic.makeDeck('build', diff, logic.BUILD_ROUNDS, rng);
      assert.equal(deck.length, logic.BUILD_ROUNDS);

      for (let i = 1; i < deck.length; i++) {
        assert.notEqual(
          `${deck[i].root}:${deck[i].scale}`,
          `${deck[i - 1].root}:${deck[i - 1].scale}`,
          `連続重複: diff=${diff} seed=${seed} i=${i}`
        );
      }

      for (let i = 0; i < deck.length; i++) {
        const round = logic.makeRound(i, rng, 'build', diff, deck[i]);
        assert.equal(round.answerPcs.length, 7);
        assert.ok(round.prompt.length > 0);
        assert.ok(round.hint.length > 0);
        assert.ok(round.explain.length > 0);

        for (let step = 0; step < 7; step++) {
          const matches = keys.filter((m) => logic.judgeBuildTap(round, step, m).ok);
          assert.equal(matches.length, 1, `step=${step} diff=${diff} key=${deck[i].root} ${deck[i].scale}`);
          const res = logic.judgeBuildTap(round, step, matches[0]);
          assert.equal(res.isComplete, step === 6);
        }
      }
    }
  }
});

test('game-04 every ear round has exactly one valid answer and balanced deck', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let seed = 1; seed <= 8; seed++) {
      const rng = MT.theory.makeRng(seed * 109 + diff.length);
      const deck = logic.makeDeck('ear', diff, logic.EAR_ROUNDS, rng);
      assert.equal(deck.length, logic.EAR_ROUNDS);

      const majCount = deck.filter((d) => d.scale === 'major').length;
      const minCount = deck.filter((d) => d.scale === 'minor').length;
      assert.equal(majCount, 5);
      assert.equal(minCount, 5);

      for (let i = 0; i < deck.length; i++) {
        const round = logic.makeRound(i, rng, 'ear', diff, deck[i]);
        assert.equal(round.options.length, 2);
        assert.ok(round.phraseEvents.length >= 6);
        assert.ok(round.prompt.length > 0);
        assert.ok(round.hint.length > 0);
        assert.ok(round.explain.length > 0);

        const matches = [0, 1].filter((idx) => logic.judgeEarAnswer(round, idx).ok);
        assert.deepEqual([...matches], [round.answer]);
        assert.equal(round.options[round.answer].value, deck[i].scale);
      }
    }
  }
});
