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

function loadGame09Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '09-melody.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/09-melody.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/09-melody.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame09Logic, 'function');
  return sandbox.createGame09Logic(MT);
}

const logic = loadGame09Logic();

test('game-09 constants cover 4 chords x 2 bars = 8 bars and 16 strong-beat targets', () => {
  assert.equal(logic.LESSON_NN, '09');
  assert.equal(logic.KEY_FROM, 60);
  assert.equal(logic.KEY_TO, 72);
  assert.equal(logic.BARS_PER_CHORD, 2);
  assert.equal(logic.CHORDS_PER_RUN, 4);
  assert.equal(logic.TOTAL_BARS, 8);
  assert.equal(logic.TOTAL_BEATS, 32);
  assert.equal(logic.TARGET_BEATS.length, 16);
  assert.deepEqual(
    [...logic.TARGET_BEATS],
    [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30]
  );
  assert.equal(logic.MAX_SCORE, 1600);
});

test('game-09 all progressions across difficulties are diatonic and well-formed', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const progs = logic.getProgressions(diff);
    assert.ok(progs.length >= 4, `diff=${diff} should have at least 4 progressions`);

    for (const prog of progs) {
      const session = logic.createSession(diff, prog);
      assert.equal(session.chordBlocks.length, 4, `${prog.id}: 4 chords expected`);
      assert.equal(session.slots.length, 16, `${prog.id}: 16 slots expected`);

      for (const block of session.chordBlocks) {
        assert.ok(block.chordToneMidis.length >= 3, `${prog.id} ${block.chordName}: chord tones >= 3`);
        assert.ok(block.scaleMidis.length >= 7, `${prog.id}: scale tones >= 7`);

        const scaleSet = new Set(block.scaleMidis);
        for (const m of block.chordToneMidis) {
          assert.ok(m >= logic.KEY_FROM && m <= logic.KEY_TO, `${prog.id}: midi ${m} in keyboard range`);
          assert.ok(scaleSet.has(m), `${prog.id} ${block.chordName}: chord tone ${m} must be inside key scale`);
        }

        // 2小節ずつ（8拍ずつ）並ぶことを確認
        assert.equal(block.endBeat - block.startBeat, 8);
        assert.equal(block.endBar - block.startBar, 1);
      }

      // 各スロットの判定一致を確認
      for (const slot of session.slots) {
        const expectedBlock = logic.getChordBlockAtBeat(session, slot.beat);
        assert.equal(slot.chordName, expectedBlock.chordName);
      }
    }
  }

  // フラット系キーの綴りが維持されていること
  const bbProg = logic.getProgressions('hard').find((p) => p.id === 'hard-bb-oudou');
  const bbSession = logic.createSession('hard', bbProg);
  assert.deepEqual([...bbSession.chordBlocks[0].chordToneNames], ['E♭', 'G', 'B♭', 'D']);
});

test('game-09 classifyMidi distinguishes chord tones, scale tones, and out-of-scale tones', () => {
  // キー C メジャー / コード C
  for (const m of [60, 64, 67, 72]) {
    const r = logic.classifyMidi({ chordName: 'C', keyRoot: 'C', scale: 'major' }, m);
    assert.equal(r.kind, 'chord');
    assert.equal(r.points, logic.SCORE_CHORD);
  }
  for (const m of [62, 65, 69, 71]) {
    const r = logic.classifyMidi({ chordName: 'C', keyRoot: 'C', scale: 'major' }, m);
    assert.equal(r.kind, 'scale');
    assert.equal(r.points, logic.SCORE_SCALE);
  }
  for (const m of [61, 63, 66, 68, 70]) {
    const r = logic.classifyMidi({ chordName: 'C', keyRoot: 'C', scale: 'major' }, m);
    assert.equal(r.kind, 'out');
    assert.equal(r.points, logic.SCORE_MISS);
  }

  // キー D メジャー / コード F#m7（F#, A, C#, E）
  for (const m of [61, 64, 66, 69]) {
    const r = logic.classifyMidi({ chordName: 'F#m7', keyRoot: 'D', scale: 'major' }, m);
    assert.equal(r.kind, 'chord');
  }
  for (const m of [62, 67, 71]) {
    const r = logic.classifyMidi({ chordName: 'F#m7', keyRoot: 'D', scale: 'major' }, m);
    assert.equal(r.kind, 'scale');
  }
  for (const m of [60, 63, 65, 68, 70, 72]) {
    const r = logic.classifyMidi({ chordName: 'F#m7', keyRoot: 'D', scale: 'major' }, m);
    assert.equal(r.kind, 'out');
  }
});

test('game-09 findTargetSlotIndex has disjoint windows and skips filled slots', () => {
  const session = logic.pickSession('easy', MT.theory.makeRng(7));
  const empty = new Array(session.slots.length).fill(null);

  assert.equal(logic.findTargetSlotIndex(0.0, session.slots, empty), 0);
  assert.equal(logic.findTargetSlotIndex(0.8, session.slots, empty), 0);
  assert.equal(logic.findTargetSlotIndex(1.0, session.slots, empty), -1);
  assert.equal(logic.findTargetSlotIndex(1.9, session.slots, empty), 1);
  assert.equal(logic.findTargetSlotIndex(30.5, session.slots, empty), 15);
  assert.equal(logic.findTargetSlotIndex(31.2, session.slots, empty), -1);

  const filled = empty.slice();
  filled[0] = { kind: 'chord' };
  assert.equal(logic.findTargetSlotIndex(0.1, session.slots, filled), -1);
});

test('game-09 judgeTiming returns expected accuracy labels', () => {
  assert.equal(logic.judgeTiming(0.1, 60).grade, 'perfect');
  assert.equal(logic.judgeTiming(-0.35, 60).grade, 'good');
  assert.equal(logic.judgeTiming(0.7, 60).grade, 'ok');
  assert.equal(logic.judgeTiming(0.7, 60).label, 'ちょい遅め');
  assert.equal(logic.judgeTiming(-0.7, 60).label, 'ちょい早め');
});

test('game-09 summarizeRun computes scores, 10-point scale, combos, and reviews accurately', () => {
  const session = logic.pickSession('easy', MT.theory.makeRng(12));

  // 全16拍コードトーン = 1600 / 1600 (10/10)
  const allChord = session.slots.map((s) => logic.classifyMidi(s, s.chordToneMidis[0]));
  const sAll = logic.summarizeRun(session, allChord);
  assert.equal(sAll.score, 1600);
  assert.equal(sAll.score10, 10);
  assert.equal(sAll.rate, 100);
  assert.equal(sAll.chordCount, 16);
  assert.equal(sAll.maxCombo, 16);
  assert.equal(sAll.review.length, 0);

  // 15コードトーン + 1スケール内 = 1540 → 9/10（満点誤判定しない）
  const almost = allChord.slice();
  const nonChordScaleMidi = session.slots[0].scaleMidis.find(
    (m) => !session.slots[0].chordToneMidis.includes(m)
  );
  almost[0] = logic.classifyMidi(session.slots[0], nonChordScaleMidi);
  const sAlmost = logic.summarizeRun(session, almost);
  assert.equal(sAlmost.score, 1540);
  assert.equal(sAlmost.score10, 9);

  // 10コードトーン + 3スケール内 + 3未入力 = 1120 (70% -> 7/10 クリアライン)
  const border = new Array(16).fill(null);
  for (let i = 0; i < 10; i++) border[i] = allChord[i];
  for (let i = 10; i < 13; i++) {
    const scMidi = session.slots[i].scaleMidis.find(
      (m) => !session.slots[i].chordToneMidis.includes(m)
    );
    border[i] = logic.classifyMidi(session.slots[i], scMidi);
  }
  const sBorder = logic.summarizeRun(session, border);
  assert.equal(sBorder.score, 1120);
  assert.equal(sBorder.score10, 7);
  assert.equal(sBorder.rate, 70);
  assert.equal(sBorder.missCount, 3);
  assert.equal(sBorder.maxCombo, 13);
  assert.equal(sBorder.review.length, 3);

  // スケール内1音 + スケール外15音 = 40 → 0/10（XP水増しなし）
  const low = session.slots.map((s, idx) => {
    if (idx === 0) {
      const scMidi = s.scaleMidis.find((m) => !s.chordToneMidis.includes(m));
      return logic.classifyMidi(s, scMidi);
    }
    const outMidi = [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72].find(
      (m) => !s.scaleMidis.includes(m)
    );
    return logic.classifyMidi(s, outMidi);
  });
  const sLow = logic.summarizeRun(session, low);
  assert.equal(sLow.score, 40);
  assert.equal(sLow.score10, 0);
  assert.equal(sLow.outCount, 15);
  assert.equal(sLow.review.length, 15);
});

test('game-09 backing events stay strictly below melody register and playback appends recorded notes', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (const prog of logic.getProgressions(diff)) {
      const session = logic.createSession(diff, prog);
      const backing = logic.buildBackingEvents(session);
      assert.ok(backing.length > 0);

      for (const ev of backing) {
        if (ev.inst === 'piano') {
          for (const n of ev.notes) {
            assert.ok(n >= 48 && n <= 59, `${prog.id}: chord note ${n} in C3..B3`);
          }
        }
        if (ev.inst === 'bass') {
          for (const n of ev.notes) {
            assert.ok(n >= 36 && n <= 47, `${prog.id}: bass note ${n} in C2..B2`);
          }
        }
      }

      const rec = [
        { beat: 0, midi: 64, len: 1, kind: 'chord' },
        { beat: 4.5, midi: 67, len: 0.5, kind: 'chord' }
      ];
      const full = logic.buildPlaybackEvents(session, rec);
      assert.equal(full.length, backing.length + rec.length);
    }
  }
});
