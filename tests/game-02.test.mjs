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

function loadGame02Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '02-rhythm.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/02-rhythm.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/02-rhythm.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame02Logic, 'function');
  return sandbox.createGame02Logic(MT);
}

const logic = loadGame02Logic();

test('game-02 defines 6 stages matching SPEC 6.2 with boss last and proper lane keys', () => {
  assert.equal(logic.LESSON_NN, '02');
  assert.equal(logic.PERFECT_MS, 50);
  assert.equal(logic.GOOD_MS, 120);
  assert.equal(logic.PERFECT_SEC, 0.05);
  assert.equal(logic.GOOD_SEC, 0.12);

  assert.equal(logic.STAGES.length, 6);
  assert.deepEqual(
    [...logic.STAGES.map((s) => s.id)],
    [
      'stage1-basic',
      'stage2-sixteenth',
      'stage3-syncopation',
      'stage4-meters',
      'stage5-bpm-tap',
      'stage6-boss'
    ]
  );

  // 最後がボス、それ以外は通常／おまけ
  assert.equal(logic.STAGES[5].boss, true);
  for (let i = 0; i < 5; i++) {
    assert.equal(logic.STAGES[i].boss, false);
  }

  // 全ステージが HP ゲージ方式を持つ
  for (const st of logic.STAGES) {
    assert.ok(st.hp && typeof st.hp === 'object', `${st.id}: hp 設定がある`);
    assert.equal(st.hp.hp, 100);
    assert.equal(st.hp.missDamage, 10);
    assert.equal(st.hp.healPerfect, 2);
    assert.equal(st.hp.healGood, 1);
  }

  // 1レーンは Space、2レーンは F/J
  assert.deepEqual([...logic.getStage('stage1-basic').lanes.map((l) => l.key)], ['Space']);
  assert.deepEqual([...logic.getStage('stage2-sixteenth').lanes.map((l) => l.key)], ['Space']);
  assert.deepEqual([...logic.getStage('stage3-syncopation').lanes.map((l) => l.key)], ['KeyF', 'KeyJ']);
  assert.deepEqual([...logic.getStage('stage4-meters').lanes.map((l) => l.key)], ['KeyF', 'KeyJ']);
  assert.equal(logic.getStage('stage5-bpm-tap').type, 'bpm-tap');
  assert.equal(logic.getStage('stage5-bpm-tap').tapCount, 16);
  assert.deepEqual([...logic.getStage('stage6-boss').lanes.map((l) => l.key)], ['KeyF', 'KeyJ']);
});

test('game-02 rhythm theory math matches Lesson 02 (BPM, note values, meters, swing, 3+3+2)', () => {
  // BPM → 秒数（基準 BPM 60 / 120 / 150 / 128）
  assert.ok(Math.abs(logic.beatDurationSec(60) - 1.0) < 1e-6);
  assert.ok(Math.abs(logic.beatDurationSec(120) - 0.5) < 1e-6);
  assert.ok(Math.abs(logic.beatDurationSec(150) - 0.4) < 1e-6);

  assert.ok(Math.abs(logic.barDurationSec('4/4', 120) - 2.0) < 1e-6);
  assert.ok(Math.abs(logic.barsDurationSec('4/4', 120, 8) - 16.0) < 1e-6);
  assert.ok(Math.abs(logic.barDurationSec('4/4', 150) - 1.6) < 1e-6);
  assert.ok(Math.abs(logic.barsDurationSec('4/4', 150, 8) - 12.8) < 1e-6);
  assert.ok(Math.abs(logic.barsDurationSec('4/4', 128, 8) - 15.0) < 1e-6);

  // 3/4 と 6/8 は1小節の長さが同じ（8分6個＝4分3拍分）だが強拍のまとまりが異なる
  assert.ok(Math.abs(logic.barDurationSec('3/4', 100) - 1.8) < 1e-6);
  assert.ok(Math.abs(logic.barDurationSec('6/8', 100) - 1.8) < 1e-6);
  const m34 = logic.getMeterInfo('3/4');
  const m68 = logic.getMeterInfo('6/8');
  assert.deepEqual([...m34.accentIndices], [0]);
  assert.deepEqual([...m34.countLabels], ['1', '2', '3']);
  assert.deepEqual([...m68.accentIndices], [0, 3]);
  assert.deepEqual([...m68.countLabels], ['1', '2', '3', '4', '5', '6']);

  // 音符の長さ（付点＝1.5倍、3連符＝1/3拍）
  assert.equal(logic.noteDurationBeats('whole'), 4);
  assert.equal(logic.noteDurationBeats('dottedHalf'), 3);
  assert.equal(logic.noteDurationBeats('half'), 2);
  assert.equal(logic.noteDurationBeats('dottedQuarter'), 1.5);
  assert.equal(logic.noteDurationBeats('quarter'), 1);
  assert.equal(logic.noteDurationBeats('dottedEighth'), 0.75);
  assert.equal(logic.noteDurationBeats('eighth'), 0.5);
  assert.equal(logic.noteDurationBeats('sixteenth'), 0.25);
  assert.ok(Math.abs(logic.noteDurationBeats('tripletEighth') - 1 / 3) < 1e-6);

  // 付点 3+3+2 = 1.5 + 1.5 + 1 = 4拍
  const sum332 = logic.noteDurationBeats('dottedQuarter') * 2 + logic.noteDurationBeats('quarter');
  assert.equal(sum332, 4);
  assert.deepEqual([...logic.BAR_PATTERNS.s3_332.notes.map((n) => n.beat)], [0, 1.5, 3]);

  // シャッフル（2:1 スウィング）：裏拍が 2/3 拍に遅れる
  assert.equal(logic.applySwingBeat(0, true), 0);
  assert.ok(Math.abs(logic.applySwingBeat(0.5, true) - 2 / 3) < 1e-6);
  assert.ok(Math.abs(logic.applySwingBeat(1.5, true) - (1 + 2 / 3)) < 1e-6);
  assert.equal(logic.applySwingBeat(0.5, false), 0.5);
});

test('game-02 backing chord voicings match MT.theory degrees, chord notes, and bass roots', () => {
  // キー C の I-V-VIm-IV（本文の試聴進行 C G Am F）
  const cProg = ['I', 'V', 'VIm', 'IV'].map((deg) => logic.buildChordVoicing('C', deg, 4));
  assert.deepEqual([...cProg.map((c) => c.name)], ['C', 'G', 'Am', 'F']);
  assert.deepEqual([...cProg[0].notes], [60, 64, 67]);
  assert.deepEqual([...cProg[1].notes], [67, 71, 74]);
  assert.deepEqual([...cProg[2].notes], [69, 72, 76]);
  assert.deepEqual([...cProg[3].notes], [65, 69, 72]);

  // キー F の王道進行 IVM7-V7-IIIm7-VIm
  const fProg = ['IVM7', 'V7', 'IIIm7', 'VIm'].map((deg) => logic.buildChordVoicing('F', deg, 4));
  assert.deepEqual([...fProg.map((c) => c.name)], ['Bbmaj7', 'C7', 'Am7', 'Dm']);
  assert.deepEqual([...fProg[0].notes], [...MT.theory.chordNotes('Bbmaj7', { octave: 4 })]);
  assert.equal(MT.theory.pretty(fProg[0].name), 'B♭maj7');

  // すべてのステージ伴奏コードが MT.theory の構成音・度数・ルートと一致する
  for (const key of Object.keys(logic.BACKING_PROGRESSIONS)) {
    const prog = logic.BACKING_PROGRESSIONS[key];
    for (const deg of prog.degrees) {
      const v = logic.buildChordVoicing(prog.key, deg, 4);
      const parsed = MT.theory.parseChord(v.name);
      assert.ok(parsed, `${key} ${deg}: 有効なコード名 ${v.name}`);
      assert.deepEqual([...v.notes], [...MT.theory.chordNotes(v.name, { octave: 4 })]);
      assert.equal(MT.theory.pc(v.bassMidi), parsed.bassPc, `${key} ${deg}: ベースのピッチクラスが一致`);
      // 各構成音の音程差がコード定義と一致
      const relIntervals = v.notes.map((m) => m - v.notes[0]);
      assert.deepEqual([...relIntervals], [...parsed.intervals]);
    }
  }
});

test('game-02 all highway stage charts are playable, well-spaced, and shortened in quick mode', () => {
  const highwayStages = logic.STAGES.filter((s) => s.type === 'highway');
  assert.equal(highwayStages.length, 5);

  for (const stage of highwayStages) {
    for (const quick of [false, true]) {
      const rng = MT.theory.makeRng(42);
      const chart = logic.buildStageChart(stage.id, { quick, rng });
      assert.equal(chart.type, 'highway');
      assert.equal(chart.leadInBeats, 4, `${stage.id} quick=${quick}: カウントイン4拍`);
      assert.ok(chart.bars.length >= 2, `${stage.id} quick=${quick}: bars >= 2`);
      assert.ok(chart.notes.length >= 6, `${stage.id} quick=${quick}: notes >= 6`);

      if (quick) {
        assert.ok(
          chart.totalDurationSec <= 12,
          `${stage.id} quick は約10秒以内（実測 ${chart.totalDurationSec.toFixed(2)}s）`
        );
      }

      // ノーツ時刻の昇順チェック＆同レーン間隔が GOOD_SEC (120ms) より広いこと
      const lastByLane = {};
      for (let i = 0; i < chart.notes.length; i++) {
        const n = chart.notes[i];
        assert.ok(n.lane >= 0 && n.lane < stage.lanes.length, `${stage.id}: lane範囲`);
        assert.ok(n.offsetSec >= 0 && n.offsetSec < chart.totalDurationSec);
        assert.ok(n.label && n.explain && n.patternName);
        if (i > 0) {
          assert.ok(n.offsetSec >= chart.notes[i - 1].offsetSec - 1e-6);
        }
        if (lastByLane[n.lane] !== undefined) {
          const gap = n.offsetSec - lastByLane[n.lane];
          assert.ok(
            gap > logic.GOOD_SEC,
            `${stage.id} quick=${quick} lane=${n.lane} idx=${i}: 間隔 ${(gap * 1000).toFixed(1)}ms > 120ms`
          );
        }
        lastByLane[n.lane] = n.offsetSec;
      }

      // 満点スコアが MTG.createScore と一致し、★3 を取れること
      const sc = MTG.createScore(stage.hp);
      for (let i = 0; i < chart.notes.length; i++) sc.hit('perfect');
      assert.equal(sc.state().score, chart.maxScore);
      assert.equal(sc.state().hp, 100);
      assert.equal(MTG.stars(sc.state().score, chart.targetMaxScore, false), 3);
    }
  }

  // ステージ1・2・4・ボスにはシャッフル小節が含まれない（ステージ3のみ）
  for (const nonSwingId of ['stage1-basic', 'stage2-sixteenth', 'stage4-meters', 'stage6-boss']) {
    const ch = logic.buildStageChart(nonSwingId, { quick: false });
    assert.equal(ch.bars.some((b) => b.swing), false, `${nonSwingId} にシャッフル小節がない`);
  }

  // ステージ3：シンコペーションとシャッフル（2:1）を含む
  const ch3 = logic.buildStageChart('stage3-syncopation', { quick: false });
  assert.ok(ch3.bars.some((b) => b.patternId === 's3_332'));
  assert.ok(ch3.bars.some((b) => b.patternId === 's3_kui_a'));
  const shufBar = ch3.bars.find((b) => b.swing);
  assert.ok(shufBar, 'stage3 はシャッフル小節を含む');
  const shufNotes = ch3.notes.filter((n) => n.barIndex === shufBar.index);
  assert.ok(Math.abs(shufNotes[1].beat - 2 / 3) < 1e-6, 'シャッフル裏拍は 2/3 拍');

  // ステージ4：3/4 と 6/8 の両方の拍子を含む
  const ch4 = logic.buildStageChart('stage4-meters', { quick: false });
  const meters4 = new Set(ch4.bars.map((b) => b.meter));
  assert.ok(meters4.has('3/4') && meters4.has('6/8'));

  // ボスステージ：BPM が 92→108→124→140 へ段階的に上昇し、拍子も混合
  const chBoss = logic.buildStageChart('stage6-boss', { quick: false });
  const bossBpms = [...new Set(chBoss.bars.map((b) => b.bpm))];
  assert.deepEqual(bossBpms, [92, 108, 124, 140]);
  const bossMeters = new Set(chBoss.bars.map((b) => b.meter));
  assert.ok(bossMeters.has('4/4') && bossMeters.has('3/4') && bossMeters.has('6/8'));
});

test('game-02 timing judgment (±50ms/±120ms) matches MTG.judgeTiming and evaluates BPM-keep taps', () => {
  const win = { perfect: logic.PERFECT_SEC, good: logic.GOOD_SEC };
  const samples = [-0.15, -0.121, -0.12, -0.051, -0.05, -0.01, 0, 0.015, 0.05, 0.051, 0.12, 0.121, 0.2];
  for (const d of samples) {
    const res = logic.judgeDelta(d, win);
    assert.equal(res.kind, MTG.judgeTiming(d, win), `delta=${d} で MTG.judgeTiming と一致`);
  }

  assert.equal(logic.judgeDelta(0.01).direction, 'just');
  assert.equal(logic.judgeDelta(-0.04).direction, 'early');
  assert.equal(logic.judgeDelta(0.04).direction, 'late');

  // 早遅表示は実際に叩いたときだけ（未タップの通過ミスで「遅い +127ms」などが出ない）
  assert.equal(logic.formatTimingText(0.127, 'miss', false), 'Miss');
  assert.equal(logic.formatTimingText(0.127, 'miss', undefined), 'Miss');
  assert.equal(logic.formatTimingText(0.127, 'miss', true), '遅い +127ms');
  assert.equal(logic.formatTimingText(-0.04, 'perfect', true), '早い -40ms');
  assert.equal(logic.formatTimingText(0.01, 'perfect', true), 'JUST +10ms');

  // おまけステージ：BPM ぴったりタップ（通常16回 / quick 6回）
  const rng = MT.theory.makeRng(7);
  const bpmChart = logic.buildStageChart('stage5-bpm-tap', { quick: false, rng, bpm: 120 });
  assert.equal(bpmChart.type, 'bpm-tap');
  assert.equal(bpmChart.targetBpm, 120);
  assert.equal(bpmChart.tapCount, 16);
  assert.equal(bpmChart.targetsOffsetSec.length, 16);
  assert.ok(Math.abs(bpmChart.beatSec - 0.5) < 1e-6);

  const bpmQuick = logic.buildStageChart('stage5-bpm-tap', { quick: true, rng });
  assert.equal(bpmQuick.countInBeats, 4);
  assert.equal(bpmQuick.tapCount, 6);
  assert.ok(bpmQuick.totalDurationSec <= 10);

  // 16回すべてジャスト → Perfect 16、推定 BPM 120、合格
  const perfectEv = logic.evaluateBpmTaps(bpmChart.targetsOffsetSec, bpmChart.targetsOffsetSec);
  assert.equal(perfectEv.perfectCount, 16);
  assert.equal(perfectEv.goodCount, 0);
  assert.equal(perfectEv.missCount, 0);
  assert.equal(perfectEv.estimatedBpm, 120);
  assert.equal(perfectEv.passed, true);

  // 少し速いタップ（0.48秒間隔＝BPM 125）の推定 BPM 算出
  const fastActuals = bpmChart.targetsOffsetSec.map((_, i) => i * 0.48);
  const fastEv = logic.evaluateBpmTaps(bpmChart.targetsOffsetSec, fastActuals);
  assert.equal(fastEv.estimatedBpm, 125);

  // 混合（Perfect 8 + Good 4 + Miss 4 = 12/16 = 75% → 合格、Miss 6 → 不合格）
  const mixedActuals = bpmChart.targetsOffsetSec.map((t, i) => {
    if (i < 8) return t + 0.02;      // perfect
    if (i < 12) return t + 0.08;     // good
    return null;                     // miss
  });
  const mixEv = logic.evaluateBpmTaps(bpmChart.targetsOffsetSec, mixedActuals);
  assert.equal(mixEv.perfectCount, 8);
  assert.equal(mixEv.goodCount, 4);
  assert.equal(mixEv.missCount, 4);
  assert.equal(mixEv.accuracy, 75);
  assert.equal(mixEv.passed, true);

  const failActuals = bpmChart.targetsOffsetSec.map((t, i) => (i < 10 ? t : t + 0.2));
  const failEv = logic.evaluateBpmTaps(bpmChart.targetsOffsetSec, failActuals);
  assert.equal(failEv.hitCount, 10);
  assert.equal(failEv.passed, false);
});
