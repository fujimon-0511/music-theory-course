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
const html = fs.readFileSync(path.join(ROOT, 'games', '10-lyrics.html'), 'utf8');
const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
assert.ok(match, 'mt-game-logic script exists');

const sandbox = {};
vm.runInNewContext(match[1], sandbox);
const logic = sandbox.createGame10Logic(MT);

test('ステージ構成は5つ（最後がボス）で目標・HP/ライフが定義されている', () => {
  assert.equal(logic.LESSON_NN, '10');
  assert.equal(logic.STAGES.length, 5);
  assert.equal(logic.STAGES[4].boss, true);
  assert.deepEqual(
    [...logic.STAGES.map((s) => s.id)],
    ['mora', 'eighth', 'stretch', 'accent', 'boss']
  );
  for (const s of logic.STAGES) {
    assert.ok(s.name.length > 0);
    assert.ok(s.goal.length > 0);
  }
  assert.ok(logic.STAGES[1].hp && logic.STAGES[2].hp && logic.STAGES[4].hp);
});

test('モーラ分割と数え上げ（拗音・促音・撥音・長音）が MT.theory と一致し、全問 3〜9 モーラに収まる', () => {
  assert.deepEqual([...logic.split('きゃっと')], ['きゃ', 'っ', 'と']);
  assert.deepEqual([...logic.split('きょうもはしる')], ['きょ', 'う', 'も', 'は', 'し', 'る']);
  assert.deepEqual([...logic.split('でんしゃをまって')], ['で', 'ん', 'しゃ', 'を', 'ま', 'っ', 'て']);
  assert.deepEqual([...logic.split('ほしのすてーじ')], ['ほ', 'し', 'の', 'す', 'て', 'ー', 'じ']);

  for (const item of logic.MORA_ITEMS) {
    const count = logic.countMora(item.reading);
    assert.equal(count, MT.theory.moraCount(item.reading));
    assert.ok(count >= logic.MORA_MIN && count <= logic.MORA_MAX, `${item.reading} (${count}) is in 3..9`);
  }

  const rng = MT.theory.makeRng(10);
  const rounds = logic.buildMoraRounds(8, rng);
  assert.equal(rounds.length, 8);
  for (const q of rounds) {
    assert.equal(logic.judgeMora(q, q.answer).ok, true);
    const wrong = q.answer === logic.MORA_MAX ? logic.MORA_MIN : q.answer + 1;
    assert.equal(logic.judgeMora(q, wrong).ok, false);
  }
});

test('8分譜割り・伸ばしと詰め・ボスのノーツ生成が拍と長押しを正確に計算する', () => {
  const eighthBars = logic.getStageBars('eighth', false);
  assert.equal(eighthBars.length, 4);
  for (const bar of eighthBars) {
    assert.equal(bar.slots.length, 8);
    assert.equal(bar.pitches.length, 8);
    const moras = bar.slots.filter((s) => s !== '休' && s !== 'ー');
    assert.deepEqual([...moras], [...MT.theory.splitMora(bar.reading)]);
  }

  const chartE = logic.buildHighwayChart(eighthBars, 10, 120);
  // BPM 120 → 1拍 0.5秒、8分音符 0.25秒
  assert.equal(chartE.beatSec, 0.5);
  assert.equal(chartE.eighthSec, 0.25);
  assert.equal(chartE.notes[0].t, 10);
  assert.equal(chartE.notes[1].t, 10.25);
  assert.equal(chartE.notes.every((n) => n.isHold === false), true);

  const stretchBars = logic.getStageBars('stretch', false);
  const chartS = logic.buildHighwayChart(stretchBars, 0, 120);
  const holds = chartS.notes.filter((n) => n.isHold);
  assert.ok(holds.length >= 4, '伸ばしノーツが含まれる');
  for (const h of holds) {
    assert.equal(h.len, h.sustainSlots * 0.25);
  }

  // quick モードでは小節数が短縮される
  assert.equal(logic.getStageBars('eighth', true).length, 1);
  assert.equal(logic.getStageBars('stretch', true).length, 1);
  assert.equal(logic.getStageBars('boss', true).length, 2);
});

test('アクセント問題の高低・MIDI音程と左右シャッフル判定が正しい', () => {
  assert.deepEqual([...logic.ACCENT_ITEMS[0].goodContour], [1, 0, 0]);
  assert.deepEqual([...logic.ACCENT_ITEMS[3].goodContour], [0, 1, 0]);

  for (const item of logic.ACCENT_ITEMS) {
    const moras = MT.theory.splitMora(item.reading);
    assert.equal(item.goodContour.length, moras.length);
    assert.equal(item.badContour.length, moras.length);
    assert.equal(item.goodMidis.length, moras.length);
    assert.equal(item.badMidis.length, moras.length);
    // 高低パターンと実際のMIDI音程の上下が整合していること
    for (let i = 0; i < moras.length - 1; i++) {
      const diffC = item.goodContour[i + 1] - item.goodContour[i];
      const diffM = Math.sign(item.goodMidis[i + 1] - item.goodMidis[i]);
      assert.equal(diffM, Math.sign(diffC));
    }
  }

  const rounds = logic.buildAccentRounds(6, MT.theory.makeRng(42));
  for (const q of rounds) {
    assert.equal(logic.judgeAccent(q, q.answerIndex).ok, true);
    assert.equal(logic.judgeAccent(q, 1 - q.answerIndex).ok, false);
  }
});

test('ボスの王道進行コード構成音（MT.theory）と韻（母音列）が理論的に正しい', () => {
  const degrees = logic.BOSS_BARS.map((b) => b.chordDegree);
  assert.deepEqual([...degrees], ['IVM7', 'V7', 'IIIm7', 'VIm7']);

  const chords = degrees.map((d) => logic.getBarChordInfo(d, logic.BOSS_KEY));
  assert.deepEqual(
    [...chords.map((c) => c.chordName)],
    ['Fmaj7', 'G7', 'Em7', 'Am7']
  );
  // Fmaj7 のピッチクラスが F(5), A(9), C(0), E(4) であること
  const fmaj7Pcs = chords[0].notes.map((m) => MT.theory.pc(m)).sort((a, b) => a - b);
  assert.deepEqual([...fmaj7Pcs], [0, 4, 5, 9]);

  // 韻の検証（みらい / ひかり = i-a-i、拗音や長音も正しく母音抽出）
  assert.deepEqual([...logic.vowelSeq('みらい')], ['i', 'a', 'i']);
  assert.deepEqual([...logic.vowelSeq('ひかり')], ['i', 'a', 'i']);
  assert.deepEqual([...logic.vowelSeq('きょー')], ['o', 'o']);
  assert.equal(logic.isRhyme(logic.BOSS_RHYME_PAIR[0], logic.BOSS_RHYME_PAIR[1]), true);
  assert.equal(logic.isRhyme('かぜ', 'はれ'), true);
  assert.equal(logic.isRhyme('かぜ', 'そら'), false);
});
