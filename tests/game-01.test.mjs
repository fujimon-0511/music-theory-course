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

test('game-01 defines 5 stages ending with boss stage and expected MIDI pools', () => {
  assert.equal(logic.LESSON_NN, '01');
  assert.equal(logic.STAGES.length, 5);
  assert.deepEqual(
    [...logic.STAGES.map((s) => s.id)],
    ['white', 'accidental', 'notations', 'two-octaves', 'boss-ear']
  );
  assert.equal(logic.STAGES[4].boss, true);
  assert.equal(logic.STAGES[0].boss, false);

  assert.deepEqual([...logic.getStagePool('white')], [60, 62, 64, 65, 67, 69, 71, 72]);
  assert.equal(logic.getStagePool('accidental').length, 13);
  assert.equal(logic.getStagePool('notations').length, 12);
  assert.equal(logic.getStagePool('two-octaves').length, 25);
  assert.equal(logic.getStagePool('boss-ear').length, 13);
});

test('game-01 makeDeck keeps all questions within stage range and covers stage traits', () => {
  for (const stage of logic.STAGES) {
    const poolSet = new Set(logic.getStagePool(stage.id));

    for (let seed = 1; seed <= 8; seed++) {
      const rng = MT.theory.makeRng(seed * 73 + stage.id.length);
      const deck = logic.makeDeck(stage.id, stage.count, rng);
      assert.equal(deck.length, stage.count);

      for (let i = 0; i < deck.length; i++) {
        const q = deck[i];
        assert.ok(q.midi >= stage.from && q.midi <= stage.to, `${stage.id}: 範囲外 MIDI ${q.midi}`);
        assert.ok(poolSet.has(q.midi), `${stage.id}: プール外 MIDI ${q.midi}`);
        assert.ok(q.label.length > 0);
        assert.ok(q.hint.length > 0);
        assert.ok(q.explain.length > 0);
        assert.equal(logic.judgeQuestion(q, q.midi).ok, true);

        if (i > 0) {
          assert.notEqual(q.midi, deck[i - 1].midi, `連続重複: ${stage.id} seed=${seed} idx=${i}`);
        }
        if (stage.id === 'white') {
          assert.equal(logic.isBlackMidi(q.midi), false);
        }
      }

      if (stage.id === 'accidental') {
        const blacks = deck.filter((q) => q.isBlack);
        assert.ok(blacks.length >= 5, 'accidental は黒鍵を複数含む');
        assert.ok(blacks.some((q) => q.useFlat === false), 'accidental は ♯ を含む');
        assert.ok(blacks.some((q) => q.useFlat === true), 'accidental は ♭ を含む');
      }

      if (stage.id === 'notations') {
        const used = new Set(deck.map((q) => q.notation));
        assert.ok(used.has('english'), 'notations は英語音名を含む');
        assert.ok(used.has('doremi'), 'notations はドレミを含む');
        assert.ok(used.has('japanese'), 'notations は日本音名を含む');
      }

      if (stage.id === 'two-octaves') {
        assert.ok(deck.some((q) => q.midi < 60), 'two-octaves は C3〜B3 を含む');
        assert.ok(deck.some((q) => q.midi >= 60), 'two-octaves は C4〜C5 を含む');
      }

      if (stage.id === 'boss-ear') {
        assert.ok(deck.every((q) => q.notation === 'ear' && q.label === '♪ ？'));
      }
    }
  }
});

test('game-01 notations map accurately to MIDI numbers (english, doremi, japanese)', () => {
  // 48〜72 の全音で英語音名（♯・♭）が MT.theory.noteToMidi で元の MIDI に戻る
  for (let m = 48; m <= 72; m++) {
    const sharpFmt = logic.formatNotation(m, 'english', false);
    const flatFmt = logic.formatNotation(m, 'english', true);
    assert.equal(MT.theory.noteToMidi(sharpFmt.label), m, `sharp midi=${m} label=${sharpFmt.label}`);
    assert.equal(MT.theory.noteToMidi(flatFmt.label), m, `flat midi=${m} label=${flatFmt.label}`);
  }

  // 代表音の 3 表記（英語音名・ドレミ・日本音名）
  assert.equal(logic.formatNotation(60, 'english', false).label, 'C4');
  assert.equal(logic.formatNotation(60, 'doremi', false).label, 'ド');
  assert.equal(logic.formatNotation(60, 'japanese', false).label, 'ハ');

  assert.equal(logic.formatNotation(61, 'english', false).label, 'C♯4');
  assert.equal(logic.formatNotation(61, 'doremi', false).label, 'ド♯');
  assert.equal(logic.formatNotation(61, 'japanese', false).label, '嬰ハ');

  assert.equal(logic.formatNotation(61, 'english', true).label, 'D♭4');
  assert.equal(logic.formatNotation(61, 'doremi', true).label, 'レ♭');
  assert.equal(logic.formatNotation(61, 'japanese', true).label, '変ニ');

  assert.equal(logic.formatNotation(66, 'english', false).label, 'F♯4');
  assert.equal(logic.formatNotation(66, 'japanese', false).label, '嬰ヘ');
  assert.equal(logic.formatNotation(66, 'english', true).label, 'G♭4');
  assert.equal(logic.formatNotation(66, 'japanese', true).label, '変ト');

  assert.equal(logic.formatNotation(58, 'english', true).label, 'B♭3');
  assert.equal(logic.formatNotation(58, 'doremi', true).label, 'シ♭');
  assert.equal(logic.formatNotation(58, 'japanese', true).label, '変ロ');

  assert.equal(logic.formatNotation(72, 'english', false).label, 'C5');
});

test('game-01 judgeQuestion enforces octave rules and range checks', () => {
  const rng = MT.theory.makeRng(101);

  // オクターブ必須（2オクターブ英語音名）：C3(48) に対して C4(60) は不正解
  const qOct = {
    midi: 48,
    from: 48,
    to: 72,
    requireOctave: true
  };
  assert.equal(logic.judgeQuestion(qOct, 48).ok, true);
  assert.equal(logic.judgeQuestion(qOct, 60).ok, false);
  assert.equal(logic.judgeQuestion(qOct, 60).semitoneDiff, 12);
  assert.equal(logic.judgeQuestion(qOct, 47).ok, false);

  // オクターブ表記なし（ドレミ・日本音名）：範囲内の同ピッチクラスなら正解
  const qNoOct = {
    midi: 60,
    from: 60,
    to: 72,
    requireOctave: false
  };
  assert.equal(logic.judgeQuestion(qNoOct, 60).ok, true);
  assert.equal(logic.judgeQuestion(qNoOct, 72).ok, true);  // C5 も「ド／ハ」かつ範囲内
  assert.equal(logic.judgeQuestion(qNoOct, 48).ok, false); // 範囲外
  assert.equal(logic.judgeQuestion(qNoOct, 62).ok, false); // レは不正解

  // makeQuestion 単体呼び出しも正しく判定できる
  for (const stage of logic.STAGES) {
    const q = logic.makeQuestion(stage.id, 0, rng, null);
    assert.equal(logic.judgeQuestion(q, q.midi).ok, true);
    const wrongMidi = q.midi === stage.to ? q.midi - 1 : q.midi + 1;
    assert.equal(logic.judgeQuestion(q, wrongMidi).ok, false);
  }
});

test('game-01 fall duration speeds up with combo and respects minimum bound', () => {
  for (const stage of logic.STAGES) {
    const d0 = logic.calcFallDuration(stage.id, 0);
    const d5 = logic.calcFallDuration(stage.id, 5);
    const d99 = logic.calcFallDuration(stage.id, 99);
    assert.equal(d0, stage.baseFallSec);
    assert.ok(d5 < d0, `${stage.id}: コンボで落下時間が短くなる`);
    assert.equal(d99, stage.minFallSec, `${stage.id}: 下限値を下回らない`);
  }

  assert.equal(logic.calcMaxScore(1), 100);
  assert.ok(logic.calcMaxScore(12) > 1200);
});

test('game-01 multi-card concurrency, spawn interval, lowest-match, and wrong-key penalty', () => {
  // ステージ別の最大同時落下数（ステージ1-2: 1枚、ステージ3・ボス: 2枚、ステージ4: 3枚）
  assert.deepEqual(
    [...logic.STAGES.map((s) => s.maxActive)],
    [1, 1, 2, 3, 2]
  );

  // 出現間隔は連続正解で短くなり下限を守り、落下時間より短い
  for (const stage of logic.STAGES) {
    const s0 = logic.calcSpawnInterval(stage.id, 0);
    const s5 = logic.calcSpawnInterval(stage.id, 5);
    const s99 = logic.calcSpawnInterval(stage.id, 99);
    assert.equal(s0, stage.baseSpawnSec);
    assert.ok(s5 < s0, `${stage.id}: コンボで出現間隔が短くなる`);
    assert.equal(s99, stage.minSpawnSec, `${stage.id}: 出現間隔の下限値を下回らない`);
    assert.ok(s0 < logic.calcFallDuration(stage.id, 0), `${stage.id}: 落ち切る前に次が出る`);
    assert.ok(s99 < logic.calcFallDuration(stage.id, 99), `${stage.id}: 最大速度でも落ち切る前に次が出る`);
  }

  // 一致するカードのうち一番下（progress 最大）を撃破対象に選ぶ
  const cards = [
    { id: 1, progress: 0.25, spawnAt: 2.0, q: { midi: 60, from: 60, to: 72, requireOctave: true } },
    { id: 2, progress: 0.72, spawnAt: 1.0, q: { midi: 60, from: 60, to: 72, requireOctave: false } },
    { id: 3, progress: 0.90, spawnAt: 0.5, q: { midi: 64, from: 60, to: 72, requireOctave: true } }
  ];
  const hitC = logic.findLowestMatchingCard(cards, 60);
  assert.ok(hitC);
  assert.equal(hitC.card.id, 2);
  assert.equal(logic.findLowestMatchingCard(cards, 64).card.id, 3);
  assert.equal(logic.findLowestMatchingCard(cards, 62), null);

  // 間違い鍵はコンボ切れ＋−20点（0未満にしない・ライフは減らない）、落下はライフ −1
  assert.equal(logic.WRONG_KEY_PENALTY, 20);
  const sc = logic.createStageScore({ lives: 3 });
  sc.wrongKey();
  assert.equal(sc.state().score, 0);
  assert.equal(sc.state().combo, 0);
  assert.equal(sc.state().lives, 3);
  assert.equal(sc.state().over, false);

  sc.hit('perfect'); // +100, combo=1
  sc.hit('perfect'); // +102, combo=2
  assert.equal(sc.state().score, 202);
  assert.equal(sc.state().combo, 2);

  sc.wrongKey(); // -20, combo=0, lives=3
  assert.equal(sc.state().score, 182);
  assert.equal(sc.state().combo, 0);
  assert.equal(sc.state().maxCombo, 2);
  assert.equal(sc.state().lives, 3);

  sc.miss(); // 落下でライフ -1
  assert.equal(sc.state().lives, 2);
  sc.miss();
  sc.miss();
  assert.equal(sc.state().lives, 0);
  assert.equal(sc.state().over, true);
});
