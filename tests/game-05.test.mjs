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
const MTG = require(path.join(ROOT, 'assets', 'mt-game.js'));

function loadGame05Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '05-chords.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/05-chords.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/05-chords.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame05Logic, 'function');
  return sandbox.createGame05Logic(MT, MTG);
}

const logic = loadGame05Logic();

test('game-05 defines 5 stages ending with boss stage and valid unique chord pools', () => {
  assert.equal(logic.LESSON_NN, '05');
  assert.equal(logic.SIMUL_WINDOW_SEC, 0.25);
  assert.equal(logic.STAGES.length, 5);
  assert.deepEqual(
    [...logic.STAGES].map((s) => s.id),
    ['triad-mm', 'triad-color', 'sevenths', 'free-voicing', 'boss-ear']
  );
  assert.equal(logic.STAGES[4].boss, true);
  assert.equal(logic.STAGES[4].earOnly, true);
  assert.equal(logic.STAGES[0].boss, false);

  for (const stage of [...logic.STAGES]) {
    if (stage.earOnly) continue;
    const seenPcKeys = new Map();
    for (const name of [...stage.pool]) {
      const parsed = MT.theory.parseChord(name);
      assert.ok(parsed, `${stage.id} に不正なコード: ${name}`);
      const spec = logic.getChordSpec(name);
      assert.ok(spec, `${stage.id} の getChordSpec が null: ${name}`);
      assert.equal(spec.noteCount, spec.intervals.length);
      assert.ok(
        !seenPcKeys.has(spec.pcKey),
        `${stage.id} で構成音集合が重複: ${name} と ${seenPcKeys.get(spec.pcKey)}`
      );
      seenPcKeys.set(spec.pcKey, name);

      // MT.theory.chordNotes のピッチクラス集合と完全一致
      const theoryPcs = logic.normalizePcs(MT.theory.chordNotes(name, { octave: 4 }));
      assert.deepEqual([...spec.sortedPcs], [...theoryPcs], `構成音不一致: ${name}`);

      // ダブルシャープ・ダブルフラット・異名同音の不自然な綴りを含まない
      for (const n of [...spec.noteNames]) {
        assert.ok(!/##|bb/.test(n), `${stage.id}: 重記号 ${n} (${name})`);
        assert.ok(!/^(B#|E#|Cb|Fb)$/.test(n), `${stage.id}: 避けたい綴り ${n} (${name})`);
      }
    }
  }

  // BOSS プールも全組み合わせで理論・綴りがクリーン
  assert.equal(logic.BOSS_TYPE_ROOTS.length, 8);
  for (const entry of [...logic.BOSS_TYPE_ROOTS]) {
    for (const root of [...entry.roots]) {
      const name = root + entry.type;
      const spec = logic.getChordSpec(name);
      assert.ok(spec, `boss chord invalid: ${name}`);
      const theoryPcs = logic.normalizePcs(MT.theory.chordNotes(name, { octave: 4 }));
      assert.deepEqual([...spec.sortedPcs], [...theoryPcs], `boss 構成音不一致: ${name}`);
      for (const n of [...spec.noteNames]) {
        assert.ok(!/##|bb/.test(n), `boss: 重記号 ${n} (${name})`);
        assert.ok(!/^(B#|E#|Cb|Fb)$/.test(n), `boss: 避けたい綴り ${n} (${name})`);
      }
    }
  }
});

test('game-05 getChordSpec spells intervals and note names accurately across chord types', () => {
  const cases = [
    ['C',      ['C', 'E', 'G'],           [0, 4, 7]],
    ['Cm',     ['C', 'E♭', 'G'],          [0, 3, 7]],
    ['Cdim',   ['C', 'E♭', 'G♭'],         [0, 3, 6]],
    ['Caug',   ['C', 'E', 'G♯'],          [0, 4, 8]],
    ['Csus4',  ['C', 'F', 'G'],           [0, 5, 7]],
    ['G7',     ['G', 'B', 'D', 'F'],      [0, 4, 7, 10]],
    ['Cmaj7',  ['C', 'E', 'G', 'B'],      [0, 4, 7, 11]],
    ['Am7',    ['A', 'C', 'E', 'G'],      [0, 3, 7, 10]],
    ['Bm7b5',  ['B', 'D', 'F', 'A'],      [0, 3, 6, 10]],
    ['F#m7b5', ['F♯', 'A', 'C', 'E'],     [0, 3, 6, 10]],
    ['Bbmaj7', ['B♭', 'D', 'F', 'A'],     [0, 4, 7, 11]],
    ['Ebmaj7', ['E♭', 'G', 'B♭', 'D'],    [0, 4, 7, 11]],
    ['Cadd9',  ['C', 'E', 'G', 'D'],      [0, 4, 7, 14]],
    ['Fadd9',  ['F', 'A', 'C', 'G'],      [0, 4, 7, 14]]
  ];

  for (const [chord, expectedNames, expectedIntervals] of cases) {
    const spec = logic.getChordSpec(chord);
    assert.ok(spec, `spec missing for ${chord}`);
    assert.deepEqual([...spec.prettyNames], expectedNames, `綴り不一致: ${chord}`);
    assert.deepEqual([...spec.intervals], expectedIntervals, `半音数不一致: ${chord}`);
  }
});

test('game-05 judgeChordNotes accepts inversions and octave differences by pitch-class set', () => {
  const cSpec = logic.getChordSpec('C');
  // 基本形・転回形・オクターブ違い・重複音すべて正解
  const rootPos = logic.judgeChordNotes(cSpec, [60, 64, 67]);
  assert.equal(rootPos.ok, true);
  assert.equal(rootPos.voicing.inversion, 0);
  assert.equal(rootPos.voicing.label, '基本形');
  assert.equal(rootPos.identified, 'C');

  const inv1 = logic.judgeChordNotes(cSpec, [64, 67, 72]);
  assert.equal(inv1.ok, true);
  assert.equal(inv1.voicing.inversion, 1);
  assert.equal(inv1.voicing.label, '第1転回形');
  assert.equal(inv1.identified, 'C');

  const inv2 = logic.judgeChordNotes(cSpec, [55, 60, 64]);
  assert.equal(inv2.ok, true);
  assert.equal(inv2.voicing.inversion, 2);
  assert.equal(inv2.voicing.label, '第2転回形');

  // 2オクターブにまたがるオープンボイシング＋重複音
  const openC = logic.judgeChordNotes(cSpec, [48, 60, 67, 76]);
  assert.equal(openC.ok, true);
  assert.equal(openC.voicing.wide, true);

  // Cm を押すと不正解かつ MT.theory.identifyChord で Cm と識別される
  const wrongCm = logic.judgeChordNotes(cSpec, [60, 63, 67]);
  assert.equal(wrongCm.ok, false);
  assert.equal(wrongCm.hasWrong, true);
  assert.equal(wrongCm.identified, 'Cm');
  assert.deepEqual([...wrongCm.wrongPcs], [3]);
  assert.deepEqual([...wrongCm.missingPcs], [4]);

  // 転回形の Am7（C が最低音＝C6 と同じ集合）でも Am7 として正解になる
  const am7Spec = logic.getChordSpec('Am7');
  const am7Inv1 = logic.judgeChordNotes(am7Spec, [60, 64, 67, 69]);
  assert.equal(am7Inv1.ok, true);
  assert.equal(am7Inv1.voicing.inversion, 1);

  // 1音欠けは partial（不正解だが wrongPcs は空）
  const partial = logic.judgeChordNotes(am7Spec, [60, 64, 69]);
  assert.equal(partial.ok, false);
  assert.equal(partial.partial, true);
  assert.equal(partial.hasWrong, false);
  assert.deepEqual([...partial.missingPcs], [7]);
});

test('game-05 createChordBuffer judges simultaneous presses within 0.25s and sequential chords', () => {
  const cmaj7 = logic.getChordSpec('Cmaj7');
  const buf = logic.createChordBuffer({ simulWindow: 0.25 });

  // 0.25秒以内の同時押し → 即ヒット & simultaneous: true
  assert.equal(buf.push(cmaj7, 60, 1.00).status, 'building');
  assert.equal(buf.push(cmaj7, 64, 1.05).status, 'building');
  assert.equal(buf.push(cmaj7, 67, 1.12).status, 'building');
  const hitSimul = buf.push(cmaj7, 71, 1.20);
  assert.equal(hitSimul.status, 'hit');
  assert.equal(hitSimul.simultaneous, true);
  assert.ok(hitSimul.span <= 0.25);

  // すばやく順に押す（0.25秒超） → 完成でヒット & simultaneous: false
  assert.equal(buf.push(cmaj7, 60, 2.00).status, 'building');
  assert.equal(buf.push(cmaj7, 64, 2.35).status, 'building');
  assert.equal(buf.push(cmaj7, 67, 2.70).status, 'building');
  const hitSeq = buf.push(cmaj7, 71, 3.05);
  assert.equal(hitSeq.status, 'hit');
  assert.equal(hitSeq.simultaneous, false);
  assert.ok(hitSeq.span > 0.25);

  // 誤った和音（C7）を0.25秒以内に同時押し → 0.25秒経過後に1回のミスとしてまとめて判定
  assert.equal(buf.push(cmaj7, 60, 5.00).status, 'building');
  assert.equal(buf.push(cmaj7, 64, 5.03).status, 'building');
  assert.equal(buf.push(cmaj7, 67, 5.06).status, 'building');
  const pending = buf.push(cmaj7, 70, 5.09);
  assert.equal(pending.status, 'pending-wrong');
  assert.equal(buf.flush(cmaj7, 5.20), null, '0.25秒未満ではまだ確定しない');
  const missRes = buf.flush(cmaj7, 5.26);
  assert.ok(missRes, '0.25秒経過でミス確定');
  assert.equal(missRes.status, 'miss');
  assert.equal(missRes.judge.identified, 'C7');
  assert.equal(buf.snapshot().length, 0, 'ミス確定後にバッファがクリアされる');
});

test('game-05 makeDeck covers all stages, keeps playMidis in keyboard range, and avoids consecutive duplicates', () => {
  for (const stage of [...logic.STAGES]) {
    for (let seed = 1; seed <= 8; seed++) {
      const rng = MT.theory.makeRng(seed * 97 + stage.id.length);
      const deck = logic.makeDeck(stage.id, stage.count, rng);
      assert.equal(deck.length, stage.count);

      for (let i = 0; i < deck.length; i++) {
        const q = deck[i];
        assert.ok(q.label.length > 0);
        assert.ok(q.hint.length > 0);
        assert.ok(q.explain.length > 0);
        assert.equal(q.playMidis.length, q.spec.noteCount);

        for (const m of [...q.playMidis]) {
          assert.ok(m >= stage.from && m <= stage.to, `${stage.id}: 範囲外 MIDI ${m} (${q.chordName})`);
        }
        assert.equal(logic.judgeChordNotes(q.spec, [...q.playMidis]).ok, true);

        if (i > 0) {
          if (stage.id === 'boss-ear') {
            assert.notEqual(q.spec.type, deck[i - 1].spec.type, 'boss は同じタイプが連続しない');
          } else {
            assert.notEqual(q.chordName, deck[i - 1].chordName, `${stage.id}: 同じコードが連続しない`);
          }
        }
      }

      if (stage.id === 'triad-mm') {
        assert.ok([...deck].every((q) => q.spec.type === '' || q.spec.type === 'm'));
      }
      if (stage.id === 'triad-color') {
        assert.ok([...deck].every((q) => ['dim', 'aug', 'sus4'].includes(q.spec.type)));
      }
      if (stage.id === 'sevenths') {
        assert.ok([...deck].every((q) => q.spec.noteCount === 4));
      }
      if (stage.id === 'boss-ear') {
        assert.ok([...deck].every((q) => q.earOnly && q.label.endsWith('＋ ？')));
        const uniqTypes = new Set([...deck].map((q) => q.spec.type));
        assert.equal(uniqTypes.size, 8, 'boss は8つのコードタイプすべてを出題する');
      }
    }
  }
});

test('game-05 timing judgment, fall duration, and max score calculations are consistent', () => {
  assert.equal(logic.judgeHitKind(0.05, 0.7).kind, 'perfect');
  assert.equal(logic.judgeHitKind(0.25, 0.9).kind, 'perfect');
  assert.equal(logic.judgeHitKind(0.6, 0.4).kind, 'perfect');
  assert.equal(logic.judgeHitKind(0.6, 0.7).kind, 'ok');
  assert.equal(logic.judgeHitKind(1.5, 0.6).kind, 'ok');
  assert.equal(logic.judgeHitKind(1.5, 0.9).kind, 'good');

  for (const stage of [...logic.STAGES]) {
    const d0 = logic.calcFallDuration(stage.id, 0);
    const d5 = logic.calcFallDuration(stage.id, 5);
    const d99 = logic.calcFallDuration(stage.id, 99);
    assert.equal(d0, stage.baseFallSec);
    assert.ok(d5 < d0);
    assert.equal(d99, stage.minFallSec);
  }

  assert.equal(logic.calcMaxScore(1), 100);
  assert.equal(logic.calcMaxScore(4), 412);
});
