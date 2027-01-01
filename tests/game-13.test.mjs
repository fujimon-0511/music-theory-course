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

function loadGame13Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '13-genres.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/13-genres.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/13-genres.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame13Logic, 'function');
  return sandbox.createGame13Logic(MT);
}

const logic = loadGame13Logic();

test('game-13 defines all 7 target genres with valid loops across variants and keys', () => {
  assert.equal(logic.LESSON_NN, '13');
  assert.equal(logic.TOTAL_ROUNDS, 10);
  const expectedIds = ['vocaloid', 'citypop', 'lofi', 'kpop', 'edm', 'rock', 'ballad'];
  assert.deepEqual([...logic.GENRES.map((g) => g.id)], expectedIds);

  const validDrums = new Set(['kick', 'snare', 'hat', 'openhat', 'clap', 'rim']);
  const validInsts = new Set(['piano', 'epiano', 'synth', 'pad', 'bass', 'pluck', 'lead']);

  for (const g of logic.GENRES) {
    assert.ok(g.keys.length >= 2);
    assert.ok(g.progressions.length >= 2);
    assert.equal(g.progressions.length, g.progNames.length);

    for (let v = 0; v < g.progressions.length; v++) {
      for (const key of g.keys) {
        const loop = logic.buildGenreLoop(g.id, { variant: v, key });
        assert.ok(loop, `loop generated for ${g.id} v=${v} key=${key}`);
        assert.equal(loop.chordNames.length, g.progressions[v].length);
        assert.equal(loop.beats, 8);
        assert.ok(loop.bpm >= 60 && loop.bpm <= 190);
        assert.ok(loop.events.length > 0);

        for (const ev of loop.events) {
          assert.ok(typeof ev.beat === 'number' && ev.beat >= 0 && ev.beat < 8);
          if (ev.drum) {
            assert.ok(validDrums.has(ev.drum), `invalid drum: ${ev.drum}`);
          }
          if (ev.notes) {
            assert.ok(Array.isArray(ev.notes) && ev.notes.length > 0);
            assert.ok(validInsts.has(ev.inst), `invalid inst: ${ev.inst}`);
            for (const m of ev.notes) {
              assert.ok(m >= 24 && m <= 108, `midi out of range: ${m} in ${g.id}`);
            }
          }
        }
      }
    }
  }
});

test('game-13 every generated round has exactly one correct answer among distinct options', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const expectedCount = diff === 'easy' ? 3 : 4;
    for (let seed = 1; seed <= 10; seed++) {
      const rng = MT.theory.makeRng(seed * 73 + diff.length);
      const deck = logic.makeDeck(diff, logic.TOTAL_ROUNDS, rng);
      assert.equal(deck.length, logic.TOTAL_ROUNDS);

      const seenGenres = new Set(deck.map((d) => d.genreId));
      assert.equal(seenGenres.size, 7, `all 7 genres included: diff=${diff} seed=${seed}`);

      for (let i = 1; i < deck.length; i++) {
        assert.notEqual(
          deck[i].genreId,
          deck[i - 1].genreId,
          `連続重複を検出: diff=${diff} seed=${seed} index=${i}`
        );
      }

      for (let i = 0; i < deck.length; i++) {
        const round = logic.makeRound(i, rng, diff, deck[i]);
        assert.equal(round.options.length, expectedCount);

        const vals = round.options.map((o) => o.value);
        assert.equal(new Set(vals).size, expectedCount, '選択肢に重複がない');

        const matches = round.options.filter((o) => logic.judgeAnswer(round, o.value).ok);
        assert.deepEqual([...matches.map((m) => m.value)], [round.answerId]);
        assert.equal(round.options[round.answerIndex].value, round.answerId);
        assert.ok(round.prompt.length > 0);
        assert.ok(round.hint.length > 0);
        assert.ok(round.explain.length > 0);
      }
    }
  }
});

test('game-13 hard mode trait cards do not leak any genre name', () => {
  const forbiddenNames = ['ボカロ', 'シティポップ', 'Lo-fi', 'ローファイ', 'K-POP', 'EDM', 'ロック', 'バラード'];
  const rng = MT.theory.makeRng(2027);

  for (const g of logic.GENRES) {
    const round = logic.makeRound(0, rng, 'hard', {
      index: 0,
      genreId: g.id,
      variant: 0,
      key: g.keys[0],
      bpm: g.bpms[0]
    });
    assert.equal(round.mode, 'card');
    assert.equal(round.cards.visible.length, 3);
    assert.ok(round.cards.hidden);
    assert.equal(round.cards.all.length, 4);

    for (const card of round.cards.all) {
      for (const name of forbiddenNames) {
        assert.ok(
          !card.value.includes(name),
          `カード文面にジャンル名 "${name}" が漏れています: ${g.id}/${card.key}: ${card.value}`
        );
      }
    }
  }
});

test('game-13 makeRound works standalone without deckItem and judgeAnswer rejects invalid picks', () => {
  const rng = MT.theory.makeRng(99);
  for (const diff of ['easy', 'normal', 'hard']) {
    const round = logic.makeRound(0, rng, diff);
    assert.equal(logic.judgeAnswer(round, round.answerId).ok, true);
    assert.equal(logic.judgeAnswer(round, 'invalid').ok, false);
    assert.equal(logic.judgeAnswer(round, null).ok, false);
  }
});
