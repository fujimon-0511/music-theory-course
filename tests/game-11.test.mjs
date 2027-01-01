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

function loadGame11Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '11-structure.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/11-structure.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/11-structure.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame11Logic, 'function');
  return sandbox.createGame11Logic(MT);
}

const logic = loadGame11Logic();

test('game-11 metadata, seconds math, and section chords are valid', () => {
  assert.equal(logic.LESSON_NN, '11');
  assert.equal(logic.TOTAL_ROUNDS, 8);
  assert.equal(logic.DIFFICULTIES.length, 3);
  assert.ok(logic.SECTIONS.length >= 8);

  assert.equal(logic.barSeconds(120, 4), 2);
  assert.equal(logic.barSeconds(160, 4), 1.5);
  assert.equal(logic.sectionSeconds(8, 120, 4), 16);
  assert.equal(logic.sectionSeconds(20, 160, 4), 30);
  assert.equal(logic.sectionSeconds(8, 128, 4), 15);
  assert.equal(logic.sectionSeconds(36, 144, 4), 60);
  assert.equal(logic.barSeconds(120, 3), 1.5);

  assert.equal(logic.formatSec(30), '30.0秒');
  assert.equal(logic.formatSec(176), '2分56秒');
  assert.equal(logic.formatSec(120), '2分00秒');

  for (const sec of logic.SECTIONS) {
    assert.ok(sec.chords.length > 0, `chords が空: ${sec.id}`);
    assert.ok(sec.allowedBars.includes(sec.defaultBars), `defaultBars が allowedBars に無い: ${sec.id}`);
    for (const ch of sec.chords) {
      assert.ok(MT.theory.parseChord(ch), `不正コード: ${sec.id} ${ch}`);
      assert.ok(MT.theory.chordNotes(ch, { octave: sec.octave }).length >= 3);
    }
    const evs = logic.buildSectionClipEvents(sec.id, 0, 4);
    assert.ok(evs.length > 0, `音声イベントが空: ${sec.id}`);
  }
});

test('game-11 every build mission solution passes, initial fails, and empty fails', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const missions = logic.BUILD_MISSIONS[diff];
    assert.equal(missions.length, 5, `${diff} のミッション数は5`);

    for (const m of missions) {
      assert.ok(m.bpm > 0);
      assert.ok(m.solution.length > 0);
      assert.ok(m.solution.length <= logic.MAX_SLOTS);

      for (const sl of m.solution) {
        const sec = logic.getSection(sl.id);
        assert.ok(sec, `未知セクション: ${m.id} ${sl.id}`);
        assert.ok(m.palette.includes(sl.id), `パレット外のセクション: ${m.id} ${sl.id}`);
        assert.ok(sec.allowedBars.includes(sl.bars), `allowedBars 外: ${m.id} ${sl.id} ${sl.bars}`);
      }

      const solEval = logic.evaluateBuild(m, m.solution);
      assert.equal(solEval.ok, true, `模範構成が不合格: ${m.id} ${JSON.stringify(solEval.checks)}`);

      const initEval = logic.evaluateBuild(m, m.initial);
      assert.equal(initEval.ok, false, `初期配置が最初から合格している: ${m.id}`);

      const emptyEval = logic.evaluateBuild(m, []);
      assert.equal(emptyEval.ok, false, `空構成が合格している: ${m.id}`);

      const preview = logic.buildStructurePreviewEvents(m.solution);
      assert.ok(preview.events.length > 0);
      assert.equal(preview.markers.length, m.solution.length);
    }
  }
});

test('game-11 every generated deck and round has valid unique answers', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let seed = 1; seed <= 8; seed++) {
      const rng = MT.theory.makeRng(seed * 113 + diff.length);
      const deck = logic.makeDeck(diff, rng);
      assert.equal(deck.length, logic.TOTAL_ROUNDS);

      const types = deck.map((d) => d.type);
      assert.equal(types.filter((t) => t === 'build').length, 5);
      assert.equal(types.filter((t) => t === 'calc').length, 1);
      assert.equal(types.filter((t) => t === 'role').length, 1);
      assert.equal(types.filter((t) => t === 'listen').length, 1);

      for (let i = 0; i < deck.length; i++) {
        const round = logic.makeRound(i, rng, diff, deck[i]);
        assert.ok(round.prompt.length > 0);
        assert.ok(round.hint.length > 0);
        assert.ok(round.explain.length > 0);

        if (round.type === 'build') {
          assert.equal(logic.evaluateBuild(round.mission, round.mission.solution).ok, true);
          assert.equal(logic.evaluateBuild(round.mission, round.mission.initial).ok, false);
        } else {
          assert.equal(round.options.length, 4);
          const labels = round.options.map((o) => o.label);
          assert.equal(new Set(labels).size, 4, `選択肢が重複: ${round.type} ${labels}`);
          const matches = [0, 1, 2, 3].filter((idx) => logic.judgeQuizAnswer(round, idx).ok);
          assert.deepEqual([...matches], [round.answer]);
        }

        if (round.type === 'listen') {
          const evs = logic.buildTransitionEvents(round.transitionId);
          assert.ok(evs.length >= 4);
        }
      }
    }
  }
});

test('game-11 cycleSlotBars and calcStructureStats behave accurately', () => {
  assert.equal(logic.cycleSlotBars('intro', 2), 4);
  assert.equal(logic.cycleSlotBars('intro', 4), 8);
  assert.equal(logic.cycleSlotBars('intro', 8), 2);
  assert.equal(logic.cycleSlotBars('last', 8), 16);
  assert.equal(logic.cycleSlotBars('last', 16), 8);

  const stats = logic.calcStructureStats([
    { id: 'intro', bars: 4 },
    { id: 'a', bars: 8 },
    { id: 'chorus', bars: 8 }
  ], 120, 4);
  assert.equal(stats.totalBars, 20);
  assert.equal(stats.totalSec, 40);
  assert.equal(stats.introSec, 8);
  assert.equal(stats.chorusBars, 8);
  assert.equal(stats.chorusCount, 1);
  assert.equal(stats.firstId, 'intro');
  assert.equal(stats.lastId, 'chorus');
  assert.equal(Math.round(stats.chorusRatio * 100), 40);

  const noIntroStats = logic.calcStructureStats([
    { id: 'chorus', bars: 8 },
    { id: 'intro', bars: 4 }
  ], 120, 4);
  assert.equal(noIntroStats.introSec, 0);
  assert.equal(noIntroStats.firstId, 'chorus');
});
