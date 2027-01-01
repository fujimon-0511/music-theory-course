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

test('game-02 metadata and all rhythm patterns are structurally valid', () => {
  assert.equal(logic.LESSON_NN, '02');
  assert.equal(logic.TOTAL_ROUNDS, 10);
  assert.equal(logic.PERFECT_MS, 50);
  assert.equal(logic.GOOD_MS, 120);

  for (const diff of ['easy', 'normal', 'hard']) {
    const list = logic.PATTERNS[diff];
    assert.ok(Array.isArray(list) && list.length >= logic.TOTAL_ROUNDS, `${diff} は10パターン以上`);
    const ids = new Set();

    for (const pat of list) {
      assert.ok(!ids.has(pat.id), `重複 ID: ${pat.id}`);
      ids.add(pat.id);
      assert.equal(pat.totalSteps, pat.beatsPerBar * pat.subdiv, `${pat.id}: totalSteps`);
      assert.ok(pat.bpm >= 60 && pat.bpm <= 180, `${pat.id}: bpm`);
      assert.ok(pat.hits.length >= 2, `${pat.id}: hits count`);

      for (let i = 0; i < pat.hits.length; i++) {
        assert.ok(pat.hits[i] >= 0 && pat.hits[i] < pat.totalSteps, `${pat.id}: hit in range`);
        if (i > 0) {
          assert.ok(pat.hits[i] > pat.hits[i - 1], `${pat.id}: hits strictly ascending`);
        }
      }

      const times = logic.getPatternHitTimesMs(pat);
      assert.equal(times.length, pat.hits.length);
      const barMs = logic.getBarDurationSec(pat) * 1000;
      for (let i = 0; i < times.length; i++) {
        assert.ok(times[i] >= 0 && times[i] < barMs, `${pat.id}: hitTime within bar`);
        if (i > 0) {
          const gap = times[i] - times[i - 1];
          assert.ok(gap > logic.GOOD_MS, `${pat.id}: gap ${gap.toFixed(1)}ms must exceed GOOD_MS`);
        }
      }

      const labels = logic.getSubLabels(pat);
      assert.equal(labels.length, pat.totalSteps, `${pat.id}: subLabels length`);
      assert.ok(pat.name && pat.tag && pat.hint && pat.explain);
    }
  }
});

test('game-02 swing and 6/8 timing calculations match Lesson 02 math', () => {
  const shufflePat = logic.PATTERNS.hard.find((p) => p.id === 'h-shuffle-all');
  assert.ok(shufflePat);
  const beatMs = (60 / shufflePat.bpm) * 1000;
  const times = logic.getPatternHitTimesMs(shufflePat);
  assert.ok(Math.abs(times[0] - 0) < 0.01);
  assert.ok(Math.abs(times[1] - beatMs * (2 / 3)) < 0.05, '裏拍は 2/3 拍');
  assert.ok(Math.abs(times[2] - beatMs) < 0.05, '次の表拍は 1 拍');

  const pat68 = logic.PATTERNS.hard.find((p) => p.id === 'h-68-basic');
  assert.ok(pat68);
  const round68 = logic.makeTapRound(0, 'hard', pat68);
  assert.equal(round68.metronomeClicks, 6);
  assert.equal(round68.metronomeBpm, pat68.bpm * 2);
  assert.equal(round68.hitTimesMs.length, 2);
  assert.ok(Math.abs(round68.barDurationSec - (180 / pat68.bpm)) < 0.001);
  assert.deepEqual([...round68.subLabels], ['1', '2', '3', '4', '5', '6']);

  const pat332 = logic.PATTERNS.normal.find((p) => p.id === 'n-332');
  assert.ok(pat332);
  const t332 = logic.getPatternHitTimesMs(pat332);
  const q332 = (60 / pat332.bpm) * 1000;
  assert.ok(Math.abs(t332[0] - 0) < 0.05);
  assert.ok(Math.abs(t332[1] - q332 * 1.5) < 0.05);
  assert.ok(Math.abs(t332[2] - q332 * 3.0) < 0.05);
});

test('game-02 makeTapDeck produces unique 10-round decks without consecutive duplicates', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let seed = 1; seed <= 10; seed++) {
      const rng = MT.theory.makeRng(seed * 73 + diff.length);
      const deck = logic.makeTapDeck(diff, logic.TOTAL_ROUNDS, rng);
      assert.equal(deck.length, logic.TOTAL_ROUNDS);
      const uniq = new Set(deck.map((p) => p.id));
      assert.equal(uniq.size, logic.TOTAL_ROUNDS);
      for (let i = 1; i < deck.length; i++) {
        assert.notEqual(deck[i].id, deck[i - 1].id);
      }
    }
  }
});

test('game-02 judgeTapTimes handles Perfect, Good, Miss, early beat 1, and extra-tap anti-mash', () => {
  const targets = [0, 500, 1000, 1500];

  // Perfect hits including early beat 1 (-35ms)
  const perfectRes = logic.judgeTapTimes(targets, [-35, 520, 960, 1545]);
  assert.equal(perfectRes.perfectCount, 4);
  assert.equal(perfectRes.goodCount, 0);
  assert.equal(perfectRes.missCount, 0);
  assert.equal(perfectRes.extraCount, 0);
  assert.equal(perfectRes.passed, true);

  // Mix of Perfect, Good, and 1 Miss => 3/4 = 75% >= 70% => pass
  const mixRes = logic.judgeTapTimes(targets, [0, 595, 1110]);
  assert.equal(mixRes.perfectCount, 1);
  assert.equal(mixRes.goodCount, 2);
  assert.equal(mixRes.missCount, 1);
  assert.equal(mixRes.passed, true);

  // Boundary checks: 50ms=perfect, 51ms=good, 120ms=good, 121ms=miss+extra
  const boundRes = logic.judgeTapTimes(targets, [50, 551, 1120, 1621]);
  assert.equal(boundRes.noteResults[0].grade, 'perfect');
  assert.equal(boundRes.noteResults[1].grade, 'good');
  assert.equal(boundRes.noteResults[2].grade, 'good');
  assert.equal(boundRes.noteResults[3].grade, 'miss');
  assert.equal(boundRes.extraCount, 1);
  assert.equal(boundRes.passed, true);

  // Mashing rests fails even when all targets are hit
  const mashRes = logic.judgeTapTimes(targets, [0, 250, 500, 750, 1000, 1250, 1500]);
  assert.equal(mashRes.hitCount, 4);
  assert.equal(mashRes.extraCount, 3);
  assert.equal(mashRes.passed, false);

  // Live single-tap matcher marks used slot
  const used = {};
  const first = logic.judgeSingleTap(targets, used, 10);
  const second = logic.judgeSingleTap(targets, used, 15);
  assert.equal(first.grade, 'perfect');
  assert.equal(first.targetIndex, 0);
  assert.equal(second.grade, 'extra');
  assert.equal(second.targetIndex, -1);
});

test('game-02 BPM mode generates exactly one unique answer with realistic sorted options', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const cfg = logic.getDifficultyConfig(diff);
    for (let seed = 1; seed <= 10; seed++) {
      const rng = MT.theory.makeRng(seed * 193 + diff.length);
      const deck = logic.makeBpmDeck(diff, logic.TOTAL_ROUNDS, rng);
      assert.equal(deck.length, logic.TOTAL_ROUNDS);

      for (let i = 0; i < deck.length; i++) {
        const round = logic.makeBpmRound(i, rng, diff, deck[i]);
        assert.equal(round.options.length, 3);
        const vals = round.options.map((o) => o.value);
        assert.ok(vals[0] < vals[1] && vals[1] < vals[2], '昇順で並ぶこと');
        assert.equal(vals[1] - vals[0], cfg.bpmStep);
        assert.equal(vals[2] - vals[1], cfg.bpmStep);
        assert.ok(vals[0] >= 48 && vals[2] <= 205);

        const matches = vals.filter((v) => logic.judgeBpmChoice(round, v).ok);
        assert.deepEqual([...matches], [round.answerBpm]);
        assert.equal(round.options[round.answer].value, round.answerBpm);
        assert.ok(round.hint.length > 0 && round.explain.length > 0);
        // ヒントで正解BPMをそのまま漏らさない
        assert.equal(round.hint.includes(`BPM ${round.answerBpm}`), false);
      }
    }
  }
});
