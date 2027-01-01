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

function loadGame10Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '10-lyrics.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/10-lyrics.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/10-lyrics.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame10Logic, 'function');
  return sandbox.createGame10Logic(MT);
}

const logic = loadGame10Logic();
const KANA_ONLY_RE = /^[\u3041-\u3096\u30A1-\u30F6\u30FC]+$/;

test('game-10 metadata and data pools are valid against MT.theory.moraCount', () => {
  assert.equal(logic.LESSON_NN, '10');
  assert.equal(logic.TOTAL_ROUNDS, 10);
  assert.equal(logic.GRID_LEN, 8);
  assert.equal(logic.DIFFICULTIES.length, 3);

  for (const diff of ['easy', 'normal', 'hard']) {
    for (const item of logic.MORA_ITEMS[diff]) {
      assert.ok(KANA_ONLY_RE.test(item.reading), `reading がかなのみでない: ${item.reading}`);
      const c = MT.theory.moraCount(item.reading);
      assert.ok(c >= 3 && c <= 13, `モーラ数が想定範囲外: ${item.reading}=${c}`);
    }

    for (const item of logic.FURI_ITEMS[diff]) {
      assert.ok(KANA_ONLY_RE.test(item.reading), `furi reading がかなのみでない: ${item.reading}`);
      assert.equal(logic.isValidFuriPattern(item.pattern), true, `不正パターン: ${item.reading}`);
      const mc = MT.theory.moraCount(item.reading);
      assert.equal(logic.countPatternNotes(item.pattern), mc, `n の数とモーラ数が不一致: ${item.reading}`);
      assert.equal(item.notes.length, mc, `notes 数とモーラ数が不一致: ${item.reading}`);
      const init = logic.makeInitialFuriPattern(mc);
      assert.notDeepEqual([...init], [...item.pattern], `初期配置と正解が同一: ${item.reading}`);
    }

    for (const item of logic.ACCENT_ITEMS[diff]) {
      assert.ok(KANA_ONLY_RE.test(item.reading), `accent reading がかなのみでない: ${item.reading}`);
      const mc = MT.theory.moraCount(item.reading);
      assert.equal(item.good.length, mc, `good 長不一致: ${item.reading}`);
      assert.equal(item.bad.length, mc, `bad 長不一致: ${item.reading}`);
      assert.notDeepEqual([...item.good], [...item.bad], `good と bad が同一: ${item.reading}`);
    }
  }
});

test('game-10 every generated round has exactly one valid answer', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let seed = 1; seed <= 8; seed++) {
      const rng = MT.theory.makeRng(seed * 73 + diff.length);
      const deck = logic.makeDeck(diff, logic.TOTAL_ROUNDS, rng);
      assert.equal(deck.length, logic.TOTAL_ROUNDS);

      const seenTypes = new Set(deck.map((d) => d.type));
      assert.deepEqual([...seenTypes].sort(), ['accent', 'furi', 'mora']);

      for (let i = 0; i < deck.length; i++) {
        const round = logic.makeRound(i, rng, diff, deck[i]);
        assert.ok(round.prompt.length > 0);
        assert.ok(round.hint.length > 0);
        assert.ok(round.explain.length > 0);

        if (round.type === 'mora') {
          const expected = MT.theory.moraCount(round.reading);
          assert.equal(round.answer, expected);
          assert.equal(round.options.length, 4);
          const uniq = new Set(round.options.map((o) => o.value));
          assert.equal(uniq.size, 4);
          const matches = round.options.filter((o) => logic.judgeAnswer(round, o.value).ok);
          assert.equal(matches.length, 1);
          assert.equal(matches[0].value, expected);
        } else if (round.type === 'furi') {
          assert.equal(logic.judgeAnswer(round, round.pattern).ok, true);
          assert.equal(logic.judgeAnswer(round, round.initialPattern).ok, false);
          assert.equal(logic.judgeAnswer(round, ['s', 'n', 'n', 'n', 'n', 'r', 'r', 'r']).ok, false);
          const wrongLen = round.pattern.slice(0, 7);
          assert.equal(logic.judgeAnswer(round, wrongLen).ok, false);
          const evs = logic.buildFuriPlaybackEvents(round.pattern, round.notes);
          assert.ok(evs.length >= round.moraCount);
        } else {
          assert.equal(round.options.length, 2);
          const matches = [0, 1].filter((idx) => logic.judgeAnswer(round, idx).ok);
          assert.deepEqual(matches, [round.answer]);
        }
      }
    }
  }
});

test('game-10 cycleSlotValue always preserves a valid 8-slot furi pattern', () => {
  let pat = logic.makeInitialFuriPattern(5);
  assert.deepEqual([...pat], ['n', 'n', 'n', 'n', 'n', 'r', 'r', 'r']);

  // 先頭は s にならず n <-> r で切り替わる
  pat = logic.cycleSlotValue(pat, 0);
  assert.equal(pat[0], 'r');
  assert.equal(logic.isValidFuriPattern(pat), true);

  pat = logic.cycleSlotValue(pat, 0);
  assert.equal(pat[0], 'n');
  assert.equal(logic.isValidFuriPattern(pat), true);

  // 連続した s の先頭を r にすると後続の s も r に正規化される
  let chained = ['n', 'n', 's', 's', 'n', 'r', 'r', 'r'];
  chained = logic.cycleSlotValue(chained, 1); // n -> s
  assert.deepEqual([...chained], ['n', 's', 's', 's', 'n', 'r', 'r', 'r']);
  assert.equal(logic.isValidFuriPattern(chained), true);

  chained = logic.cycleSlotValue(chained, 1); // s -> r (2,3 も r)
  assert.deepEqual([...chained], ['n', 'r', 'r', 'r', 'n', 'r', 'r', 'r']);
  assert.equal(logic.isValidFuriPattern(chained), true);

  // slotsFromPattern は splitMora の順に流し込む
  const slots = logic.slotsFromPattern('あおいそら', ['n', 'n', 'n', 's', 'n', 'n', 's', 'r']);
  assert.deepEqual(
    [...slots.map((s) => s.label)],
    ['あ', 'お', 'い', 'ー', 'そ', 'ら', 'ー', '休']
  );
});

test('game-10 buildMoraOptions and playback events work standalone', () => {
  const rng = MT.theory.makeRng(2027);
  for (let ans = 3; ans <= 12; ans++) {
    const opts = logic.buildMoraOptions(ans, rng);
    assert.equal(opts.length, 4);
    assert.equal(new Set(opts).size, 4);
    assert.ok(opts.includes(ans));
    const sorted = [...opts].sort((a, b) => a - b);
    assert.deepEqual([...opts], sorted);
  }

  for (const diff of ['easy', 'normal', 'hard']) {
    const r = logic.makeRound(0, rng, diff);
    assert.ok(r.prompt.length > 0);
  }

  const moraEvs = logic.buildMoraPlaybackEvents('しゃしん');
  assert.equal(moraEvs.length, MT.theory.moraCount('しゃしん'));
  assert.equal(moraEvs.length, 3);

  const accEvs = logic.buildAccentPlaybackEvents(['H', 'L', 'L']);
  assert.equal(accEvs.length, 3);
  assert.deepEqual([...accEvs.map((e) => e.notes[0])], [logic.HIGH_MIDI, logic.LOW_MIDI, logic.LOW_MIDI]);
});
