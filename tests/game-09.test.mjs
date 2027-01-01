import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MT = require(path.join(ROOT, 'assets', 'mt-core.js'));
const MTG = require(path.join(ROOT, 'assets', 'mt-game.js'));

const html = fs.readFileSync(path.join(ROOT, 'games', '09-melody.html'), 'utf8');
const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
assert.ok(match, 'mt-game-logic script must be present');

const sandbox = {};
vm.runInNewContext(match[1], sandbox);
const logic = sandbox.createGame09Logic(MT);

test('defines 5 stages with HP gauge mode and final 16-bar boss', () => {
  assert.equal(logic.LESSON_NN, '09');
  assert.equal(logic.KEY_ROOT, 'C');
  assert.equal(logic.KEY_SCALE, 'major');
  assert.equal(logic.STAGES.length, 5);
  assert.deepEqual(
    [...logic.STAGES.map((s) => s.id)],
    ['chord-tones', 'passing-tones', 'motif-echo', 'motif-vary', 'boss-live']
  );
  assert.equal(logic.STAGES.at(-1).boss, true);

  for (const stage of logic.STAGES) {
    assert.ok(stage.hp && typeof stage.hp === 'object', `${stage.id} must use HP gauge mode`);
    assert.equal(stage.hp.maxHp, 100);
    assert.ok(stage.goal && stage.goal.length <= 40);
  }

  assert.deepEqual([...logic.LANES.map((x) => x.midi)], [60, 62, 64, 65, 67, 69, 71, 72]);
  assert.deepEqual(
    [...logic.LANES.map((x) => x.key)],
    ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK']
  );
  assert.equal(logic.laneIndexOf(61), -1);
});

test('chord tone info and pitch classification follow MT.theory', () => {
  for (const chord of ['C', 'Dm', 'Em', 'F', 'G', 'Am']) {
    const info = logic.getChordToneInfo(chord);
    const expectedNames = MT.theory
      .chordNotes(chord, { octave: 4 })
      .map((n) => MT.theory.pretty(MT.theory.midiToName(n, { octave: false })));
    assert.deepEqual([...info.names], [...expectedNames]);
    assert.equal(info.degree, MT.theory.chordToDegree('C', chord));
  }

  // C コードの構成音（オクターブ上の C5=72 もコードトーン）
  assert.equal(logic.classifyPitch('C', 60), 'chord');
  assert.equal(logic.classifyPitch('C', 64), 'chord');
  assert.equal(logic.classifyPitch('C', 67), 'chord');
  assert.equal(logic.classifyPitch('C', 72), 'chord');
  // スケール内の非和声音
  assert.equal(logic.classifyPitch('C', 62), 'scale');
  assert.equal(logic.classifyPitch('C', 65), 'scale');
  // キー外の音（黒鍵）
  assert.equal(logic.classifyPitch('C', 61), 'out');
  assert.equal(logic.classifyPitch('C', 66), 'out');
  assert.equal(logic.classifyPitch('C', 70), 'out');
});

test('scale sequence shift and charts keep strong beats on chord tones', () => {
  assert.deepEqual(
    [64, 65, 67, 64].map((n) => logic.shiftInScale(n, 1)),
    [65, 67, 69, 65]
  );
  assert.equal(logic.shiftInScale(61, 1), null);

  for (const stage of logic.STAGES) {
    for (const quick of [false, true]) {
      const chart = logic.buildStageChart(stage.id, { quick });
      assert.equal(chart.countInBeats, 4, `${stage.id} must have 1-bar (4-beat) count-in`);
      assert.ok(chart.leadInSec > 0);
      assert.ok(chart.notes.length >= 6);
      if (quick) {
        assert.ok(chart.durationSec <= 10, `${stage.id} quick duration should be <= 10s`);
      }

      for (const bar of chart.bars) {
        assert.equal(bar.degree, MT.theory.chordToDegree('C', bar.chord));
      }

      for (const n of chart.notes) {
        assert.ok(n.midi >= 60 && n.midi <= 72);
        assert.equal(logic.LANES[n.lane].midi, n.midi);
        assert.equal(n.kind, logic.classifyPitch(n.chord, n.midi));
        // 強拍（1・3拍目）はすべてコードトーンであること
        if (n.isStrongBeat) {
          assert.equal(
            n.kind,
            'chord',
            `${stage.id} bar ${n.barIndex} beat ${n.beatInBar} (${n.chord}) should be chord tone`
          );
        }
      }

      // 全ノーツ最高評価で ★3 が取れること
      const sc = MTG.createScore(stage.hp);
      for (const n of chart.notes) {
        sc.hit(n.kind === 'chord' ? 'perfect' : 'ok');
      }
      const st = sc.state();
      assert.equal(MTG.stars(st.score, chart.targetMaxScore, st.over), 3);
    }
  }

  // ボス通常時は 16 小節
  const bossChart = logic.buildStageChart('boss-live', { quick: false });
  assert.equal(bossChart.bars.length, 16);

  // モチーフ系ステージは listen と play の両方を持つ
  const echoChart = logic.buildStageChart('motif-echo', { quick: false });
  assert.ok(echoChart.demoNotes.length > 0);
  assert.equal(echoChart.demoNotes.length, echoChart.notes.length);

  const varyChart = logic.buildStageChart('motif-vary', { quick: false });
  assert.ok(varyChart.demoNotes.length > 0);
  assert.equal(varyChart.demoNotes.length, varyChart.notes.length);
  for (let i = 0; i < varyChart.demoNotes.length; i++) {
    assert.equal(varyChart.notes[i].midi, logic.shiftInScale(varyChart.demoNotes[i].midi, 1));
  }
});

test('boss replay sequence includes backing chords, bass, and recorded melody', () => {
  const bossChart = logic.buildStageChart('boss-live', { quick: true });
  const recorded = bossChart.notes.slice(0, 4).map((n) => ({ beat: n.beat, midi: n.midi }));
  const seq = logic.buildReplaySequence(recorded, bossChart.bars, 104);
  assert.equal(seq.bpm, 104);
  assert.equal(seq.events.length, bossChart.bars.length * 2 + recorded.length);
});

test('HTML uses MTG engine, audio timing, g09- classes, and no forbidden APIs', () => {
  assert.match(html, /MTG\.run\(/);
  assert.match(html, /api\.highway\(/);
  assert.match(html, /api\.hit\(/);
  assert.match(html, /api\.miss\(/);
  assert.match(html, /api\.log\(/);
  assert.match(html, /api\.expect\(/);
  assert.match(html, /g09-chord-panel/);
  assert.doesNotMatch(html, /\b(fetch|import)\s*\(/);
});
