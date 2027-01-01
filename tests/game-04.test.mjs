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

function loadGame04Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '04-scales.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/04-scales.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/04-scales.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame04Logic, 'function');
  return sandbox.createGame04Logic(MT);
}

const logic = loadGame04Logic();

test('game-04 defines 6 SPEC-compliant stages ending with boss stage', () => {
  assert.equal(logic.LESSON_NN, '04');
  assert.equal(logic.STAGES.length, 6);
  assert.deepEqual(
    [...logic.STAGES.map((s) => s.id)],
    ['c-major', 'g-f-major', 'd-bb-major', 'minor-aed', 'mood-judge', 'boss-random']
  );

  for (let i = 0; i < logic.STAGES.length; i++) {
    const st = logic.STAGES[i];
    assert.ok(st.name.length > 0);
    assert.ok(st.goal.length > 0);
    assert.equal(st.boss, i === logic.STAGES.length - 1);
    assert.ok(st.count >= st.quickCount && st.quickCount >= 1);
    assert.ok(st.lives >= 3);
  }
  assert.equal(logic.getStage('mood-judge').mode, 'judge');
  assert.equal(logic.getStage('boss-random').mode, 'scale');
});

test('game-04 spellings use MT.theory.scaleNoteNames with exact intervals and keyboard range', () => {
  const majorSteps = [2, 2, 1, 2, 2, 2, 1];
  const minorSteps = [2, 1, 2, 2, 1, 2, 2];

  for (const stage of logic.STAGES) {
    for (const item of stage.pool) {
      const spec = logic.getScaleSpec(item.root, item.scale);
      const expectedNames = MT.theory.scaleNoteNames(item.root, item.scale);

      assert.deepEqual([...spec.names], [...expectedNames]);
      assert.equal(spec.names.length, 7);
      assert.equal(spec.names8.length, 8);
      assert.equal(spec.names8[7], spec.names[0]);

      // A〜G が1回ずつ、ダブル変化記号なし
      const letters = [...spec.names].map((n) => n[0]);
      assert.equal(new Set(letters).size, 7, `${item.root} ${item.scale}: ${spec.names.join(',')}`);
      for (const n of spec.names) {
        assert.ok(!n.includes('##') && !n.includes('bb'), `重変化記号なし: ${item.root} ${item.scale} -> ${n}`);
      }

      // 8音が下から上へ正確な半音間隔（全・半公式）で並び、最後は完全8度上
      const diffs = [];
      for (let i = 0; i < 7; i++) {
        diffs.push(spec.midis8[i + 1] - spec.midis8[i]);
      }
      assert.deepEqual(diffs, item.scale === 'minor' ? minorSteps : majorSteps);
      assert.equal(spec.midis8[7] - spec.midis8[0], 12);

      // 3番目の音程（長3度=4半音 / 短3度=3半音）
      assert.equal(spec.thirdSemi, item.scale === 'minor' ? 3 : 4);
      assert.equal(spec.thirdLabel, item.scale === 'minor' ? '短3度' : '長3度');

      // スケールステージでは全8音が鍵盤範囲内に収まる
      if (stage.mode === 'scale') {
        for (const m of spec.midis8) {
          assert.ok(m >= stage.from && m <= stage.to, `${stage.id} ${item.root} ${item.scale}: MIDI ${m} が範囲外`);
        }
      }
    }
  }
});

test('game-04 key signatures and relative keys match music theory', () => {
  assert.deepEqual([...logic.getKeySignatureInfo('C', 'major').accidentals], []);
  assert.deepEqual([...logic.getKeySignatureInfo('A', 'minor').accidentals], []);
  assert.deepEqual([...logic.getKeySignatureInfo('G', 'major').accidentals], ['F#']);
  assert.deepEqual([...logic.getKeySignatureInfo('E', 'minor').accidentals], ['F#']);
  assert.deepEqual([...logic.getKeySignatureInfo('D', 'major').accidentals], ['F#', 'C#']);
  assert.deepEqual([...logic.getKeySignatureInfo('B', 'minor').accidentals], ['F#', 'C#']);
  assert.deepEqual([...logic.getKeySignatureInfo('A', 'major').accidentals], ['F#', 'C#', 'G#']);
  assert.deepEqual([...logic.getKeySignatureInfo('E', 'major').accidentals], ['F#', 'C#', 'G#', 'D#']);
  assert.deepEqual([...logic.getKeySignatureInfo('F', 'major').accidentals], ['Bb']);
  assert.deepEqual([...logic.getKeySignatureInfo('D', 'minor').accidentals], ['Bb']);
  assert.deepEqual([...logic.getKeySignatureInfo('Bb', 'major').accidentals], ['Bb', 'Eb']);
  assert.deepEqual([...logic.getKeySignatureInfo('G', 'minor').accidentals], ['Bb', 'Eb']);
  assert.deepEqual([...logic.getKeySignatureInfo('Eb', 'major').accidentals], ['Bb', 'Eb', 'Ab']);
  assert.deepEqual([...logic.getKeySignatureInfo('C', 'minor').accidentals], ['Bb', 'Eb', 'Ab']);
  assert.deepEqual([...logic.getKeySignatureInfo('Ab', 'major').accidentals], ['Bb', 'Eb', 'Ab', 'Db']);

  // 平行調（メジャー6番目＝マイナー主音、マイナー3番目＝メジャー主音）
  assert.equal(logic.getRelativeKey('C', 'major').root, 'A');
  assert.equal(logic.getRelativeKey('G', 'major').root, 'E');
  assert.equal(logic.getRelativeKey('F', 'major').root, 'D');
  assert.equal(logic.getRelativeKey('D', 'major').root, 'B');
  assert.equal(logic.getRelativeKey('Bb', 'major').root, 'G');
  assert.equal(logic.getRelativeKey('Eb', 'major').root, 'C');
  assert.equal(logic.getRelativeKey('A', 'minor').root, 'C');
  assert.equal(logic.getRelativeKey('E', 'minor').root, 'G');
  assert.equal(logic.getRelativeKey('D', 'minor').root, 'F');
});

test('game-04 scale decks cover stage pools without consecutive duplicates and judge accurately', () => {
  const scaleStages = logic.STAGES.filter((s) => s.mode === 'scale');

  for (const stage of scaleStages) {
    for (let seed = 1; seed <= 6; seed++) {
      const rng = MT.theory.makeRng(seed * 89 + stage.id.length);
      const deck = logic.makeScaleDeck(stage.id, stage.count, rng);
      assert.equal(deck.length, stage.count);

      if (stage.pool.length > 1) {
        for (let i = 1; i < deck.length; i++) {
          assert.notEqual(
            `${deck[i].spec.root}:${deck[i].spec.scale}`,
            `${deck[i - 1].spec.root}:${deck[i - 1].spec.scale}`,
            `連続重複: ${stage.id} seed=${seed} i=${i}`
          );
        }
      }

      if (stage.id === 'g-f-major') {
        const roots = new Set(deck.map((d) => d.spec.root));
        assert.ok(roots.has('G') && roots.has('F'));
      }
      if (stage.id === 'd-bb-major') {
        const roots = new Set(deck.map((d) => d.spec.root));
        assert.ok(roots.has('D') && roots.has('Bb'));
      }
      if (stage.id === 'minor-aed') {
        const roots = new Set(deck.map((d) => d.spec.root));
        assert.ok(roots.has('A') && roots.has('E') && roots.has('D'));
      }
      if (stage.id === 'boss-random') {
        assert.ok(deck.some((d) => d.spec.scale === 'major'), 'boss はメジャーを含む');
        assert.ok(deck.some((d) => d.spec.scale === 'minor'), 'boss はマイナーを含む');
      }

      for (const ch of deck) {
        assert.equal(ch.answerMidis.length, 8);
        assert.ok(ch.hint.length > 0);
        assert.ok(ch.explain.length > 0);

        for (let step = 0; step < 8; step++) {
          const okRes = logic.judgeScaleStep(ch, step, ch.answerMidis[step]);
          assert.equal(okRes.ok, true);
          assert.equal(okRes.isComplete, step === 7);

          // 半音1つズレは必ず不正解
          const wrongMidi = ch.answerMidis[step] === stage.to
            ? ch.answerMidis[step] - 1
            : ch.answerMidis[step] + 1;
          assert.equal(logic.judgeScaleStep(ch, step, wrongMidi).ok, false);
        }
      }
    }
  }

  // Stage 1 (C major) はオクターブ厳密判定：1番目 C4(60) と 8番目 C5(72) を区別
  const cDeck = logic.makeScaleDeck('c-major', 1, MT.theory.makeRng(1));
  assert.equal(logic.judgeScaleStep(cDeck[0], 0, 60).ok, true);
  assert.equal(logic.judgeScaleStep(cDeck[0], 0, 72).ok, false);
  assert.equal(logic.judgeScaleStep(cDeck[0], 7, 72).ok, true);
  assert.equal(logic.judgeScaleStep(cDeck[0], 7, 60).ok, false);
  assert.equal(logic.judgeScaleStep(cDeck[0], 0, 48).ok, false); // 範囲外

  // Stage 2 (G major) は別オクターブの同音名も許容しつつ、F(半音ズレ)は不正解
  const gCh = logic.makeScaleDeck('g-f-major', 4, MT.theory.makeRng(7)).find((d) => d.spec.root === 'G');
  assert.ok(gCh);
  assert.equal(logic.judgeScaleStep(gCh, 0, 55).ok, true); // G3
  assert.equal(logic.judgeScaleStep(gCh, 0, 67).ok, true); // G4
  assert.equal(logic.judgeScaleStep(gCh, 6, 66).ok, true); // F#4
  assert.equal(logic.judgeScaleStep(gCh, 6, 54).ok, true); // F#3
  assert.equal(logic.judgeScaleStep(gCh, 6, 65).ok, false); // F4 は不正解
});

test('game-04 stage 5 mood-judge maps ArrowLeft=minor, ArrowRight=major and scores speed', () => {
  assert.equal(logic.JUDGE_PADS[0].key, 'ArrowLeft');
  assert.equal(logic.JUDGE_PADS[0].value, 'minor');
  assert.equal(logic.JUDGE_PADS[1].key, 'ArrowRight');
  assert.equal(logic.JUDGE_PADS[1].value, 'major');

  for (let seed = 1; seed <= 6; seed++) {
    const rng = MT.theory.makeRng(seed * 131);
    const deck = logic.makeJudgeDeck('mood-judge', 10, rng);
    assert.equal(deck.length, 10);

    const majCount = deck.filter((d) => d.spec.scale === 'major').length;
    const minCount = deck.filter((d) => d.spec.scale === 'minor').length;
    assert.equal(majCount, 5);
    assert.equal(minCount, 5);

    for (let i = 0; i < deck.length; i++) {
      const item = deck[i];
      if (i > 0) {
        assert.notEqual(
          `${item.spec.root}:${item.spec.scale}`,
          `${deck[i - 1].spec.root}:${deck[i - 1].spec.scale}`
        );
      }
      assert.ok(item.phraseEvents.length >= 6);
      const scalePcSet = new Set(item.spec.pitchClasses);
      for (const ev of item.phraseEvents) {
        assert.ok(scalePcSet.has(MT.theory.pc(ev.midi)), 'フレーズ音はすべてスケール構成音');
      }

      const expectedPad = item.spec.scale === 'minor' ? 0 : 1;
      assert.equal(item.answer, expectedPad);
      assert.equal(item.expectedCode, expectedPad === 0 ? 'ArrowLeft' : 'ArrowRight');

      const fast = logic.judgeMoodAnswer(item, expectedPad, 1.0, { fastSec: 2.5, okSec: 4.8 });
      assert.equal(fast.ok, true);
      assert.equal(fast.kind, 'perfect');

      const mid = logic.judgeMoodAnswer(item, expectedPad, 3.2, { fastSec: 2.5, okSec: 4.8 });
      assert.equal(mid.ok, true);
      assert.equal(mid.kind, 'ok');

      const slow = logic.judgeMoodAnswer(item, expectedPad, 5.5, { fastSec: 2.5, okSec: 4.8 });
      assert.equal(slow.ok, true);
      assert.equal(slow.kind, 'good');

      const wrong = logic.judgeMoodAnswer(item, 1 - expectedPad, 1.0, { fastSec: 2.5, okSec: 4.8 });
      assert.equal(wrong.ok, false);
      assert.equal(wrong.kind, 'miss');

      const timeout = logic.judgeMoodAnswer(item, -1, 7.0, { fastSec: 2.5, okSec: 4.8 });
      assert.equal(timeout.ok, false);
      assert.equal(timeout.kind, 'miss');
    }
  }
});

test('game-04 speed judgment and max score calculation match MTG scoring', () => {
  assert.equal(logic.judgeScaleSpeed(0.5, 1.6), 'perfect');
  assert.equal(logic.judgeScaleSpeed(1.6, 1.6), 'perfect');
  assert.equal(logic.judgeScaleSpeed(2.4, 1.6), 'ok');
  assert.equal(logic.judgeScaleSpeed(4.0, 1.6), 'good');

  assert.equal(logic.calcMaxScore(1), 100);
  // 8音連続 Perfect：100 + 102 + 104 + 106 + 108 + 110 + 112 + 114 = 856
  assert.equal(logic.calcMaxScore(8), 856);
});
