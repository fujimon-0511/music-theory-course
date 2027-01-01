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

test('game-03 defines 5 stages matching SPEC 6.2 with boss ear stage at the end', () => {
  assert.equal(logic.LESSON_NN, '03');
  assert.equal(logic.STAGES.length, 5);
  assert.deepEqual(
    [...logic.STAGES.map((s) => s.id)],
    ['basic', 'core', 'wide', 'all', 'boss-ear']
  );

  assert.deepEqual([...logic.getStage('basic').pool], [4, 7, 12]);
  assert.deepEqual([...logic.getStage('core').pool], [3, 4, 5, 7]);
  assert.deepEqual([...logic.getStage('wide').pool], [8, 9, 10, 11]);
  assert.deepEqual([...logic.getStage('all').pool], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual([...logic.getStage('boss-ear').pool], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

  assert.equal(logic.STAGES[4].boss, true);
  assert.equal(logic.STAGES[4].earOnly, true);
  for (let i = 0; i < 4; i++) {
    assert.equal(logic.STAGES[i].boss, false);
    assert.equal(logic.STAGES[i].earOnly, false);
  }
});

test('game-03 spellPair spells intervals accurately by degree and round-trips via MT.theory.noteToMidi', () => {
  // 代表的な音程どおりの綴り（異名同音の誤りを防ぐ）
  const eM3 = logic.spellPair(64, 4); // E4 + 長3度 = G♯4（A♭4 ではない）
  assert.equal(eM3.low, 'E4');
  assert.equal(eM3.high, 'G♯4');

  const cm3 = logic.spellPair(60, 3); // C4 + 短3度 = E♭4（D♯4 ではない）
  assert.equal(cm3.low, 'C4');
  assert.equal(cm3.high, 'E♭4');

  const fP4 = logic.spellPair(65, 5); // F4 + 完全4度 = B♭4（A♯4 ではない）
  assert.equal(fP4.low, 'F4');
  assert.equal(fP4.high, 'B♭4');

  const cTT = logic.spellPair(60, 6); // C4 + 増4度 = F♯4
  assert.equal(cTT.low, 'C4');
  assert.equal(cTT.high, 'F♯4');

  const fTT = logic.spellPair(65, 6); // F4 + 増4度 = B4
  assert.equal(fTT.low, 'F4');
  assert.equal(fTT.high, 'B4');

  const bTT = logic.spellPair(59, 6); // B3 + 減5度 = F4（E♯4 を避ける）
  assert.equal(bTT.low, 'B3');
  assert.equal(bTT.high, 'F4');

  const dbM3 = logic.spellPair(61, 4); // D♭4 + 長3度 = F4（C♯4→E♯4 を避ける）
  assert.equal(dbM3.low, 'D♭4');
  assert.equal(dbM3.high, 'F4');

  const csM3Minor = logic.spellPair(61, 3); // C♯4 + 短3度 = E4（D♭4→F♭4 を避ける）
  assert.equal(csM3Minor.low, 'C♯4');
  assert.equal(csM3Minor.high, 'E4');

  const cP8 = logic.spellPair(60, 12);
  assert.equal(cP8.low, 'C4');
  assert.equal(cP8.high, 'C5');

  const cP1 = logic.spellPair(60, 0);
  assert.equal(cP1.low, 'C4');
  assert.equal(cP1.high, 'C4');

  // 鍵盤範囲内の全組み合わせで noteToMidi が元の MIDI 番号と一致する
  const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const LETTER_DIFF = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6, 7];
  for (let low = logic.KEY_FROM; low <= 69; low++) {
    for (let semi = 0; semi <= 12; semi++) {
      if (low + semi > logic.KEY_TO) continue;
      const pair = logic.spellPair(low, semi);
      assert.equal(
        MT.theory.noteToMidi(pair.low),
        low,
        `low round-trip failed: low=${low} semi=${semi} -> ${pair.low}`
      );
      assert.equal(
        MT.theory.noteToMidi(pair.high),
        low + semi,
        `high round-trip failed: low=${low} semi=${semi} -> ${pair.high}`
      );

      // 度数の文字間隔が音程どおりであること（トライトーンは増4度=3文字差または減5度=4文字差）
      const lowIdx = LETTERS.indexOf(pair.low.charAt(0));
      const highIdx = LETTERS.indexOf(pair.high.charAt(0));
      const actualLetterDiff = ((highIdx - lowIdx) + 7) % 7;
      if (semi === 6) {
        assert.ok(
          actualLetterDiff === 3 || actualLetterDiff === 4,
          `tritone degree letter mismatch: low=${low} ${pair.low}->${pair.high}`
        );
      } else {
        assert.equal(
          actualLetterDiff,
          LETTER_DIFF[semi] % 7,
          `degree letter mismatch: low=${low} semi=${semi} ${pair.low}->${pair.high}`
        );
      }
    }
  }
});

test('game-03 makeDeck covers stage pools, stays in keyboard range, and avoids consecutive duplicates', () => {
  for (const stage of logic.STAGES) {
    const poolSet = new Set(stage.pool);

    for (let seed = 1; seed <= 10; seed++) {
      const rng = MT.theory.makeRng(seed * 97 + stage.id.length);
      const deck = logic.makeDeck(stage.id, stage.count, rng);
      assert.equal(deck.length, stage.count);

      for (let i = 0; i < deck.length; i++) {
        const q = deck[i];
        assert.ok(poolSet.has(q.semitones), `${stage.id}: プール外の半音数 ${q.semitones}`);
        assert.equal(q.targetMidi - q.baseMidi, q.semitones);
        assert.ok(q.baseMidi >= stage.from && q.targetMidi <= stage.to, `${stage.id}: 範囲外 ${q.baseMidi}->${q.targetMidi}`);
        assert.equal(MT.theory.noteToMidi(q.baseName), q.baseMidi);
        assert.equal(MT.theory.noteToMidi(q.targetName), q.targetMidi);
        assert.equal(q.interval.short, MT.theory.intervalName(q.semitones).short);
        assert.ok(q.prompt.length > 0);
        assert.ok(q.hint.length > 0);
        assert.ok(q.explain.length > 0);
        assert.equal(logic.judgeShot(q, q.targetMidi).ok, true);

        if (i > 0) {
          assert.notEqual(
            q.semitones,
            deck[i - 1].semitones,
            `連続重複を検出: ${stage.id} seed=${seed} idx=${i}`
          );
        }

        if (stage.earOnly) {
          assert.equal(q.earOnly, true);
          assert.equal(q.refHighMidi - q.refLowMidi, q.semitones);
          assert.notEqual(q.refLowMidi, q.baseMidi, 'ボスは基準音とお手本開始音をずらして音程を聴き分ける');
          assert.equal(MT.theory.noteToMidi(q.refLowName), q.refLowMidi);
          assert.equal(MT.theory.noteToMidi(q.refHighName), q.refHighMidi);
          assert.ok(q.hint.includes(q.refLowName) && q.hint.includes(q.refHighName), '音なし用ヒントにお手本音名を含む');
        }
      }

      // ステージ内の全音程を網羅していること（count >= pool.length のステージ）
      if (stage.count >= stage.pool.length) {
        const used = new Set(deck.map((q) => q.semitones));
        assert.equal(used.size, stage.pool.length, `${stage.id}: 全音程を1回以上出題`);
      }

      // quickCount でも生成・判定が破綻しないこと
      const quickDeck = logic.makeDeck(stage.id, stage.quickCount, rng);
      assert.equal(quickDeck.length, stage.quickCount);
      for (const q of quickDeck) {
        assert.equal(logic.judgeShot(q, q.targetMidi).ok, true);
      }
    }
  }
});

test('game-03 judgeShot validates exact target pitch, unison, and directional feedback', () => {
  const rng = MT.theory.makeRng(42);

  // E4(64) から長3度(4)上 -> G♯4(68)
  const qE4M3 = logic.makeQuestion('basic', 0, rng, { semitones: 4, baseMidi: 64 });
  assert.equal(qE4M3.baseName, 'E4');
  assert.equal(qE4M3.targetName, 'G♯4');
  assert.equal(qE4M3.targetMidi, 68);

  const okRes = logic.judgeShot(qE4M3, 68);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.semitoneDiff, 0);
  assert.equal(okRes.pressedInterval, 4);

  const highRes = logic.judgeShot(qE4M3, 69);
  assert.equal(highRes.ok, false);
  assert.equal(highRes.semitoneDiff, 1);
  assert.ok(highRes.feedback.includes('高い'));

  const lowRes = logic.judgeShot(qE4M3, 67);
  assert.equal(lowRes.ok, false);
  assert.equal(lowRes.semitoneDiff, -1);
  assert.ok(lowRes.feedback.includes('低い'));

  const anchorRes = logic.judgeShot(qE4M3, 64);
  assert.equal(anchorRes.ok, false);
  assert.ok(anchorRes.feedback.includes('基準音'));

  const belowRes = logic.judgeShot(qE4M3, 62);
  assert.equal(belowRes.ok, false);
  assert.ok(belowRes.feedback.includes('下'));

  assert.equal(logic.judgeShot(qE4M3, 59).ok, false);
  assert.equal(logic.judgeShot(qE4M3, 77).ok, false);
  assert.equal(logic.judgeShot(qE4M3, NaN).ok, false);

  // 完全1度（半音0）：基準音そのものが正解
  const qP1 = logic.makeQuestion('all', 0, rng, { semitones: 0, baseMidi: 62 });
  assert.equal(qP1.targetMidi, 62);
  assert.equal(logic.judgeShot(qP1, 62).ok, true);
  assert.equal(logic.judgeShot(qP1, 63).ok, false);
});

test('game-03 time limit, shot speed judgment, and max score calculations', () => {
  for (const stage of logic.STAGES) {
    const t0 = logic.calcTimeLimit(stage.id, 0);
    const t5 = logic.calcTimeLimit(stage.id, 5);
    const t99 = logic.calcTimeLimit(stage.id, 99);
    assert.equal(t0, stage.baseLimitSec);
    assert.ok(t5 < t0, `${stage.id}: コンボで制限時間が短くなる`);
    assert.equal(t99, stage.minLimitSec, `${stage.id}: 下限値を下回らない`);
  }

  assert.equal(logic.judgeShotSpeed(1.5, 10), 'perfect');
  assert.equal(logic.judgeShotSpeed(6.0, 10), 'ok');
  assert.equal(logic.judgeShotSpeed(9.2, 10), 'good');
  // ボスの音声再生リードタイム（1.25秒）を考慮して Perfect 判定されること
  assert.equal(logic.judgeShotSpeed(2.0, 13, { leadSec: 1.25 }), 'perfect');

  assert.equal(logic.calcMaxScore(1), 100);
  // 4問連続 Perfect: 100 + 102 + 104 + 106 = 412
  assert.equal(logic.calcMaxScore(4), 412);
  assert.ok(logic.calcMaxScore(10) > 1000);
});
