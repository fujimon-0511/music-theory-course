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

function loadGame06Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '06-diatonic.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/06-diatonic.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/06-diatonic.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame06Logic, 'function');
  return sandbox.createGame06Logic(MT);
}

const logic = loadGame06Logic();

test('game-06 defines 5 stages ending with boss stage and valid keyboard range', () => {
  assert.equal(logic.LESSON_NN, '06');
  assert.equal(logic.PIANO_FROM, 60);
  assert.equal(logic.PIANO_TO, 76);
  assert.equal(logic.STAGES.length, 5);
  assert.deepEqual(
    [...logic.STAGES.map((s) => s.id)],
    ['c-major', 'transpose', 'sevenths', 'minor-keys', 'boss-ear']
  );
  assert.deepEqual([...logic.BOSS_DEGREES], ['I', 'IV', 'V', 'VIm']);

  for (let i = 0; i < logic.STAGES.length; i++) {
    const st = logic.STAGES[i];
    assert.equal(st.boss, i === 4);
    assert.ok(st.name.length > 0);
    assert.ok(st.goal.length > 0);
    assert.ok(st.enemyHp > 0 && st.quickEnemyHp > 0 && st.quickEnemyHp <= st.enemyHp);
    assert.ok(st.lives >= 3);
  }
});

test('game-06 verifies diatonic degrees, spellings, intervals, and functions via MT.theory', () => {
  // SPEC 1 の大文字＋m 表記（メジャー三和音・セブンス・マイナー三和音）
  assert.deepEqual(
    [...logic.getStagePads('major', false, false).map((p) => p.degree)],
    ['I', 'IIm', 'IIIm', 'IV', 'V', 'VIm', 'VIIm(♭5)']
  );
  assert.deepEqual(
    [...logic.getStagePads('major', true, false).map((p) => p.degree)],
    ['IM7', 'IIm7', 'IIIm7', 'IVM7', 'V7', 'VIm7', 'VIIm7(♭5)']
  );
  assert.deepEqual(
    [...logic.getStagePads('minor', false, false).map((p) => p.degree)],
    ['Im', 'IIm(♭5)', '♭III', 'IVm', 'Vm', '♭VI', '♭VII']
  );
  assert.deepEqual(
    [...logic.getStagePads('major', false, true).map((p) => p.degree)],
    ['I', 'IV', 'V', 'VIm']
  );

  // 代表キーの構成音と綴り・コード表記
  assert.equal(logic.formatChordName('F#dim'), 'F♯dim');
  assert.equal(logic.formatChordName('Bm7b5'), 'Bm7(♭5)');
  assert.deepEqual([...logic.getChordSpellings('Bm', 'G', 'major', false)], ['B', 'D', 'F♯']);
  assert.deepEqual([...logic.getChordSpellings('Bb', 'F', 'major', false)], ['B♭', 'D', 'F']);
  assert.deepEqual([...logic.getChordSpellings('C#dim', 'D', 'major', false)], ['C♯', 'E', 'G']);
  assert.deepEqual([...logic.getChordSpellings('Bm7b5', 'C', 'major', true)], ['B', 'D', 'F', 'A']);
  assert.deepEqual([...logic.getChordSpellings('F', 'A', 'minor', false)], ['F', 'A', 'C']);

  // 音程（インターバル）構造の検証：V7 にトライトーン（6半音）、VIIm(♭5) に減5度（6半音）
  const g7 = MT.theory.chordNotes('G7', { octave: 4 });
  assert.equal(g7[1] - g7[0], 4);  // 長3度 (G-B)
  assert.equal(g7[2] - g7[0], 7);  // 完全5度 (G-D)
  assert.equal(g7[3] - g7[0], 10); // 短7度 (G-F)
  assert.equal(g7[3] - g7[1], 6);  // トライトーン (B-F)

  const bdim = MT.theory.chordNotes('Bdim', { octave: 4 });
  assert.equal(bdim[1] - bdim[0], 3); // 短3度 (B-D)
  assert.equal(bdim[2] - bdim[0], 6); // 減5度 (B-F)

  // 機能（T / SD / D）の検証
  assert.equal(logic.getDegreeFunction('I', 'major').id, 'T');
  assert.equal(logic.getDegreeFunction('IIIm', 'major').id, 'T');
  assert.equal(logic.getDegreeFunction('VIm', 'major').id, 'T');
  assert.equal(logic.getDegreeFunction('IIm', 'major').id, 'SD');
  assert.equal(logic.getDegreeFunction('IVM7', 'major').id, 'SD');
  assert.equal(logic.getDegreeFunction('V7', 'major').id, 'D');
  assert.equal(logic.getDegreeFunction('VIIm(♭5)', 'major').id, 'D');
  assert.equal(logic.getDegreeFunction('♭VI', 'minor'), null);
});

test('game-06 makeBattleQueue produces valid turns across all stages and seeds', () => {
  for (const stage of logic.STAGES) {
    for (let seed = 1; seed <= 8; seed++) {
      const rng = MT.theory.makeRng(seed * 131 + stage.id.length * 17);
      const queue = logic.makeBattleQueue(stage.id, 14, rng);
      assert.equal(queue.length, 14);

      for (let i = 0; i < queue.length; i++) {
        const turn = queue[i];
        assert.equal(turn.stageId, stage.id);
        assert.ok(stage.keys.includes(turn.key));
        assert.ok(turn.prompt.length > 0);
        assert.ok(turn.hint.length > 0);
        assert.ok(turn.explain.length > 0);
        assert.ok(turn.logQ.length > 0);
        assert.ok(turn.answerLabel.length > 0);

        // MT.theory との整合チェック
        const diatonic = MT.theory.diatonicChords(turn.key, stage.scale, { seventh: stage.seventh });
        assert.equal(diatonic[turn.degIdx].name, turn.chordName);
        assert.equal(MT.theory.chordToDegree(turn.key, turn.chordName), turn.degree);
        assert.equal(MT.theory.degreeToChord(turn.key, turn.degree), turn.chordName);

        // 鍵盤範囲 [60..76] とピッチクラス一致チェック
        const expectedToneCount = stage.seventh ? 4 : 3;
        assert.equal(turn.targetMidis.length, expectedToneCount);
        assert.equal(turn.requiredPcs.length, expectedToneCount);
        assert.equal(MT.theory.pc(turn.targetMidis[0]), turn.rootPc);
        for (const m of turn.targetMidis) {
          assert.ok(m >= logic.PIANO_FROM && m <= logic.PIANO_TO, `${stage.id} ${turn.chordName}: MIDI ${m} が範囲外`);
        }

        // 再生用ボイシングはトニック基準で昇順
        const tonicMidi = logic.getTonicMidi(turn.key);
        assert.equal(turn.voicedNotes.length, expectedToneCount);
        assert.ok(turn.voicedNotes[0] >= tonicMidi && turn.voicedNotes[0] < tonicMidi + 12);
        for (let k = 1; k < turn.voicedNotes.length; k++) {
          assert.ok(turn.voicedNotes[k] > turn.voicedNotes[k - 1]);
        }

        // フェーズ・パッド整合
        if (stage.boss) {
          assert.equal(turn.phase, 'ear');
          assert.ok(logic.BOSS_DEGREES.includes(turn.degree));
          assert.equal(turn.pads.length, 4);
          assert.equal(turn.pads[turn.correctPadIndex].degree, turn.degree);
          if (i > 0) {
            assert.notEqual(turn.degIdx, queue[i - 1].degIdx, `boss 連続重複: seed=${seed} i=${i}`);
          }
        } else {
          assert.equal(turn.phase, i % 2 === 0 ? 'attack' : 'guard');
          assert.equal(turn.pads.length, 7);
          assert.equal(turn.pads[turn.correctPadIndex].degree, turn.degree);
          if (i > 0) {
            const prev = queue[i - 1];
            assert.ok(!(turn.key === prev.key && turn.degIdx === prev.degIdx), `${stage.id} 連続重複`);
          }
        }
      }
    }
  }
});

test('game-06 evaluateAttackInput distinguishes root-only, triad, seventh, and wrong notes', () => {
  // キー G の IV（C = C-E-G）
  const rng = MT.theory.makeRng(42);
  const queueC = logic.makeBattleQueue('c-major', 7, rng);
  const atkTurn = queueC.find((t) => t.phase === 'attack');
  assert.ok(atkTurn);

  const rootNote = atkTurn.targetMidis[0];
  const thirdNote = atkTurn.targetMidis[1];
  const fifthNote = atkTurn.targetMidis[2];

  // 単音チェック
  assert.equal(logic.checkAttackNote(atkTurn, rootNote).inChord, true);
  assert.equal(logic.checkAttackNote(atkTurn, rootNote).isRoot, true);
  assert.equal(logic.checkAttackNote(atkTurn, rootNote).roleLabel, 'ルート');

  // 構成音外の音（ルートから半音上は三和音に含まれない）
  const wrongMidi = rootNote + 1;
  assert.equal(logic.checkAttackNote(atkTurn, wrongMidi).inChord, false);

  // 根音のみ → 小ダメージ（15）・自動発射しないが Space で発射可能
  const evRoot = logic.evaluateAttackInput(atkTurn, [MT.theory.pc(rootNote)], 'c-major');
  assert.equal(evRoot.tier, 'root');
  assert.equal(evRoot.damage, 15);
  assert.equal(evRoot.hitKind, 'good');
  assert.equal(evRoot.autoFire, false);
  assert.equal(evRoot.canFirePartial, true);

  // 3度・5度のみ（根音なし）→ 発射不可
  const evNoRoot = logic.evaluateAttackInput(atkTurn, [MT.theory.pc(thirdNote), MT.theory.pc(fifthNote)], 'c-major');
  assert.equal(evNoRoot.tier, 'none');
  assert.equal(evNoRoot.damage, 0);
  assert.equal(evNoRoot.canFirePartial, false);

  // 三和音すべて（順不同・転回形でもOK）→ 大ダメージ（35）・自動発射
  const evTriad = logic.evaluateAttackInput(
    atkTurn,
    [MT.theory.pc(fifthNote), MT.theory.pc(rootNote), MT.theory.pc(thirdNote)],
    'c-major'
  );
  assert.equal(evTriad.tier, 'triad');
  assert.equal(evTriad.damage, 35);
  assert.equal(evTriad.hitKind, 'perfect');
  assert.equal(evTriad.autoFire, true);

  // ステージ3（セブンス）：根音 15 → 三和音 30 → 4音セブンス 45
  const queue7 = logic.makeBattleQueue('sevenths', 4, MT.theory.makeRng(99));
  const atk7 = queue7.find((t) => t.phase === 'attack');
  assert.equal(atk7.requiredPcs.length, 4);

  const ev7Triad = logic.evaluateAttackInput(atk7, atk7.triadPcs, 'sevenths');
  assert.equal(ev7Triad.tier, 'triad');
  assert.equal(ev7Triad.damage, 30);
  assert.equal(ev7Triad.hitKind, 'ok');
  assert.equal(ev7Triad.autoFire, false);
  assert.equal(ev7Triad.canFirePartial, true);

  const ev7Full = logic.evaluateAttackInput(atk7, atk7.requiredPcs, 'sevenths');
  assert.equal(ev7Full.tier, 'seventh');
  assert.equal(ev7Full.damage, 45);
  assert.equal(ev7Full.hitKind, 'perfect');
  assert.equal(ev7Full.autoFire, true);
});

test('game-06 evaluateGuardAnswer handles just guard, normal guard, beat timing, and miss', () => {
  const queue = logic.makeBattleQueue('transpose', 6, MT.theory.makeRng(12));
  const guardTurn = queue.find((t) => t.phase === 'guard');
  assert.ok(guardTurn);

  // 素早い正解 → ジャストガード反撃
  const justFast = logic.evaluateGuardAnswer(guardTurn, guardTurn.correctPadIndex, 1.2, 'miss', 'transpose');
  assert.equal(justFast.ok, true);
  assert.equal(justFast.tier, 'just');
  assert.equal(justFast.enemyDamage, 15);
  assert.equal(justFast.playerDamage, 0);
  assert.equal(justFast.hitKind, 'perfect');

  // 遅くても拍タイミングが合っていればジャストガード
  const justBeat = logic.evaluateGuardAnswer(guardTurn, guardTurn.correctPadIndex, 5.2, 'perfect', 'transpose');
  assert.equal(justBeat.ok, true);
  assert.equal(justBeat.tier, 'just');
  assert.equal(justBeat.hitKind, 'perfect');

  // 通常防御
  const normalGuard = logic.evaluateGuardAnswer(guardTurn, guardTurn.correctPadIndex, 5.2, 'miss', 'transpose');
  assert.equal(normalGuard.ok, true);
  assert.equal(normalGuard.tier, 'guard');
  assert.equal(normalGuard.enemyDamage, 10);
  assert.equal(normalGuard.hitKind, 'ok');

  // 不正解 → 被弾
  const wrongIdx = (guardTurn.correctPadIndex + 1) % guardTurn.pads.length;
  const missRes = logic.evaluateGuardAnswer(guardTurn, wrongIdx, 1.5, 'perfect', 'transpose');
  assert.equal(missRes.ok, false);
  assert.equal(missRes.tier, 'miss');
  assert.equal(missRes.enemyDamage, 0);
  assert.equal(missRes.playerDamage, logic.PLAYER_DMG_PER_HIT);
});

test('game-06 optimal play achieves 3 stars in MTG scoring across all stages (normal and quick)', () => {
  for (const stage of logic.STAGES) {
    for (const isQuick of [false, true]) {
      const sc = MTG.createScore({ lives: stage.lives });
      let enemyHp = isQuick ? stage.quickEnemyHp : stage.enemyHp;
      const queue = logic.makeBattleQueue(stage.id, 20, MT.theory.makeRng(555));
      let t = 0;

      while (enemyHp > 0) {
        const turn = queue[t];
        if (turn.phase === 'attack') {
          const ev = logic.evaluateAttackInput(turn, turn.requiredPcs, stage.id);
          assert.equal(ev.autoFire, true);
          enemyHp = Math.max(0, enemyHp - ev.damage);
          sc.hit(ev.hitKind);
        } else {
          const res = logic.evaluateGuardAnswer(turn, turn.correctPadIndex, 0.2, 'perfect', stage.id);
          assert.equal(res.ok, true);
          enemyHp = Math.max(0, enemyHp - res.enemyDamage);
          sc.hit(res.hitKind);
        }
        t += 1;
      }

      assert.equal(t, logic.calcIdealTurns(stage.id, isQuick));
      sc.bonus(logic.calcVictoryBonus(sc.state().lives));

      const maxScore = logic.calcMaxScore(stage.id, isQuick);
      const st = sc.state();
      assert.equal(st.over, false);
      assert.equal(st.score, maxScore);
      assert.equal(MTG.stars(st.score, maxScore, st.over), 3, `${stage.id} quick=${isQuick} で★3`);
    }
  }
});
