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

test('game-13 defines 5 stages ending with nonstop boss and expanding genre pools', () => {
  assert.equal(logic.LESSON_NN, '13');
  assert.equal(logic.STAGES.length, 5);
  assert.deepEqual(
    [...logic.STAGES.map((s) => s.id)],
    ['basic-3', 'expand-5', 'full-7', 'card-quiz', 'boss-nonstop']
  );
  assert.deepEqual(
    [...logic.STAGES.map((s) => s.genreIds.length)],
    [3, 5, 7, 7, 7]
  );
  assert.equal(logic.STAGES[4].boss, true);
  assert.equal(logic.STAGES[4].durationSec, 60);
  assert.equal(logic.STAGES[0].boss, false);

  for (const st of logic.STAGES) {
    assert.ok(st.name.length > 0);
    assert.ok(st.goal.length > 0);
    const pads = logic.buildStagePads(st.id);
    assert.equal(pads.length, st.genreIds.length);
    for (let i = 0; i < pads.length; i++) {
      assert.equal(pads[i].key, `Digit${i + 1}`);
      assert.equal(pads[i].genreId, st.genreIds[i]);
      assert.ok(pads[i].label.length > 0);
    }
  }
});

test('game-13 defines all 7 genres with valid loops across variants and keys', () => {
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
        assert.ok(loop.bpm >= g.bpmMin && loop.bpm <= g.bpmMax, `${g.id} bpm=${loop.bpm} out of range`);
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

test('game-13 music theory correctness: degrees, chord tones, intervals, and genre rhythm traits', () => {
  const T = MT.theory;

  // 1) ロックの借用和音 ♭VII とパワーコード（ルート＋完全5度＝半音7＋オクターブ＝半音12）
  const rockLoop = logic.buildGenreLoop('rock', { variant: 0, key: 'C' });
  assert.deepEqual([...rockLoop.degrees], ['I', '♭VII', 'IV', 'I']);
  assert.deepEqual([...rockLoop.chordNames], ['C', 'Bb', 'F', 'C']);
  const rootPcC = T.parseChord('C').rootPc;
  const flatSevenPc = T.parseChord('Bb').rootPc;
  assert.equal((flatSevenPc - rootPcC + 12) % 12, 10, '♭VII は主音から短7度（10半音）');

  const powerEvents = rockLoop.events.filter((ev) => ev.inst === 'synth' && ev.beat === 2);
  assert.ok(powerEvents.length > 0);
  const pNotes = [...powerEvents[0].notes];
  assert.equal(pNotes[1] - pNotes[0], 7, 'パワーコード第2音は完全5度（7半音）');
  assert.equal(pNotes[2] - pNotes[0], 12, 'パワーコード第3音は完全8度（12半音）');
  assert.equal(T.pc(pNotes[0]), flatSevenPc, '2コード目のルートは Bb');

  // 2) バラードの分数コード V/VII（キーC なら G/B：ベース音が長7度＝11半音）
  const balladLoop = logic.buildGenreLoop('ballad', { variant: 0, key: 'C' });
  assert.deepEqual([...balladLoop.degrees], ['I', 'V/VII', 'VIm', 'IV']);
  assert.deepEqual([...balladLoop.chordNames], ['C', 'G/B', 'Am', 'F']);
  const parsedSlash = T.parseChord(balladLoop.chordNames[1]);
  assert.equal(parsedSlash.root, 'G');
  assert.equal(parsedSlash.bass, 'B');
  const slashBassEv = balladLoop.events.find((ev) => ev.inst === 'bass' && ev.beat === 2);
  assert.ok(slashBassEv, 'V/VII のベースイベントが存在する');
  assert.equal(T.pc(slashBassEv.notes[0]), parsedSlash.bassPc, '分数コードのベースは B');

  // 3) EDM の四つ打ち（全8拍にキック）＋裏拍オープンハイハット＋小室進行
  const edmLoop = logic.buildGenreLoop('edm', { variant: 0, key: 'C' });
  assert.deepEqual([...edmLoop.degrees], ['VIm', 'IV', 'V', 'I']);
  assert.deepEqual([...edmLoop.chordNames], ['Am', 'F', 'G', 'C']);
  const edmKickBeats = [...new Set(edmLoop.events.filter((e) => e.drum === 'kick').map((e) => e.beat))].sort((a, b) => a - b);
  assert.deepEqual(edmKickBeats, [0, 1, 2, 3, 4, 5, 6, 7], 'EDM は四つ打ち');
  const edmOpenHatBeats = [...new Set(edmLoop.events.filter((e) => e.drum === 'openhat').map((e) => e.beat))].sort((a, b) => a - b);
  assert.deepEqual(edmOpenHatBeats, [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5], 'EDM は裏拍オープンハット');

  // 4) シティポップのセブンス構成音一致（丸サ系：IVM7 → III7 → VIm7 → Vm7）
  const cpLoop = logic.buildGenreLoop('citypop', { variant: 0, key: 'C' });
  assert.deepEqual([...cpLoop.chordNames], ['Fmaj7', 'E7', 'Am7', 'Gm7']);
  for (let i = 0; i < cpLoop.chordNames.length; i++) {
    const expectedPcs = [...new Set(T.chordNotes(cpLoop.chordNames[i], { octave: 4 }).map((m) => T.pc(m)))].sort((a, b) => a - b);
    const epEv = cpLoop.events.find((ev) => ev.inst === 'epiano' && ev.beat === i * 2);
    assert.ok(epEv, `citypop chord ${i} epiano exists`);
    const actualPcs = [...new Set(epEv.notes.map((m) => T.pc(m)))].sort((a, b) => a - b);
    assert.deepEqual(actualPcs, expectedPcs, `citypop ${cpLoop.chordNames[i]} の構成音ピッチクラスが一致`);
  }
});

test('game-13 makeDeck and makeQuestion produce valid, non-repeating questions per stage', () => {
  for (const st of logic.STAGES) {
    const allowed = new Set(st.genreIds);
    for (let seed = 1; seed <= 6; seed++) {
      const rng = MT.theory.makeRng(seed * 97 + st.id.length);
      const deck = logic.makeDeck(st.id, st.count, rng);
      assert.equal(deck.length, st.count);

      for (let i = 0; i < deck.length; i++) {
        assert.ok(allowed.has(deck[i].genreId), `${st.id}: 許可外のジャンル ${deck[i].genreId}`);
        if (i > 0) {
          assert.notEqual(deck[i].genreId, deck[i - 1].genreId, `連続重複: ${st.id} seed=${seed} idx=${i}`);
        }

        const q = logic.makeQuestion(st.id, i, rng, deck[i]);
        assert.equal(q.pads.length, st.genreIds.length);
        assert.ok(q.answerIndex >= 0 && q.answerIndex < q.pads.length);
        assert.equal(q.pads[q.answerIndex].genreId, q.answerId);
        assert.equal(q.answerKey, `Digit${q.answerIndex + 1}`);
        assert.equal(logic.judgeAnswer(q, q.answerId).ok, true);
        assert.equal(logic.judgeAnswer(q, 'invalid').ok, false);
        assert.equal(logic.judgeAnswer(q, null).ok, false);
        assert.ok(q.prompt.length > 0);
        assert.ok(q.hint.length > 0);
        assert.ok(q.explain.length > 0);
      }
    }
  }
});

test('game-13 card-quiz trait cards never leak genre names', () => {
  const forbiddenNames = ['ボカロ', 'シティポップ', 'Lo-fi', 'ローファイ', 'K-POP', 'EDM', 'ロック', 'バラード'];
  const rng = MT.theory.makeRng(2027);

  for (const g of logic.GENRES) {
    const q = logic.makeQuestion('card-quiz', 0, rng, {
      index: 0,
      genreId: g.id,
      variant: 0,
      key: g.keys[0],
      bpm: g.bpms[0]
    });
    assert.equal(q.mode, 'card');
    assert.equal(q.cards.visible.length, 3);
    assert.ok(q.cards.hidden);
    assert.equal(q.cards.all.length, 4);

    for (const card of q.cards.all) {
      for (const name of forbiddenNames) {
        assert.ok(
          !card.value.includes(name),
          `カード文面にジャンル名 "${name}" が漏れています: ${g.id}/${card.key}: ${card.value}`
        );
      }
    }
  }
});

test('game-13 speed judgement and max score calculation', () => {
  const fast = logic.judgeSpeed(1.5, 10);
  const mid = logic.judgeSpeed(5.0, 10);
  const slow = logic.judgeSpeed(8.5, 10);
  const over = logic.judgeSpeed(10.5, 10);
  const overAllowed = logic.judgeSpeed(10.5, 8, { allowOvertime: true });

  assert.equal(fast.kind, 'perfect');
  assert.equal(mid.kind, 'ok');
  assert.equal(slow.kind, 'good');
  assert.equal(over.kind, 'miss');
  assert.equal(over.bonus, 0);
  assert.equal(overAllowed.kind, 'good');
  assert.ok(fast.bonus > mid.bonus && mid.bonus > slow.bonus && slow.bonus >= 0);

  assert.equal(logic.calcMaxScore(1, 30), 130);
  assert.ok(logic.calcMaxScore(10) > 1300);
});
