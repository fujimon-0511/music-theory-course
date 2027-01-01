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

function loadGame12Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '12-arrange.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/12-arrange.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/12-arrange.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame12Logic, 'function');
  return sandbox.createGame12Logic(MT);
}

const logic = loadGame12Logic();

test('game-12 theory: progression degrees, chord tones, bass intervals, and band separation', () => {
  assert.equal(logic.LESSON_NN, '12');
  assert.equal(logic.KEY_ROOT, 'C');
  assert.equal(logic.BEATS_PER_BAR, 4);
  assert.equal(logic.TOTAL_BEATS, 8);
  assert.equal(logic.CHORDS.length, 4);

  // 王道進行 IVM7 -> V7 -> IIIm7 -> VIm（キー C）
  assert.deepEqual(
    [...logic.CHORDS.map((c) => c.degree)],
    ['IVM7', 'V7', 'IIIm7', 'VIm']
  );
  assert.deepEqual(
    [...logic.CHORDS.map((c) => c.name)],
    ['Fmaj7', 'G7', 'Em7', 'Am']
  );

  for (let i = 0; i < logic.CHORDS.length; i++) {
    const ch = logic.CHORDS[i];
    const minChord = Math.min(...ch.chordMidis);
    const maxChord = Math.max(...ch.chordMidis);
    const minTop = Math.min(...ch.topMidis);
    const maxTop = Math.max(...ch.topMidis);

    // 音域のすみ分け（ベース C2〜B2 < コード中音 < 上モノ C5〜B5）
    assert.ok(ch.bassMidi >= 36 && ch.bassMidi <= 47, `bass out of C2-B2: ${ch.name}`);
    assert.equal(ch.octaveMidi - ch.bassMidi, 12, `octave interval mismatch: ${ch.name}`);
    assert.equal(ch.fifthMidi - ch.bassMidi, 7, `perfect 5th interval mismatch: ${ch.name}`);
    assert.ok(ch.bassMidi < minChord, `bass should sit below chord: ${ch.name}`);
    assert.ok(maxChord < minTop, `chord should sit below top: ${ch.name}`);
    assert.ok(minTop >= 72 && maxTop <= 83, `top should stay within C5-B5: ${ch.name}`);

    // コード構成音のピッチクラス一致確認
    const expectedPcs = new Set(
      ch.parsed.intervals.map((semi) => MT.theory.pc(ch.parsed.rootPc + semi))
    );
    for (const m of ch.chordMidis) {
      assert.ok(expectedPcs.has(MT.theory.pc(m)), `chord note ${m} not in ${ch.name}`);
    }
    for (const m of ch.topMidis) {
      assert.ok(expectedPcs.has(MT.theory.pc(m)), `top note ${m} not in ${ch.name}`);
    }

    // LEAD_MELODY の全音が対応コードのコードトーンであること
    const mel = logic.LEAD_MELODY[i];
    assert.ok(mel.length > 0);
    for (const note of mel) {
      assert.ok(note.m >= 72 && note.m <= 81, `lead note out of range: ${note.m}`);
      assert.ok(
        expectedPcs.has(MT.theory.pc(note.m)),
        `lead note ${note.m} is not a chord tone of ${ch.name}`
      );
    }
  }
});

test('game-12 stages and scenes structure', () => {
  assert.ok(logic.STAGES.length >= 4 && logic.STAGES.length <= 6);
  assert.equal(logic.STAGES[logic.STAGES.length - 1].boss, true, '最後のステージはボスであること');

  const ids = new Set();
  for (const stg of logic.STAGES) {
    assert.ok(stg.id && stg.name && stg.goal);
    assert.equal(ids.has(stg.id), false);
    ids.add(stg.id);
  }

  // 全シーンが一意の4パート状態を持つこと
  const sigs = new Set();
  for (const sc of logic.SCENES) {
    const sig = logic.PART_IDS.map((pid) => sc.state[pid]).join('|');
    assert.equal(sigs.has(sig), false, `重複シーン: ${sc.id}`);
    sigs.add(sig);
  }
  assert.ok(sigs.size >= 8);
});

test('game-12 controls (1-4 ON/OFF, Q/W/E/R pattern) and autoplay convergence', () => {
  // キーマッピング検証
  assert.deepEqual(
    { ...logic.parseControlKey('Digit1', false) },
    { partId: 'drums', action: 'toggle', index: 0 }
  );
  assert.equal(logic.parseControlKey('KeyQ', false), null);
  assert.deepEqual(
    { ...logic.parseControlKey('KeyQ', true) },
    { partId: 'drums', action: 'pattern', index: 0 }
  );

  // 全ステージの全指令で getNextAutoKey が確実に目標状態に収束すること
  for (const stg of logic.STAGES) {
    if (stg.mode === 'missing') continue;
    const rng = MT.theory.makeRng(42);
    const cues = logic.makeStageCues(stg.id, rng, { quick: false });
    assert.equal(cues.length, stg.count);

    let state = logic.getInitialMixState(stg.id);
    const remembered = logic.makeRemembered(state);

    for (const cue of cues) {
      let steps = 0;
      while (steps < 20) {
        const code = logic.getNextAutoKey(state, cue.targetState, remembered, cue.allowPattern);
        if (!code) break;
        const parsed = logic.parseControlKey(code, cue.allowPattern);
        assert.ok(parsed, `無効な自動キー: ${code}`);
        if (parsed.action === 'toggle') {
          state = logic.togglePart(state, parsed.partId, remembered);
        } else {
          state = logic.cyclePattern(state, parsed.partId, remembered);
        }
        steps += 1;
      }
      const res = logic.judgeMixState(state, cue.targetState, cue.allowPattern);
      assert.equal(res.ok, true, `収束失敗: stage=${stg.id} cue=${cue.id} steps=${steps}`);
      assert.ok(steps <= 16, `手数が多すぎる: ${steps}`);
    }
  }
});

test('game-12 missing stage cues have strictly one muted part and timing judgment works', () => {
  const rng = MT.theory.makeRng(123);
  const cues = logic.makeStageCues('missing', rng, { quick: false });
  assert.equal(cues.length, 8);

  const seenParts = new Set();
  for (const cue of cues) {
    const offParts = logic.PART_IDS.filter((pid) => cue.targetState[pid] === 'off');
    assert.deepEqual([...offParts], [cue.missingPart]);
    assert.equal(logic.PART_IDS[cue.answerIndex], cue.missingPart);
    seenParts.add(cue.missingPart);

    // 1小節以内の正解 -> perfect
    const fast = logic.judgeMissingTap(cue, cue.answerIndex, 10.8, 10.0, 2.0, 0);
    assert.equal(fast.ok, true);
    assert.equal(fast.kind, 'perfect');

    // 2小節以内の正解 -> good
    const mid = logic.judgeMissingTap(cue, cue.answerIndex, 13.5, 10.0, 2.0, 0);
    assert.equal(mid.ok, true);
    assert.equal(mid.kind, 'good');

    // 不正解パート -> miss
    const wrongIdx = (cue.answerIndex + 1) % 4;
    const wrong = logic.judgeMissingTap(cue, wrongIdx, 10.5, 10.0, 2.0, 0);
    assert.equal(wrong.ok, false);
    assert.equal(wrong.kind, 'miss');

    // 2小節超過 -> miss
    const late = logic.judgeMissingTap(cue, cue.answerIndex, 14.5, 10.0, 2.0, 0);
    assert.equal(late.ok, false);
    assert.equal(late.kind, 'miss');
  }
  assert.equal(seenParts.size, 4, '4パートすべてが出題されること');
});

test('game-12 AudioContext bar-head timing judgment and maxScore alignment with MTG', () => {
  // 余裕を持って完成 -> perfect
  assert.equal(logic.judgeTimingAtBar(11.0, 10.0, 14.0, 0, MTG.judgeTiming), 'perfect');
  // 締切直前 -> ok
  assert.equal(logic.judgeTimingAtBar(13.6, 10.0, 14.0, 0, MTG.judgeTiming), 'ok');
  // 猶予窓（+0.08s）内 -> good
  assert.equal(logic.judgeTimingAtBar(14.08, 10.0, 14.0, 0, MTG.judgeTiming), 'good');
  // 遅延補正 +0.10s があれば 14.15s でも 14.05s 扱いで good
  assert.equal(logic.judgeTimingAtBar(14.15, 10.0, 14.0, 0.10, MTG.judgeTiming), 'good');
  // 猶予窓超過 -> miss
  assert.equal(logic.judgeTimingAtBar(14.3, 10.0, 14.0, 0, MTG.judgeTiming), 'miss');

  // calcMaxScore が MTG.createScore の全 perfect 合計と一致し ★3 になること
  for (const n of [3, 4, 6, 8]) {
    const sc = MTG.createScore({ lives: 3 });
    for (let i = 0; i < n; i++) sc.hit('perfect');
    const max = logic.calcMaxScore(n);
    assert.equal(sc.state().score, max);
    assert.equal(MTG.stars(sc.state().score, max, false), 3);
  }
});

test('game-12 buildBarEvents and buildEvents stay within valid beats and include drum/notes', () => {
  const full = logic.fullState();
  const bar0 = logic.buildBarEvents(full, 0);
  const bar1 = logic.buildBarEvents(full, 1);
  assert.ok(bar0.length > 0 && bar1.length > 0);
  for (const ev of bar0.concat(bar1)) {
    assert.ok(ev.beat >= 0 && ev.beat < logic.BEATS_PER_BAR, `bar beat out of range: ${ev.beat}`);
    assert.ok(ev.drum || (Array.isArray(ev.notes) && ev.notes.length > 0));
  }

  const twoBars = logic.buildEvents(full);
  assert.equal(twoBars.length, bar0.length + bar1.length);
  for (const ev of twoBars) {
    assert.ok(ev.beat >= 0 && ev.beat < logic.TOTAL_BEATS);
  }

  assert.equal(logic.buildBarEvents(logic.emptyState(), 0).length, 0);
});
